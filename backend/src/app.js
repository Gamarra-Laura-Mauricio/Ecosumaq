import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Resend } from 'resend';
import { db, id } from './store/memory.js';
import { prisma } from './config/prisma.js';
import productsRoutes from './modules/products/products.routes.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '3mb' }));
const JWT_SECRET = process.env.JWT_SECRET || 'ecosumaq-dev-secret-change-me';
const safeUser = u => ({id:u.id,name:u.name,email:u.email,role:u.role,status:u.status,providerId:u.providerId||null});
const tokenFor = u => jwt.sign({sub:u.id,role:u.role},JWT_SECRET,{expiresIn:'8h'});
const auth = (req,res,next)=>{try{const h=req.headers.authorization||'';if(!h.startsWith('Bearer '))return res.status(401).json({success:false,message:'Inicia sesión para continuar'});const p=jwt.verify(h.slice(7),JWT_SECRET);const u=db.users.find(x=>x.id===p.sub&&x.status!=='inactive');if(!u)return res.status(401).json({success:false,message:'Sesión no válida'});req.user=u;next();}catch{return res.status(401).json({success:false,message:'Token inválido o vencido'});}};
const roles=(...allowed)=>(req,res,next)=>allowed.includes(req.user.role)?next():res.status(403).json({success:false,message:'No tienes permisos para realizar esta operación'});
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const error=(res,status,message)=>res.status(status).json({success:false,message});
const productView=p=>({...p,provider:db.providers.find(v=>v.id===p.providerId)||null,category:db.categories.find(c=>c.id===p.categoryId)||null});

// Datos de demostración: se recrean al iniciar el proceso y viven solo en RAM.
async function seed(){
 const admin={id:'usr-admin',name:'Administración EcoSumaq',email:'admin@ecosumaq.test',passwordHash:await bcrypt.hash('Admin123*',10),role:'ADMIN',status:'active'};
 const buyer={id:'usr-buyer',name:'Comprador Demo',email:'comprador@ecosumaq.test',passwordHash:await bcrypt.hash('Comprador123*',10),role:'COMPRADOR',status:'active'};
 const supplier={id:'usr-provider',name:'María Quispe',email:'proveedor@ecosumaq.test',passwordHash:await bcrypt.hash('Proveedor123*',10),role:'PROVEEDOR',status:'active',providerId:'prov-demo'};
 db.users.push(admin,buyer,supplier);
 db.providers.push({id:'prov-demo',userId:supplier.id,businessName:'La Huertita de María',description:'Productos frescos y preparados con ingredientes locales.',address:'Cusco, Perú',phone:'987654321',yapePhone:'987654321',yapeQrUrl:'',verified:true,createdAt:new Date().toISOString()});
 const samples=[
  ['Tomates orgánicos','Tomates frescos de productores locales.',7.5,25,'cat-1','https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=900'],
  ['Canasta de verduras','Selección de verduras frescas de temporada.',18,12,'cat-1','https://images.unsplash.com/photo-1540420773420-3366772f4999?w=900'],
  ['Empanadas artesanales','Empanadas horneadas, hechas en casa.',4.5,30,'cat-2','https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900'],
  ['Pan campesino','Pan artesanal de masa madre.',9,15,'cat-3','https://images.unsplash.com/photo-1509440159596-0249088772ff?w=900'],
  ['Jugo de frutas','Jugo natural preparado al momento.',8,20,'cat-4','https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=900']
 ];
 samples.forEach((x,i)=>db.products.push({id:`prd-${i+1}`,providerId:'prov-demo',name:x[0],description:x[1],price:x[2],stock:x[3],categoryId:x[4],imageUrl:x[5].replace('photo- juice','photo- juice'),available:true,createdAt:new Date().toISOString()}));
}
await seed();
// La base relacional es la fuente de verdad para catálogo, usuarios, roles y proveedores.
async function hydrateFromDatabase(){
 const [users,providers,categories,products] = await Promise.all([
  prisma.user.findMany({include:{role:true,provider:true}}),
  prisma.providerProfile.findMany(),
  prisma.category.findMany(),
  prisma.product.findMany({where:{status:'ACTIVE'}})
 ]);
 db.users = users.map(u=>({id:u.id,name:u.name,email:u.email,passwordHash:u.passwordHash,role:u.role.name,status:u.status==='ACTIVE'?'active':'inactive',providerId:u.provider?.id||null}));
 db.providers = providers.map(p=>({id:p.id,userId:p.userId,businessName:p.businessName,description:p.description||'',address:p.address||'',phone:p.phone||'',yapePhone:p.yapePhone||'',yapeQrUrl:p.yapeQrUrl||'',verified:p.status==='VERIFIED',createdAt:p.createdAt.toISOString()}));
 db.categories = categories;
 db.products = products.map(p=>({id:p.id,providerId:p.providerId,name:p.name,description:p.description||'',price:Number(p.price),stock:p.stock,categoryId:p.categoryId,imageUrl:p.imageUrl||'',available:p.available,createdAt:p.createdAt.toISOString()}));
}
await hydrateFromDatabase();

app.get('/api/health',(req,res)=>res.json({success:true,message:'EcoSumaq API operativa',storage:'mysql-prisma',integrations:{openStreetMap:true,openMeteo:true,resend:Boolean(process.env.RESEND_API_KEY&&process.env.RESEND_FROM_EMAIL),yape:'manual-provider-payment'},timestamp:new Date().toISOString()}));

// AUTH
app.post('/api/auth/register',wrap(async(req,res)=>{const {name,email,password,role='COMPRADOR',businessName,phone,address}=req.body||{};if(!name||!email||!password)return error(res,400,'Nombre, correo y contraseña son obligatorios');if(String(password).length<8)return error(res,400,'La contraseña debe tener al menos 8 caracteres');if(!['COMPRADOR','PROVEEDOR'].includes(role))return error(res,400,'Rol de registro no permitido');if(role==='PROVEEDOR'&&!businessName)return error(res,400,'El nombre comercial es obligatorio para proveedores');const normalized=String(email).trim().toLowerCase();if(db.users.some(u=>u.email===normalized))return error(res,409,'Ya existe una cuenta con ese correo');const user={id:id('usr'),name:String(name).trim(),email:normalized,passwordHash:await bcrypt.hash(password,10),role,status:'active'};db.users.push(user);if(role==='PROVEEDOR'){const p={id:id('prov'),userId:user.id,businessName:String(businessName).trim(),description:'',address:address||'',phone:phone||'',yapePhone:'',yapeQrUrl:'',verified:false,createdAt:new Date().toISOString()};db.providers.push(p);user.providerId=p.id;}res.status(201).json({success:true,message:'Cuenta creada correctamente',data:{user:safeUser(user),token:tokenFor(user)}});}));
app.post('/api/auth/login',wrap(async(req,res)=>{const email=String(req.body?.email||'').trim().toLowerCase(),password=String(req.body?.password||'');const user=db.users.find(u=>u.email===email);if(!user||!(await bcrypt.compare(password,user.passwordHash)))return error(res,401,'Correo o contraseña incorrectos');if(user.status!=='active')return error(res,403,'La cuenta se encuentra desactivada');res.json({success:true,data:{user:safeUser(user),token:tokenFor(user)}});}));
app.get('/api/auth/me',auth,(req,res)=>res.json({success:true,data:safeUser(req.user)}));

// USERS (admin)
app.get('/api/users',auth,roles('ADMIN'),(req,res)=>res.json({success:true,data:db.users.map(safeUser)}));
app.get('/api/users/:id',auth,roles('ADMIN'),(req,res)=>{const u=db.users.find(x=>x.id===req.params.id);return u?res.json({success:true,data:safeUser(u)}):error(res,404,'Usuario no encontrado');});
app.patch('/api/users/:id/status',auth,roles('ADMIN'),(req,res)=>{const u=db.users.find(x=>x.id===req.params.id);if(!u)return error(res,404,'Usuario no encontrado');if(u.role==='ADMIN')return error(res,400,'No se puede desactivar al administrador principal');u.status=req.body.status==='inactive'?'inactive':'active';res.json({success:true,data:safeUser(u)});});
app.delete('/api/users/:id',auth,roles('ADMIN'),(req,res)=>{const u=db.users.find(x=>x.id===req.params.id);if(!u)return error(res,404,'Usuario no encontrado');if(u.role==='ADMIN')return error(res,400,'No se puede eliminar al administrador principal');u.status='inactive';res.json({success:true,message:'Usuario desactivado'});});

// CATEGORIES CRUD
app.get('/api/categories',(req,res)=>res.json({success:true,data:db.categories}));
app.get('/api/categories/:id',(req,res)=>{const c=db.categories.find(x=>x.id===req.params.id);return c?res.json({success:true,data:c}):error(res,404,'Categoría no encontrada');});
app.post('/api/categories',auth,roles('ADMIN'),(req,res)=>{const name=String(req.body?.name||'').trim();if(!name)return error(res,400,'El nombre es obligatorio');if(db.categories.some(c=>c.name.toLowerCase()===name.toLowerCase()))return error(res,409,'La categoría ya existe');const c={id:id('cat'),name,description:req.body.description||''};db.categories.push(c);res.status(201).json({success:true,data:c});});
app.put('/api/categories/:id',auth,roles('ADMIN'),(req,res)=>{const c=db.categories.find(x=>x.id===req.params.id);if(!c)return error(res,404,'Categoría no encontrada');const name=String(req.body?.name||'').trim();if(!name)return error(res,400,'El nombre es obligatorio');Object.assign(c,{name,description:req.body.description||''});res.json({success:true,data:c});});
app.delete('/api/categories/:id',auth,roles('ADMIN'),(req,res)=>{const i=db.categories.findIndex(x=>x.id===req.params.id);if(i<0)return error(res,404,'Categoría no encontrada');if(db.products.some(p=>p.categoryId===req.params.id))return error(res,409,'No puedes eliminar una categoría que tiene productos');db.categories.splice(i,1);res.json({success:true,message:'Categoría eliminada'});});

// CRUD de productos organizado en rutas, controlador y servicio.
app.use('/api/products', productsRoutes);

// PROVIDERS
app.get('/api/providers',(req,res)=>res.json({success:true,data:db.providers.map(p=>({...p,owner:db.users.find(u=>u.id===p.userId)?.name||''}))}));
app.get('/api/providers/me',auth,roles('PROVEEDOR'),(req,res)=>{const p=db.providers.find(x=>x.id===req.user.providerId);return p?res.json({success:true,data:p}):error(res,404,'Perfil de proveedor no encontrado');});
app.put('/api/providers/me',auth,roles('PROVEEDOR'),(req,res)=>{const p=db.providers.find(x=>x.id===req.user.providerId);if(!p)return error(res,404,'Perfil no encontrado');const {businessName,description,address,phone,yapePhone,yapeQrUrl}=req.body;if(yapePhone&&!/^9\d{8}$/.test(String(yapePhone).replace(/[ -]/g,'')))return error(res,400,'El teléfono Yape debe tener 9 dígitos y empezar en 9');if(yapeQrUrl){try{if(new URL(yapeQrUrl).protocol!=='https:')throw 0;}catch{return error(res,400,'El QR debe ser una URL HTTPS válida');}}Object.assign(p,{businessName:businessName??p.businessName,description:description??p.description,address:address??p.address,phone:phone??p.phone,yapePhone:yapePhone?String(yapePhone).replace(/[ -]/g,''):p.yapePhone,yapeQrUrl:yapeQrUrl??p.yapeQrUrl});res.json({success:true,data:p});});
app.get('/api/providers/:id/payment-details',(req,res)=>{const p=db.providers.find(x=>x.id===req.params.id);return p?res.json({success:true,data:{businessName:p.businessName,yapePhone:p.yapePhone,yapeQrUrl:p.yapeQrUrl,paymentMethod:'YAPE',instructions:'El pago se realiza directamente al proveedor. La validación es manual.'}}):error(res,404,'Proveedor no encontrado');});
app.patch('/api/providers/:id/verification',auth,roles('ADMIN'),(req,res)=>{const p=db.providers.find(x=>x.id===req.params.id);if(!p)return error(res,404,'Proveedor no encontrado');p.verified=Boolean(req.body.verified);res.json({success:true,data:p});});

// CART / ORDERS
app.get('/api/cart',auth,roles('COMPRADOR'),(req,res)=>{const items=db.orders.filter(o=>o.buyerId===req.user.id&&o.status==='CART');res.json({success:true,data:items});});
app.post('/api/orders',auth,roles('COMPRADOR'),(req,res)=>{const {items,deliveryMode='RECOJO',notes=''}=req.body||{};if(!Array.isArray(items)||!items.length)return error(res,400,'Agrega al menos un producto');const products=items.map(x=>({product:db.products.find(p=>p.id===x.productId),quantity:Number(x.quantity)}));if(products.some(x=>!x.product||!Number.isInteger(x.quantity)||x.quantity<1))return error(res,400,'Hay productos o cantidades no válidas');const providerId=products[0].product.providerId;if(products.some(x=>x.product.providerId!==providerId))return error(res,400,'Cada pedido debe pertenecer a un único proveedor');for(const x of products)if(x.product.stock<x.quantity||!x.product.available)return error(res,409,`Stock insuficiente para ${x.product.name}`);const details=products.map(x=>({productId:x.product.id,name:x.product.name,unitPrice:x.product.price,quantity:x.quantity,subtotal:Number((x.product.price*x.quantity).toFixed(2))}));const total=Number(details.reduce((s,x)=>s+x.subtotal,0).toFixed(2));products.forEach(x=>x.product.stock-=x.quantity);const order={id:id('ord'),buyerId:req.user.id,providerId,details,total,commissionRate:0.05,commission:Number((total*.05).toFixed(2)),providerAmount:Number((total*.95).toFixed(2)),deliveryMode,notes,status:'PENDIENTE_PAGO',paymentMethod:'YAPE',paymentStatus:'PENDIENTE',createdAt:new Date().toISOString()};db.orders.push(order);res.status(201).json({success:true,data:order});});
app.get('/api/orders',auth,(req,res)=>{let list=db.orders;if(req.user.role==='COMPRADOR')list=list.filter(o=>o.buyerId===req.user.id);if(req.user.role==='PROVEEDOR')list=list.filter(o=>o.providerId===req.user.providerId);res.json({success:true,data:list.map(o=>({...o,provider:db.providers.find(p=>p.id===o.providerId)?.businessName,buyer:db.users.find(u=>u.id===o.buyerId)?.name}))});});
app.get('/api/orders/:id',auth,(req,res)=>{const o=db.orders.find(x=>x.id===req.params.id);if(!o)return error(res,404,'Pedido no encontrado');if(req.user.role==='COMPRADOR'&&o.buyerId!==req.user.id)return error(res,403,'Sin acceso al pedido');if(req.user.role==='PROVEEDOR'&&o.providerId!==req.user.providerId)return error(res,403,'Sin acceso al pedido');res.json({success:true,data:o});});
app.patch('/api/orders/:id/status',auth,roles('PROVEEDOR','ADMIN'),(req,res)=>{const o=db.orders.find(x=>x.id===req.params.id);if(!o)return error(res,404,'Pedido no encontrado');if(req.user.role==='PROVEEDOR'&&o.providerId!==req.user.providerId)return error(res,403,'Sin permisos sobre este pedido');const allowed=['ACEPTADO','EN_PREPARACION','LISTO','ENTREGADO','RECHAZADO'];if(!allowed.includes(req.body.status))return error(res,400,'Estado de pedido no válido');o.status=req.body.status;res.json({success:true,data:o});});
app.patch('/api/orders/:id/payment',auth,roles('PROVEEDOR','ADMIN'),(req,res)=>{const o=db.orders.find(x=>x.id===req.params.id);if(!o)return error(res,404,'Pedido no encontrado');if(req.user.role==='PROVEEDOR'&&o.providerId!==req.user.providerId)return error(res,403,'Sin permisos sobre este pedido');o.paymentStatus=req.body.status==='VALIDADO'?'VALIDADO':'OBSERVADO';if(o.paymentStatus==='VALIDADO'&&o.status==='PENDIENTE_PAGO')o.status='ACEPTADO';res.json({success:true,data:o});});
app.get('/api/admin/summary',auth,roles('ADMIN'),(req,res)=>res.json({success:true,data:{users:db.users.length,providers:db.providers.length,products:db.products.length,orders:db.orders.length,sales:db.orders.reduce((s,o)=>s+o.total,0),commissions:db.orders.reduce((s,o)=>s+o.commission,0)}}));
app.get('/api/reviews',auth,(req,res)=>res.json({success:true,data:db.reviews}));
app.post('/api/reviews',auth,roles('COMPRADOR'),(req,res)=>{const {orderId,rating,comment=''}=req.body;const o=db.orders.find(x=>x.id===orderId&&x.buyerId===req.user.id&&x.status==='ENTREGADO');if(!o)return error(res,400,'Solo puedes calificar pedidos entregados');if(!Number.isInteger(rating)||rating<1||rating>5)return error(res,400,'La calificación debe estar entre 1 y 5');const r={id:id('rev'),orderId,providerId:o.providerId,buyerId:req.user.id,rating,comment,createdAt:new Date().toISOString()};db.reviews.push(r);res.status(201).json({success:true,data:r});});

// Integrations: Open-Meteo, Nominatim and Resend (when credentials are configured).
app.get('/api/weather',wrap(async(req,res)=>{const {latitude,longitude}=req.query;if(latitude===undefined||longitude===undefined)return error(res,400,'Indica latitude y longitude');const url=`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m`;const r=await fetch(url);if(!r.ok)throw new Error('No se pudo consultar Open-Meteo');res.json({success:true,data:await r.json()});}));
// Nominatim: cachear consultas y espaciar peticiones para respetar su política pública.
const geocodeCache = new Map();
let lastNominatimRequest = 0;
let nominatimQueue = Promise.resolve();
app.get('/api/maps/geocode',wrap(async(req,res)=>{
  const q=String(req.query.q||'').trim();
  if(q.length<3)return error(res,400,'La búsqueda debe tener al menos 3 caracteres');
  const cacheKey=q.toLocaleLowerCase('es');
  if(geocodeCache.has(cacheKey))return res.json({success:true,data:geocodeCache.get(cacheKey),cached:true});

  // Ejecuta una sola consulta a la vez y deja al menos 1.1 s entre solicitudes.
  const lookup = async()=>{
    const wait=Math.max(0,1100-(Date.now()-lastNominatimRequest));
    if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
    lastNominatimRequest=Date.now();
    const url=new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format','jsonv2');
    url.searchParams.set('limit','5');
    url.searchParams.set('q',q);
    url.searchParams.set('accept-language','es');
    const userAgent=process.env.NOMINATIM_USER_AGENT||'EcoSumaqV2/2.0 (desarrollo local; contacto: configurar-correo-real)';
    const upstream=await fetch(url,{headers:{'User-Agent':userAgent,'Referer':process.env.CLIENT_URL||'http://localhost:5173/','Accept':'application/json'},signal:AbortSignal.timeout(12000)});
    if(!upstream.ok){
      const detail=(await upstream.text()).slice(0,350);
      console.error(`[Nominatim] HTTP ${upstream.status}: ${detail}`);
      const status=upstream.status===429?429:upstream.status===403?502:503;
      const message=upstream.status===403
        ?'Nominatim rechazó la solicitud (403). Configura un User-Agent identificable con un correo de contacto real en backend/.env y verifica que tu IP no esté bloqueada.'
        :upstream.status===429
          ?'Nominatim está limitando las consultas. Espera unos segundos e inténtalo nuevamente.'
          :'El servicio de geocodificación no está disponible temporalmente.';
      const err=new Error(message);err.status=status;throw err;
    }
    const data=await upstream.json();
    geocodeCache.set(cacheKey,data);
    if(geocodeCache.size>100)geocodeCache.delete(geocodeCache.keys().next().value);
    return data;
  };
  const task=nominatimQueue.then(lookup);
  nominatimQueue=task.catch(()=>{});
  const data=await task;
  res.json({success:true,data});
}));
// Overpass API: consulta negocios gastronómicos mapeados por la comunidad OSM.
const placesCache=new Map();
app.get('/api/maps/places',wrap(async(req,res)=>{
 const latitude=Number(req.query.latitude??-13.53195),longitude=Number(req.query.longitude??-71.96746);
 const radius=Math.min(10000,Math.max(500,Number(req.query.radius)||6500));
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return error(res,400,'Coordenadas no válidas');
 const key=`${latitude.toFixed(3)}:${longitude.toFixed(3)}:${radius}`;
 const cached=placesCache.get(key);if(cached&&Date.now()-cached.at<15*60*1000)return res.json({success:true,data:{elements:cached.elements,cached:true}});
 const query=`[out:json][timeout:20];(node[amenity~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"](around:${radius},${latitude},${longitude});way[amenity~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"](around:${radius},${latitude},${longitude});relation[amenity~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"](around:${radius},${latitude},${longitude}););out center tags;`;
 let upstream;
 for(const endpoint of ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']){
  try{upstream=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','User-Agent':process.env.NOMINATIM_USER_AGENT||'EcoSumaqV2/2.0'},body:new URLSearchParams({data:query}),signal:AbortSignal.timeout(25000)});if(upstream.ok)break;}catch(e){console.warn('[Overpass]',e.message)}
 }
 if(!upstream||!upstream.ok){const err=new Error('La búsqueda de negocios en OpenStreetMap no está disponible temporalmente.');err.status=503;throw err;}
 const payload=await upstream.json();const elements=(payload.elements||[]).filter(x=>x.lat&&x.lon||x.center?.lat&&x.center?.lon).sort((a,b)=>String(a.tags?.name||'').localeCompare(String(b.tags?.name||''),'es'));
 placesCache.set(key,{at:Date.now(),elements});if(placesCache.size>30)placesCache.delete(placesCache.keys().next().value);
 res.json({success:true,data:{elements,count:elements.length,source:'OpenStreetMap / Overpass API',radiusMeters:radius,note:'La cobertura depende de los datos aportados por la comunidad OpenStreetMap.'}});
}));
app.get('/api/maps/config',(req,res)=>res.json({success:true,data:{styleUrl:'https://tiles.openfreemap.org/styles/liberty',attribution:'© OpenStreetMap contributors · OpenFreeMap'}}));
app.post('/api/notifications/test',auth,roles('ADMIN'),wrap(async(req,res)=>{if(!process.env.RESEND_API_KEY||!process.env.RESEND_FROM_EMAIL)return error(res,503,'Resend no está configurado en el backend');const resend=new Resend(process.env.RESEND_API_KEY);const {data,error:sendError}=await resend.emails.send({from:process.env.RESEND_FROM_EMAIL,to:req.body.to||req.user.email,subject:'Prueba de notificación EcoSumaq',html:'<p>La integración de correo de EcoSumaq está configurada.</p>'});if(sendError)return error(res,502,sendError.message);res.json({success:true,message:'Correo enviado',data:{id:data?.id}});}));

app.use((req,res)=>error(res,404,'Endpoint no encontrado'));
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({success:false,message:err.message||'Error interno del servidor'});});
export default app;

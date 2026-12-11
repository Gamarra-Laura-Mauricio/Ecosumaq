import { prisma } from '../../config/prisma.js';
import { HttpError } from '../../utils/HttpError.js';

const include = { provider: { include: { user: { select: { id:true, name:true } } } }, category: true };
const view = p => ({ ...p, price: Number(p.price), provider: p.provider ? { ...p.provider, owner:p.provider.user?.name || '' } : null });
const normalize = (data, old={}) => ({
  name: String(data.name ?? old.name ?? '').trim(),
  description: String(data.description ?? old.description ?? ''),
  price: Number(data.price ?? old.price),
  stock: Number(data.stock ?? old.stock),
  categoryId: data.categoryId ?? old.categoryId,
  imageUrl: data.imageUrl ?? old.imageUrl ?? '',
  available: data.available ?? old.available ?? true
});
function validate(p) {
  if (!p.name || !p.categoryId) throw new HttpError(400,'Nombre y categoría son obligatorios');
  if (!Number.isFinite(p.price) || p.price <= 0) throw new HttpError(400,'El precio debe ser mayor que cero');
  if (!Number.isInteger(p.stock) || p.stock < 0) throw new HttpError(400,'El stock debe ser un entero igual o mayor que cero');
}
export const productService = {
  async list(query={}) {
    const where = { status:'ACTIVE' };
    if (query.search) where.OR = [{name:{contains:String(query.search)}},{description:{contains:String(query.search)}}];
    if (query.category) where.categoryId = String(query.category);
    if (query.provider) where.providerId = String(query.provider);
    if (query.available === 'true') { where.available = true; where.stock = {gt:0}; }
    return (await prisma.product.findMany({where,include,orderBy:{createdAt:'desc'}})).map(view);
  },
  async get(id) {
    const p = await prisma.product.findUnique({where:{id},include});
    if (!p || p.status === 'INACTIVE') throw new HttpError(404,'Producto no encontrado');
    return view(p);
  },
  async create(data,user) {
    const payload = normalize(data); validate(payload);
    const providerId = user.role === 'ADMIN' ? (data.providerId || 'prov-demo') : user.providerId;
    if (!providerId) throw new HttpError(400,'El perfil de proveedor no está configurado');
    const provider = await prisma.providerProfile.findUnique({where:{id:providerId}});
    if (!provider) throw new HttpError(400,'El perfil de proveedor no existe en la base de datos');
    const category = await prisma.category.findUnique({where:{id:payload.categoryId}});
    if (!category) throw new HttpError(400,'La categoría seleccionada no existe');
    return view(await prisma.product.create({data:{...payload,providerId},include}));
  },
  async update(id,data,user) {
    const old = await prisma.product.findUnique({where:{id}});
    if (!old || old.status === 'INACTIVE') throw new HttpError(404,'Producto no encontrado');
    if (user.role === 'PROVEEDOR' && old.providerId !== user.providerId) throw new HttpError(403,'No puedes modificar productos de otro proveedor');
    const payload = normalize(data,old); validate(payload);
    if (!await prisma.category.findUnique({where:{id:payload.categoryId}})) throw new HttpError(400,'La categoría seleccionada no existe');
    return view(await prisma.product.update({where:{id},data:payload,include}));
  },
  async remove(id,user) {
    const p = await prisma.product.findUnique({where:{id}});
    if (!p || p.status === 'INACTIVE') throw new HttpError(404,'Producto no encontrado');
    if (user.role === 'PROVEEDOR' && p.providerId !== user.providerId) throw new HttpError(403,'No puedes eliminar productos de otro proveedor');
    await prisma.product.update({where:{id},data:{status:'INACTIVE',available:false}});
    return true;
  }
};

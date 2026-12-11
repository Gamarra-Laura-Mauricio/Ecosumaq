import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';

const roles = ['ADMIN', 'COMPRADOR', 'PROVEEDOR'];
for (const name of roles) await prisma.role.upsert({ where: { name }, update: {}, create: { name, id: `role-${name.toLowerCase()}` } });
const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
const buyerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'COMPRADOR' } });
const providerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'PROVEEDOR' } });
const demoUsers = [
  { id:'usr-admin', name:'Administración EcoSumaq', email:'admin@ecosumaq.test', password:'Admin123*', roleId:adminRole.id },
  { id:'usr-buyer', name:'Comprador Demo', email:'comprador@ecosumaq.test', password:'Comprador123*', roleId:buyerRole.id },
  { id:'usr-provider', name:'María Quispe', email:'proveedor@ecosumaq.test', password:'Proveedor123*', roleId:providerRole.id }
];
for (const u of demoUsers) await prisma.user.upsert({ where:{email:u.email}, update:{name:u.name,roleId:u.roleId,status:'ACTIVE'}, create:{id:u.id,name:u.name,email:u.email,passwordHash:await bcrypt.hash(u.password,10),roleId:u.roleId} });
const categories = [
 ['cat-1','Frutas y verduras','Productos frescos de temporada'],
 ['cat-2','Comida preparada','Platos listos para disfrutar'],
 ['cat-3','Panadería y postres','Pan, pasteles y dulces'],
 ['cat-4','Bebidas','Jugos y bebidas artesanales']
];
for (const [id,name,description] of categories) await prisma.category.upsert({where:{name},update:{description},create:{id,name,description}});
await prisma.providerProfile.upsert({where:{userId:'usr-provider'},update:{businessName:'La Huertita de María'},create:{id:'prov-demo',userId:'usr-provider',businessName:'La Huertita de María',description:'Productos frescos y preparados con ingredientes locales.',address:'Cusco, Perú',phone:'987654321',yapePhone:'987654321',status:'VERIFIED'}});
const sampleProducts = [
 ['Tomates orgánicos','Tomates frescos de productores locales.',7.5,25,'cat-1','https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=900'],
 ['Canasta de verduras','Selección de verduras frescas de temporada.',18,12,'cat-1','https://images.unsplash.com/photo-1540420773420-3366772f4999?w=900'],
 ['Empanadas artesanales','Empanadas horneadas, hechas en casa.',4.5,30,'cat-2','https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900'],
 ['Pan campesino','Pan artesanal de masa madre.',9,15,'cat-3','https://images.unsplash.com/photo-1509440159596-0249088772ff?w=900'],
 ['Jugo de frutas','Jugo natural preparado al momento.',8,20,'cat-4','https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=900']
];
for (const [name,description,price,stock,categoryId,imageUrl] of sampleProducts) {
 const exists = await prisma.product.findFirst({where:{name,providerId:'prov-demo'}});
 if (!exists) await prisma.product.create({data:{providerId:'prov-demo',categoryId,name,description,price,stock,imageUrl}});
}
await prisma.$disconnect();
console.log('Seed EcoSumaq completado.');

import {productService} from './product.service.js';
const run = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
export const productController = {
 list:run(async(req,res)=>res.json({success:true,data:await productService.list(req.query)})),
 get:run(async(req,res)=>res.json({success:true,data:await productService.get(req.params.id)})),
 create:run(async(req,res)=>res.status(201).json({success:true,data:await productService.create(req.body,req.user)})),
 update:run(async(req,res)=>res.json({success:true,data:await productService.update(req.params.id,req.body,req.user)})),
 remove:run(async(req,res)=>res.json({success:true,message:'Producto desactivado',data:await productService.remove(req.params.id,req.user)}))
};

export const db = {
 users: [], providers: [], categories: [
  {id:'cat-1',name:'Frutas y verduras',description:'Productos frescos de temporada'},
  {id:'cat-2',name:'Comida preparada',description:'Platos listos para disfrutar'},
  {id:'cat-3',name:'Panadería y postres',description:'Pan, pasteles y dulces'},
  {id:'cat-4',name:'Bebidas',description:'Jugos y bebidas artesanales'}
 ], products: [], orders: [], reviews: [],
};
export const id = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;

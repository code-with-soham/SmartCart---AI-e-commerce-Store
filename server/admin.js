import {Router} from 'express'
import {z} from 'zod'
import {Category,Product,Order,User,Review,Coupon,PriceHistory,PriceAlert,Notification,transaction,statuses} from './models.js'
import {id,str,product,coupon} from './validation.js'
import {transition,stockNotice,wishlistNotice} from './commerce.js'
import {fail,idOf} from './logic.js'
export const adminRoutes=Router()
const r=adminRoutes
r.param('id',(req,res,next,v)=>{id.parse(v);next()})
export async function refreshRating(id,session){
 const p=await Product.findById(id).session(session)
 const reviews=[...p.sampleReviews,...await Review.find({product:id}).session(session)]
 p.reviewCount=reviews.length;p.rating=reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:0;await p.save({session})
}
r.get('/overview',async(req,res)=>{
 const orders=await Order.find().sort({createdAt:-1}),products=await Product.find({archived:false}).populate('category')
 const monthly={},categories={},best={}
 let revenue=0
 for(const o of orders.filter(o=>o.status==='Delivered')){
   revenue+=o.total
   const month=o.timeline.at(-1).at.toISOString().slice(0,7);monthly[month]=(monthly[month]||0)+o.total
   for(const l of o.items){categories[l.category]=(categories[l.category]||0)+l.price*l.quantity*o.total/o.subtotal;best[l.name]=(best[l.name]||0)+l.quantity}
 }
 const series=obj=>Object.entries(obj).sort(([a],[b])=>a.localeCompare(b)).map(([name,value])=>({name,value:Math.round(value)}))
 res.json({revenue,customers:await User.countDocuments({role:'customer'}),orders:orders.length,products:products.length,monthly:series(monthly),categories:series(categories),best:series(best).sort((a,b)=>b.value-a.value).slice(0,5),low:products.filter(p=>p.stock<=5),recent:orders.slice(0,8)})
})
r.get('/sales.csv',async(req,res)=>{const orders=await Order.find().sort({createdAt:-1});const rows=[['Order','Placed (UTC)','Status','Subtotal INR','Discount INR','Net INR'],...orders.map(o=>[o.id,o.createdAt.toISOString(),o.status,o.subtotal,o.discount,o.total])];res.attachment('smartcart-sales.csv').send(rows.map(row=>row.join(',')).join('\r\n'))})
async function saveProduct(req,res){
 const b=product.parse(req.body)
 const p=await transaction(async session=>{
   if(!await Category.findById(b.category).session(session))fail('Unknown category.')
   let p=req.params.id?await Product.findOne({_id:req.params.id,archived:false}).session(session):new Product()
   if(!p)fail('Product not found.',404)
   const oldPrice=p.price,oldStock=p.stock??Infinity
   Object.assign(p,b);await p.save({session})
   if(oldPrice!==b.price){
     await PriceHistory.create([{product:p._id,price:p.price}],{session})
     const alerts=await PriceAlert.find({product:p._id,triggered:false,target:{$gte:p.price}}).session(session)
     for(const a of alerts){await Notification.create([{user:a.user,category:'Price drop',message:p.name+' reached your target at ₹'+p.price+'.',path:'/product/'+p._id}],{session});a.triggered=true;await a.save({session})}
   }
   const events=[];if(oldStock===0&&p.stock>0)events.push('Back in stock');if(p.price<oldPrice)events.push('Wishlist discount')
   for(const kind of events)await wishlistNotice(p,kind,session)
   await stockNotice(p,oldStock,session);return p
 });res.json(p)
}
r.post('/products',saveProduct);r.put('/products/:id',saveProduct)
r.delete('/products/:id',async(req,res)=>{const p=await Product.findOneAndUpdate({_id:req.params.id,archived:false},{archived:true});if(!p)fail('Product not found.',404);res.sendStatus(204)})
r.post('/categories',async(req,res)=>{const name=str(80).parse(req.body.name);res.status(201).json(await Category.create({name}))})
r.put('/categories/:id',async(req,res)=>{const c=await Category.findByIdAndUpdate(req.params.id,{name:str(80).parse(req.body.name)},{returnDocument:'after'});if(!c)fail('Category not found.',404);res.json(c)})
r.delete('/categories/:id',async(req,res)=>{if(await Product.exists({category:req.params.id}))fail('Move products out of this category first.',409);await Category.deleteOne({_id:req.params.id});res.sendStatus(204)})
r.get('/orders',async(req,res)=>res.json(await Order.find().populate('user','name').sort({createdAt:-1})))
r.put('/orders/:id',async(req,res)=>res.json(await transition(req.user._id,req.params.id,z.enum([...statuses,'Cancelled']).parse(req.body.status),true)))
r.get('/customers',async(req,res)=>res.json(await User.find({role:'customer'}).select('name email active createdAt')))
r.put('/customers/:id',async(req,res)=>{const u=await User.findOneAndUpdate({_id:req.params.id,role:'customer'},{active:z.boolean().parse(req.body.active)});if(!u)fail('Customer not found.',404);res.sendStatus(204)})
r.get('/coupons',async(req,res)=>res.json(await Coupon.find()))
r.post('/coupons',async(req,res)=>res.json(await Coupon.create(coupon.parse(req.body))))
r.put('/coupons/:id',async(req,res)=>res.json(await Coupon.findByIdAndUpdate(req.params.id,coupon.parse(req.body),{returnDocument:'after',runValidators:true})))
r.delete('/coupons/:id',async(req,res)=>{await Coupon.deleteOne({_id:req.params.id});res.sendStatus(204)})
r.get('/reviews',async(req,res)=>res.json(await Review.find().populate('user','name').populate('product','name')))
r.delete('/reviews/:id',async(req,res)=>{await transaction(async session=>{const review=await Review.findByIdAndDelete(req.params.id,{session});if(!review)fail('Review not found.',404);await refreshRating(review.product,session)});res.sendStatus(204)})


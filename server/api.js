import {advanced,activeCoupons} from './phase2.js'
import {search,gifts,occasions,sentiment} from './discovery.js'
import express from 'express'
import cors from 'cors'
import {rateLimit} from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import {z} from 'zod'
import {User,Product,Category,Cart,Wishlist,Order,Review,Coupon,PriceHistory,PriceAlert,Notification,BrowsingHistory,transaction} from './models.js'
import {bundles,recommendations,ecoScore,fail,idOf} from './logic.js'
import {address,id,str,amount} from './validation.js'
import {quote,checkout,transition} from './commerce.js'
import {adminRoutes,refreshRating} from './admin.js'
const code=z.string().trim().max(20).toUpperCase().default('')
export function makeApp(secret){
 const app=express(),api=express.Router()
 app.disable('x-powered-by');app.use('/api',(req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});next()});app.use('/api',cors({origin:process.env.APP_ORIGIN||'http://localhost:5173'}),express.json({limit:'64kb'}),api)
 api.use(async(req,res,next)=>{
   const token=req.headers.authorization?.split(' ')[1]
   if(token){let payload;try{payload=jwt.verify(token,secret,{algorithms:['HS256']})}catch{fail('Please sign in again.',401)}
     if(typeof payload.sub!=='string'||!id.safeParse(payload.sub).success)fail('Invalid login token.',401);req.user=await User.findOne({_id:payload.sub,active:true});if(!req.user)fail('Account unavailable.',401)}
   next()
 })
 api.use(rateLimit({windowMs:60000,limit:600,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many requests. Please retry shortly.'}}))
 api.param('id',(req,res,next,v)=>{id.parse(v);next()})
 const auth=(req,res,next)=>req.user?next():next(Object.assign(Error('Please sign in to continue.'),{status:401}))
 advanced(api,auth)
 const account=u=>({id:u._id,name:u.name,email:u.email,role:u.role,addresses:u.addresses,preferences:u.preferences})
 const loginResult=u=>({user:account(u),token:jwt.sign({},secret,{subject:idOf(u),expiresIn:'8h',algorithm:'HS256'})})
 api.use('/auth',rateLimit({windowMs:15*60000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many attempts. Try again later.'}}))
 const credentials=z.object({email:z.string().email().max(200).toLowerCase(),password:z.string().min(8).max(72).refine(v=>Buffer.byteLength(v)<=72)})
 api.post('/auth/register',async(req,res)=>{const b=credentials.extend({name:str(80)}).parse(req.body);const u=await User.create({name:b.name,email:b.email,passwordHash:await bcrypt.hash(b.password,12)});res.status(201).json(loginResult(u))})
 api.post('/auth/login',async(req,res)=>{const b=credentials.parse(req.body),u=await User.findOne({email:b.email,active:true}).select('+passwordHash');if(!u||!await bcrypt.compare(b.password,u.passwordHash))fail('Email or password is incorrect.',401);res.json(loginResult(u))})
 api.get('/categories',async(req,res)=>res.json(await Category.find().sort({_id:1})))
 api.get('/products',async(req,res)=>{
   const q=z.object({search:z.string().max(120).default(''),category:id.optional(),min:z.coerce.number().nonnegative().optional(),max:z.coerce.number().nonnegative().optional(),rating:z.coerce.number().min(0).max(5).optional(),available:z.enum(['1']).optional(),eco:z.enum(['1']).optional(),sort:z.enum(['featured','price-low','price-high','rating','popular']).default('featured')}).parse(req.query)
   const filter={archived:false};if(q.category)filter.category=q.category
   if(q.min!==undefined||q.max!==undefined)filter.price={...(q.min!==undefined?{$gte:q.min}:{}),...(q.max!==undefined?{$lte:q.max}:{})}
   if(q.rating)filter.rating={$gte:q.rating};if(q.available)filter.stock={$gt:0}
   let rows=await Product.find(filter).populate('category').lean()
   rows=search(rows,q.search).rows.filter(p=>!q.eco||ecoScore(p)>=60)
   if(q.sort==='popular'){const sales=await Order.aggregate([{$match:{status:{$ne:'Cancelled'}}},{$unwind:'$items'},{$group:{_id:'$items.product',sold:{$sum:'$items.quantity'}}}]);const sold=new Map(sales.map(s=>[idOf(s),s.sold]));rows.sort((a,b)=>(sold.get(idOf(b))||0)-(sold.get(idOf(a))||0)||b.reviewCount-a.reviewCount)}
   else if(q.sort!=='featured')rows.sort((a,b)=>q.sort==='rating'?b.rating-a.rating:q.sort==='price-low'?a.price-b.price:b.price-a.price)
   if(req.query.page!==undefined){const page=z.coerce.number().int().positive().parse(req.query.page),size=z.coerce.number().int().min(1).max(60).default(12).parse(req.query.size);res.set('X-Total-Count',String(rows.length));rows=rows.slice((page-1)*size,page*size)}
   res.json(rows)
 })
 api.get('/products/:id',async(req,res)=>{const p=await Product.findOne({_id:req.params.id,archived:false}).populate('category');if(!p)fail('Product not found.',404);res.json({product:p,history:await PriceHistory.find({product:p._id}).sort({createdAt:1}),reviews:(await Review.find({product:p._id}).populate('user','name').sort({createdAt:-1}).lean()).map(r=>({...r,sentiment:sentiment(r.comment).label}))})})
 api.post('/products/:id/view',auth,async(req,res)=>{if(!await Product.exists({_id:req.params.id,archived:false}))fail('Product not found.',404);await BrowsingHistory.updateOne({user:req.user._id,product:req.params.id},{$set:{updatedAt:new Date()}},{upsert:true});res.sendStatus(204)})
 api.get('/recent',auth,async(req,res)=>res.json((await BrowsingHistory.find({user:req.user._id}).sort({updatedAt:-1}).limit(12).populate({path:'product',populate:'category'})).map(h=>h.product).filter(p=>p&&!p.archived)))
 api.get('/recommendations',async(req,res)=>{const q=z.object({anchor:id.optional(),recent:z.string().max(310).optional()}).parse(req.query);res.json(await recommendations(req.user,q.anchor,q.recent?z.array(id).parse(q.recent.split(',')):[]))})
 api.get('/budget',async(req,res)=>{const q=z.object({category:id,budget:z.coerce.number().int().positive().max(100000000)}).parse(req.query);res.json(bundles(await Product.find({category:q.category,archived:false}).populate('category').lean(),q.budget))})
 api.get('/compare',async(req,res)=>{const ids=z.array(id).min(1).max(3).parse(String(req.query.ids||'').split(','));const rows=await Product.find({_id:{$in:ids},archived:false}).populate('category');if(rows.length!==ids.length||new Set(rows.map(p=>idOf(p.category))).size!==1)fail('Choose up to three distinct products from one category.');res.json(rows)})
 api.get('/me',auth,(req,res)=>res.json(account(req.user)))
 api.put('/me',auth,async(req,res)=>{const b=z.object({name:str(80),addresses:z.array(address).max(12),preferences:z.array(str(80)).max(12)}).parse(req.body);Object.assign(req.user,b);await req.user.save();res.json(account(req.user))})
 const lists=async user=>({items:(await Cart.findOne({user}).populate({path:'items.product',populate:'category'}))?.items||[],wishlist:(await Wishlist.findOne({user}).populate({path:'products',populate:'category'}))?.products.filter(p=>!p.archived)||[]})
 api.get('/lists',auth,async(req,res)=>res.json(await lists(req.user._id)))
 api.put('/cart',auth,async(req,res)=>{
   const {items,mode}=z.object({items:z.array(z.object({product:id,quantity:z.number().int().min(0).max(99)})).min(1).max(60),mode:z.enum(['set','add']).default('set')}).parse(req.body)
   await transaction(async session=>{let c=await Cart.findOne({user:req.user._id}).session(session)||new Cart({user:req.user._id})
     for(const l of items){const p=await Product.findById(l.product).session(session),line=c.items.find(i=>idOf(i.product)===l.product),n=l.quantity+(mode==='add'?(line?.quantity||0):0)
       if(n>0&&(!p||p.archived||p.stock<n||n>99))fail('Requested quantity is unavailable.',409)
       if(!n){if(line)line.deleteOne()}else if(line)line.quantity=n;else c.items.push({...l,quantity:n})}
     await c.save({session})});res.json(await lists(req.user._id))
 })
 api.put('/wishlist/:id',auth,async(req,res)=>{const {saved}=z.object({saved:z.boolean()}).parse(req.body);if(!await Product.exists({_id:req.params.id,archived:false}))fail('Product unavailable.',404);await Wishlist.updateOne({user:req.user._id},{[saved?'$addToSet':'$pull']:{products:req.params.id}},{upsert:true});res.json(await lists(req.user._id))})
 api.post('/quote',auth,async(req,res)=>res.json(await quote(req.user._id,code.parse(req.body.code))))
 api.post('/orders',auth,async(req,res)=>res.status(201).json(await checkout(req.user._id,z.object({code,address,payment:z.enum(['Cash on delivery','Simulated payment']),requestId:z.string().uuid()}).parse(req.body))))
 api.get('/orders',auth,async(req,res)=>res.json(await Order.find({user:req.user._id}).sort({createdAt:-1})))
 api.get('/orders/:id',auth,async(req,res)=>{const o=await Order.findOne({_id:req.params.id,user:req.user._id});if(!o)fail('Order not found.',404);res.json(o)})
 api.post('/orders/:id/cancel',auth,async(req,res)=>res.json(await transition(req.user._id,req.params.id,'Cancelled')))
 api.post('/products/:id/reviews',auth,async(req,res)=>{const b=z.object({rating:z.number().int().min(1).max(5),comment:str(800)}).parse(req.body);if(!await Order.exists({user:req.user._id,'items.product':req.params.id,status:'Delivered'}))fail('Reviews require a delivered purchase.',403);await transaction(async session=>{await Review.create([{...b,user:req.user._id,product:req.params.id}],{session});await refreshRating(req.params.id,session)});res.sendStatus(201)})
 api.put('/products/:id/alert',auth,async(req,res)=>{const target=amount.parse(req.body.target);const p=await Product.findOne({_id:req.params.id,archived:false});if(!p||target>=p.price)fail('Choose a target below the current price.');await PriceAlert.updateOne({user:req.user._id,product:p._id},{$set:{target,triggered:false}},{upsert:true});res.sendStatus(204)})
 api.get('/notifications',auth,async(req,res)=>res.json(await Notification.find({user:req.user._id}).sort({createdAt:-1})))
 api.put('/notifications/read',auth,async(req,res)=>{await Notification.updateMany({user:req.user._id},{read:true});res.sendStatus(204)})
 api.post('/contact',rateLimit({windowMs:60000,limit:6,message:{error:'Please wait before sending another message.'}}),async(req,res)=>{
   const b=z.object({email:z.string().email().max(200),message:str(600)}).parse(req.body)
   const admins=await User.find({role:'admin',active:true})
   if(!admins.length)fail('The store contact desk is unavailable.',503)
   await Notification.insertMany(admins.map(u=>({user:u._id,message:'Contact from '+b.email+' · '+b.message,path:'/notifications'})))
   res.sendStatus(201)
 })
 api.post('/chat',async(req,res)=>{
   const m=str(320).parse(req.body.message).toLowerCase()
   let reply,products=[],path
   if(/order|track|delivery status/.test(m)){const o=req.user&&await Order.findOne({user:req.user._id}).sort({createdAt:-1});reply=!req.user?'Sign in to see your order status.':o?'Your latest order is '+o.status+'.':'You have no orders yet.';path=req.user?'/orders':'/login'}
   else if(/return|policy|refund/.test(m))reply='For this demo, returns may be requested within seven days of delivery through Contact. You can cancel an order before shipment in My orders.'
   else if(/discount|coupon|promo/.test(m)){const codes=await activeCoupons();reply=codes.map(c=>c.code+' saves '+c.percent+'% on ₹'+c.minimum+' or more.').join(' ')||'There are no active coupons.'}
   else if(/gift/.test(m)){const occasion=Object.keys(occasions).find(x=>m.includes(x.toLowerCase()))||'Birthday';const cap=m.match(/under\s*₹?\s*([\d,]+)/);products=gifts(await Product.find({archived:false,stock:{$gt:0}}).populate('category').lean(),{occasion,recipient:'Friend',budget:cap?Number(cap[1].replaceAll(',','')):2000,interest:'technology'}).slice(0,3).map(x=>x.product);reply='Gift ideas for '+occasion+' using a friend and technology profile. Refine the preferences in Gift Finder.';path='/gifts'}
   else if(/compare/.test(m)){const matches=search(await Product.find({archived:false}).populate('category'),m).rows;products=matches.filter(p=>String(p.category._id)===String(matches[0]?.category._id)).slice(0,2);reply=products.length===2?'Compare these options by price and rating.':'There are fewer than two matching products in this category.';path='/compare'+(products.length===2?'?ids='+products.map(p=>p._id).join(','):'')}
   else if(/wishlist|assistant|cart|profile/.test(m)){const key=m.match(/wishlist|compare|assistant|cart|profile/)[0];path='/'+(key==='assistant'?'budget':key);reply='Open your '+key+' here.'}
   else{const cap=m.match(/(?:under|below|budget|within|₹|rs\.?)\s*₹?\s*([\d,]+)/);const words=m.replace(/[\d,₹]/g,'').split(/\W+/).filter(w=>w.length>1&&!['show','me','some','find','products','under','below','within','budget','for','any','the','and','please','rs','in'].includes(w))
     const all=await Product.find({archived:false,stock:{$gt:0},...(cap?{price:{$lte:Number(cap[1].replaceAll(',',''))}}:{})}).populate('category').sort({rating:-1})
     products=search(all,m).rows.slice(0,4)
     reply=products.length?'Here are available picks that match your request.':'Try a category, a brand, or “products under ₹3000”.'}
   res.json({reply,products,path})
 })
 api.use('/admin',auth,(req,res,next)=>req.user.role==='admin'?next():next(Object.assign(Error('Administrator access required.'),{status:403})),adminRoutes)
 api.use((req,res)=>res.status(404).json({error:'API route not found.'}))
 app.use((e,req,res,next)=>{const status=e.status||((e instanceof z.ZodError||e.name==='ValidationError')?400:e.code===11000?409:500);if(status===500)console.error(e);res.status(status).json({error:e instanceof z.ZodError?e.issues.map(i=>i.path.join('.')+' '+i.message).join(', '):e.code===11000?'This record already exists.':status===500?'An unexpected server error occurred.':e.message})})
 return app
}


import {z} from 'zod'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import {User,Product,Order,Review,Coupon,SearchTerm,Notification,transaction,statuses} from './models.js'
import {str,amount} from './validation.js'
import {search,gifts,occasions,recipients,sentiment} from './discovery.js'
import {spending,forecast,budgetNotice} from './insights.js'
import {fail} from './logic.js'
const catalogue=()=>Product.find({archived:false}).populate('category').lean()
export const activeCoupons=()=>Coupon.find({active:true,$or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}]})
const site=()=>new URL(process.env.WEBSITE_URL||process.env.APP_ORIGIN||(process.env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL:'http://localhost:5173'))
export function advanced(api,auth){
 const admin=(req,res,next)=>req.user.role==='admin'?next():fail('Administrator access required.',403)
 api.get('/discovery',async(req,res)=>{
 const term=z.string().trim().max(120).default('').parse(req.query.q),rows=await catalogue(),result=search(rows,term)
 const popular=await SearchTerm.find().sort({count:-1}).limit(5)
 res.json({terms:result.terms,products:term?result.rows.slice(0,5):[],popular:popular.map(x=>x.term)})})
 api.post('/searches',async(req,res)=>{const term=str(100).parse(req.body.term).toLowerCase();const {rows,terms}=search(await catalogue(),term);if(rows.length&&terms.length){const normalized=terms.join(' ');await SearchTerm.updateOne({term:normalized},{$inc:{count:1}},{upsert:true})}res.sendStatus(204)})
 api.get('/gifts',async(req,res)=>{const b=z.object({occasion:z.enum(Object.keys(occasions)),recipient:z.enum(Object.keys(recipients)),budget:z.coerce.number().int().positive().max(1e8),interest:str(80)}).parse(req.query);res.json(gifts(await catalogue(),b))})
 api.get('/trending',async(req,res)=>{const best=await Order.aggregate([{$match:{createdAt:{$gte:new Date(Date.now()-30*86400000)},status:{$ne:'Cancelled'}}},{$unwind:'$items'},{$group:{_id:'$items.product',units:{$sum:'$items.quantity'}}},{$sort:{units:-1}}]);const rows=await catalogue();res.json(best.map(x=>rows.find(p=>String(p._id)===String(x._id))).filter(Boolean).slice(0,4))})
 api.get('/offers',async(req,res)=>res.json((await activeCoupons()).filter(c=>c.expiresAt)))
 api.get('/spending',auth,async(req,res)=>res.json(spending(await Order.find({user:req.user._id,status:'Delivered'}).lean(),req.user.monthlyBudget)))
 api.put('/spending/budget',auth,async(req,res)=>{const budget=z.number().int().min(0).max(1e8).parse(req.body.budget);await transaction(async session=>{await User.updateOne({_id:req.user._id},{monthlyBudget:budget},{session});await budgetNotice(req.user._id,session)});res.sendStatus(204)})
 api.get('/admin/insights',auth,admin,async(req,res)=>{
 const reviews=await Review.find().populate('product','name'),counts={Positive:0,Negative:0,Neutral:0},negative={},keywords={}
 for(const r of reviews){const v=sentiment(r.comment);counts[v.label]++;if(v.label==='Negative')negative[r.product.name]=(negative[r.product.name]||0)+1;for(const k of v.keywords)keywords[k]=(keywords[k]||0)+1}
 const rank=obj=>Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,8)
 res.json({forecast:forecast(await Order.find({status:'Delivered'}).lean(),await catalogue()),feedback:{count:reviews.length,percent:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,reviews.length?Math.round(v*100/reviews.length):0])),negative:rank(negative).filter(([,n])=>n>=2),keywords:rank(keywords)}})})
 api.put('/notifications/:id/seen',auth,async(req,res)=>{const r=await Notification.updateOne({_id:req.params.id,user:req.user._id},{read:true});if(!r.matchedCount)fail('Notification unavailable.',404);res.sendStatus(204)})
 api.get('/products/:id/qr',async(req,res)=>{if(!await Product.exists({_id:req.params.id,archived:false}))fail('Product unavailable.',404);const url=new URL('/product/'+req.params.id,site());res.attachment('product-'+req.params.id+'.png').type('png').send(await QRCode.toBuffer(url.href,{width:300,margin:4}))})
 api.get('/orders/:id/invoice',auth,async(req,res)=>{
 const o=await Order.findOne({_id:req.params.id,...(req.user.role==='admin'?{}:{user:req.user._id})}).populate('user','name email')
 if(!o)fail('Order unavailable.',404);if(!statuses.slice(1).includes(o.status))fail('Invoice available after confirmation.',409)
 const ref='SC-'+o.id.toUpperCase(),qr=await QRCode.toBuffer(ref),pdf=new PDFDocument({size:'A4',margin:45})
 res.attachment(ref+'.pdf').type('pdf');pdf.pipe(res);pdf.font('public/fonts/dm-sans-400.ttf')
 pdf.roundedRect(45,42,32,32,7).fill('#087e60').fillColor('white').fontSize(14).text('SC',50,51,{lineBreak:false});pdf.fillColor('#142733').fontSize(25).text('SmartCart',86,43);pdf.image(qr,460,39,{width:80})
 pdf.fontSize(12).text('Demonstration invoice',45,95).fontSize(10).text(ref).text('Order '+o.id+'   |   '+o.createdAt.toISOString().slice(0,10)).moveDown()
 pdf.text(o.user.name+'   |   '+o.user.email).text('Deliver to '+o.address.recipient).text(o.address.line+', '+o.address.city+' '+o.address.pin).moveDown()
 pdf.text('ITEM / QUANTITY / UNIT PRICE / LINE TOTAL').moveDown(.4)
 for(const l of o.items)pdf.text(l.name+'   |   '+l.quantity+' x INR '+l.price+'   |   INR '+l.price*l.quantity).moveDown(.4)
 pdf.moveDown().text('Subtotal   INR '+o.subtotal).text('Coupon discount   INR '+o.discount).text('Delivery   INR 0').fontSize(15).text('Total   INR '+o.total).fontSize(10).text(o.payment+'   |   '+(o.payment==='Simulated payment'?'Simulated success':o.status==='Delivered'?'Collected on delivery (demo)':'Due on delivery')).end()
 })
}


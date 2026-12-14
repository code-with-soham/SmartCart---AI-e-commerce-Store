import {budgetNotice} from './insights.js'
import {Wishlist,Cart,Coupon,Order,Product,User,Notification,transaction,statuses} from './models.js'
import {fail,idOf} from './logic.js'
export async function wishlistNotice(product,kind,session){
 const lists=await Wishlist.find({products:product._id}).session(session)
 await Notification.insertMany(lists.map(list=>({user:list.user,category:kind,message:kind+' · '+product.name+' · ₹'+product.price,path:'/product/'+product.id})),{session})
}
export async function stockNotice(product,previous,session){
  if(product.stock>5||!(previous>5||previous>0&&product.stock===0))return
  const admins=await User.find({role:'admin',active:true}).session(session)
  await Notification.insertMany(admins.map(u=>({user:u._id,category:'Inventory',message:product.name+' has '+product.stock+' units remaining.',path:'/admin/inventory'})),{session})
}
export async function quote(user,code,session=null){
  const cart=await Cart.findOne({user}).session(session).populate('items.product')
  if(!cart?.items.length)fail('Your cart is empty.')
  const items=[]
  for(const line of cart.items){
    const p=line.product
    if(!p||p.archived||p.stock<line.quantity)fail((p?.name||'Product')+' is unavailable in that quantity.',409)
    const category=await p.populate({path:'category',options:{session}})
    items.push({product:p._id,name:p.name,image:p.images[0],category:category.category.name,price:p.price,quantity:line.quantity})
  }
  const subtotal=items.reduce((n,l)=>n+l.price*l.quantity,0)
  let discount=0
  if(code){const c=await Coupon.findOne({code,active:true}).session(session);if(!c||c.expiresAt&&c.expiresAt<=new Date()||subtotal<c.minimum)fail('Coupon is invalid or its minimum spend has not been reached.');discount=Math.round(subtotal*c.percent/100)}
  return {items,subtotal,discount,total:subtotal-discount,coupon:code}
}
export async function checkout(user,body){
  return transaction(async session=>{
    const previous=await Order.findOne({user,requestId:body.requestId}).session(session)
    if(previous)return previous
    const totals=await quote(user,body.code,session)
    for(const line of totals.items){
      const p=await Product.findOneAndUpdate({_id:line.product,archived:false,stock:{$gte:line.quantity}},{$inc:{stock:-line.quantity}},{returnDocument:'after',session})
      if(!p)fail('Stock changed. Please review your cart.',409)
      await stockNotice(p,p.stock+line.quantity,session)
    }
    const [order]=await Order.create([{...totals,user,address:body.address,payment:body.payment,requestId:body.requestId,status:statuses[0],timeline:[{status:statuses[0],at:new Date()}]}],{session})
    await Cart.updateOne({user},{$set:{items:[]}},{session})
    return order
  })
}
export async function transition(user,id,next,admin=false){
  return transaction(async session=>{
    const o=await Order.findOne({_id:id,...(admin?{}:{user})}).session(session)
    if(!o)fail('Order not found.',404)
    const pos=statuses.indexOf(o.status)
    if(next==='Cancelled'){
      if(pos<0||pos>=3)fail('This order can no longer be cancelled.',409)
      for(const l of o.items){
        const p=await Product.findOneAndUpdate({_id:l.product},{$inc:{stock:l.quantity}},{session,returnDocument:'after'})
        if(p&&!p.archived&&p.stock===l.quantity)await wishlistNotice(p,'Back in stock',session)
      }
    }else if(!admin||pos<0||next!==statuses[pos+1])fail('Invalid order status transition.',409)
    o.status=next;o.timeline.push({status:next,at:new Date()});await o.save({session});if(next==='Delivered')await budgetNotice(o.user,session)
    await Notification.create([{user:o.user,category:'Order',message:'Order '+idOf(o).slice(-6).toUpperCase()+' · '+next,path:'/orders/'+o._id}],{session})
    return o
  })
}


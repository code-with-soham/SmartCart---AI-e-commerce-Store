import {Order,Product,User,Notification} from './models.js'
const month=d=>new Date(d).toISOString().slice(0,7)
export function spending(orders,budget=0,now=new Date()){
 let total=0,savings=0;const months={},categories={},units={}
 const completed=orders.filter(o=>o.status==='Delivered').map(o=>({...o,delivered:o.timeline.find(t=>t.status==='Delivered')?.at||o.updatedAt})).sort((a,b)=>new Date(b.delivered)-new Date(a.delivered))
 for(const o of completed){const key=month(o.delivered);months[key]=(months[key]||0)+o.total;total+=o.total;savings+=o.discount
 for(const l of o.items){categories[l.category]=(categories[l.category]||0)+l.quantity*l.price*o.total/o.subtotal;units[l.category]=(units[l.category]||0)+l.quantity}}
 const series=o=>Object.entries(o).sort().map(([name,value])=>({name,value:Math.round(value)}))
 return {total,savings,count:completed.length,average:completed.length?Math.round(total/completed.length):0,monthly:series(months),categories:series(categories),top:Object.keys(units).sort((a,b)=>units[b]-units[a])[0]||null,recent:completed.slice(0,6).map(o=>({id:o._id,total:o.total,date:o.delivered})),budget,remaining:budget-(months[month(now)]||0)}
}
export function forecast(orders,products,now=new Date()){
 const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-3,1))
 const keys=[0,1,2].map(i=>month(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1)))
 const delivered=orders.filter(o=>o.status==='Delivered')
 const metrics=spending(delivered)
 const amounts=keys.map(k=>metrics.monthly.find(x=>x.name===k)?.value||0)
 if(!amounts.every(x=>x>0))return {available:false,monthly:metrics.monthly}
 const units={}
 for(const o of delivered){const at=o.timeline.find(t=>t.status==='Delivered')?.at||o.updatedAt;if(!keys.includes(month(at)))continue;for(const l of o.items)units[l.product]=(units[l.product]||0)+l.quantity}
 return {available:true,monthly:metrics.monthly,estimate:Math.round(amounts.reduce((a,b)=>a+b)/3),growth:Math.round(100*(amounts[2]-amounts[1])/amounts[1]),demand:products.filter(p=>units[p._id]).map(p=>{const demand=Math.ceil(units[p._id]/3);return {name:p.name,demand,replenish:Math.max(0,demand-p.stock)}})}
}
export async function budgetNotice(user,session){
 const u=await User.findById(user).session(session);if(!u.monthlyBudget)return
 const orders=await Order.find({user,status:'Delivered'}).session(session).lean()
 const {remaining}=spending(orders,u.monthlyBudget)
 if(remaining>u.monthlyBudget*.2)return
 const level=remaining<=0?'reached':'approaching'
 await Notification.updateOne({user,eventKey:'budget:'+month(Date.now())+':'+level},{$setOnInsert:{category:'Budget',message:'Your spending is '+level+' your monthly budget.',path:'/spending'}},{upsert:true,session})
}


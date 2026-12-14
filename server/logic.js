import {Product,Order,BrowsingHistory} from './models.js'
export function fail(message,status=400){throw Object.assign(new Error(message),{status})}
export const idOf=value=>String(value?._id??value)
export const ecoScore=product=>product.eco.filter(Boolean).length*20
export function bundles(products,budget){
  const eligible=products.filter(p=>p.stock>0&&p.price<=budget).sort((a,b)=>b.price-a.price)
  const best=[]
  // Retain the three closest distinct combinations, with at most three products per set.
  function visit(start,items,total,savings){
    if(items.length){best.push({items:[...items],total,savings,remaining:budget-total});best.sort((a,b)=>b.total-a.total||b.savings-a.savings);best.length=Math.min(best.length,3)}
    if(items.length===3)return
    for(let i=start;i<eligible.length;i++){const p=eligible[i];if(total+p.price<=budget)visit(i+1,[...items,p],total+p.price,savings+p.mrp-p.price)}
  }
  visit(0,[],0,0);return best
}
export async function recommendations(user,anchor,guestIds=[]){
  const products=await Product.find({archived:false,stock:{$gt:0}}).populate('category').lean()
  const history=user?await BrowsingHistory.find({user:user._id}).sort({updatedAt:-1}).limit(12):[]
  const orders=user?await Order.find({user:user._id,status:{$ne:'Cancelled'}}).sort({createdAt:-1}).limit(20):[]
  const byId=new Map(products.map(p=>[idOf(p),p]))
  const references=[...(anchor?[anchor]:[]),...history.map(h=>h.product),...guestIds,...orders.flatMap(o=>o.items.map(i=>i.product))].map(id=>byId.get(idOf(id))).filter(Boolean)
  const rank=products.filter(p=>idOf(p)!==String(anchor)).map(p=>{
    let score=p.rating/5,reason='A highly rated pick from our catalogue.'
    if(user?.preferences.includes(p.category.name)){score+=5;reason='Matches your preferred category, '+p.category.name+'.'}
    for(const [i,r] of references.entries()){
      const match=idOf(p.category)===idOf(r.category)
      score+=((match?6:0)+p.tags.filter(t=>r.tags.includes(t)).length*2+Math.min(p.price,r.price)/Math.max(p.price,r.price))/(1+i*.4)
      if(match&&i===0)reason='Because you explored '+r.name+'.'
    }
    return {...p,score,reason}
  }).sort((a,b)=>b.score-a.score)
  let together=[]
  if(anchor){
    const counts=new Map()
    for(const o of await Order.find({'items.product':anchor,status:{$ne:'Cancelled'}}))for(const line of o.items){const id=idOf(line.product);if(id!==anchor&&byId.has(id))counts.set(id,(counts.get(id)||0)+1)}
    together=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([id])=>byId.get(id))
  }
  return {recommended:rank.slice(0,8),similar:anchor?rank.filter(p=>idOf(p.category)===idOf(byId.get(anchor)?.category)).slice(0,4):[],together}
}


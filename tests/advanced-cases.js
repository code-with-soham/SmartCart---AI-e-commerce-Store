import {test} from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {forecast,spending} from '../server/insights.js'
import {sentiment} from '../server/discovery.js'
export function advancedCases(context){
 test('discovery corrects spelling, applies natural price limits and paginates',async()=>{
 const {get,post,ok}=context()
 assert.equal(ok(await get('/discovery?q=hedphone')).terms[0],'headphone')
 assert.ok(ok(await get('/discovery?q=samsng')).products.some(p=>p.brand==='Samsung'||p.name.includes('Samsung')))
 assert.deepEqual(ok(await get('/products?search=mobile%20under%2015000')),[])
 assert.equal(ok(await get('/products?page=2&size=3')).length,3)
 ok(await post('/searches',{term:'samsng'}),204);assert.ok(ok(await get('/discovery')).popular.includes('samsung'))
 })
 test('gift preferences and chatbot intents return affordable database products',async()=>{
 const {get,post,ok}=context();const gifts=ok(await get('/gifts?occasion=Birthday&recipient=Friend&interest=Technology&budget=2000'));assert.ok(gifts.length&&gifts[0].reason.includes('Technology'))
 assert.ok(gifts.every((x,i)=>x.product.price<=2000&&x.product.stock&&(!i||x.score<=gifts[i-1].score)))
 const gift=ok(await post('/chat',{message:'Suggest a birthday gift'}));assert.equal(gift.path,'/gifts')
 assert.equal(ok(await post('/chat',{message:'Find laptops under 50000'})).products.length,0)
 assert.match(ok(await post('/chat',{message:'Compare two smartphones'})).reply,/fewer/)
 })
 test('owner analytics, monthly budget thresholds and per-event deduplication',async()=>{
 const {get,put,ok,shopper,cartOrder}=context()
 const s=ok(await get('/spending',shopper));assert.equal(s.count,1);assert.equal(s.total,cartOrder.total);assert.equal(s.savings,cartOrder.discount);assert.equal(s.average,s.total)
 for(let i=0;i<2;i++)ok(await put('/spending/budget',{budget:s.total},shopper),204)
 const notices=ok(await get('/notifications',shopper)).filter(n=>n.category==='Budget');assert.equal(notices.length,1)
 ok(await put('/notifications/'+notices[0]._id+'/seen',{},shopper),204)
 assert.equal(ok(await get('/spending',shopper)).remaining,0);ok(await get('/spending'),401)
 })
 test('invoice eligibility, ownership, PDF and QR formats',async()=>{
 const {get,post,ok,admin,shopper,p,cartOrder,url}=context()
 const path='/orders/'+cartOrder._id+'/invoice';ok(await get(path),401)
 const guest=ok(await post('/auth/register',{name:'Guest',email:'invoice@example.test',password:'GuestPass!42'}),201)
 ok(await get(path,guest.token),404);const cancelled=ok(await get('/orders',shopper)).find(o=>o.status==='Cancelled');ok(await get('/orders/'+cancelled._id+'/invoice',shopper),409)
 for(const token of [shopper,admin]){const r=await fetch(url+'/api'+path,{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,200);const buf=Buffer.from(await r.arrayBuffer());assert.equal(buf.subarray(0,5).toString(),'%PDF-');mkdirSync('.local/tests',{recursive:true});writeFileSync('.local/tests/invoice.pdf',buf)}
 const qr=await fetch(url+'/api/products/'+p._id+'/qr');assert.equal(qr.headers.get('Content-Type'),'image/png');assert.equal(Buffer.from(await qr.arrayBuffer()).subarray(1,4).toString(),'PNG')
 })
 test('feedback, forecasts and delivered-only aggregation',async()=>{
 const {get,ok,admin,shopper}=context();assert.equal(sentiment('not great').label,'Negative');assert.equal(sentiment('not bad').label,'Positive');assert.equal(sentiment('arrived Tuesday').label,'Neutral')
 const now=new Date('2026-12-11Z'),fixture=[9,10,11].map((m,i)=>({status:'Delivered',timeline:[{status:'Delivered',at:new Date(Date.UTC(2026,m-1,10))}],total:100*(i+1),subtotal:100*(i+1),discount:0,items:[{product:'p',category:'Books',name:'Story',price:100,quantity:i+1}]}))
 const f=forecast(fixture,[{_id:'p',name:'Story',stock:1}],now);assert.equal(f.estimate,200);assert.equal(f.growth,50);assert.deepEqual(f.demand,[{name:'Story',demand:2,replenish:1}]);assert.equal(forecast(fixture.slice(1),[],now).available,false);assert.equal(spending([...fixture,{status:'Cancelled'}]).total,600)
 ok(await get('/admin/insights',shopper),403);assert.equal(ok(await get('/admin/insights',admin)).forecast.available,false)
 })
 test('wishlist restock and sale notices are emitted once per change',async()=>{
 const {get,put,ok,admin,shopper,p}=context();const path='/admin/products/'+p._id
 let current=ok(await get('/products/'+p._id)).product
 const body={...current,category:current.category._id,stock:0};ok(await put(path,body,admin))
 Object.assign(body,{stock:4,price:current.price-50})
 ok(await put(path,body,admin));ok(await put(path,body,admin))
 const notes=ok(await get('/notifications',shopper));assert.equal(notes.filter(n=>n.category==='Back in stock').length,1);assert.equal(notes.filter(n=>n.category==='Wishlist discount'&&n.message.includes(String(body.price))).length,1)
 })
 test('offer expiry controls visibility and checkout eligibility',async()=>{
 const {get,post,put,ok,admin,shopper,p}=context();const c=ok(await post('/admin/coupons',{code:'FLASH20',percent:20,minimum:1,active:true,expiresAt:new Date(Date.now()+3600000)},admin))
 assert.ok(ok(await get('/offers')).some(x=>x.code===c.code))
 ok(await put('/admin/coupons/'+c._id,{...c,expiresAt:new Date(0)},admin));assert.ok(!ok(await get('/offers')).some(x=>x.code===c.code));ok(await put('/cart',{items:[{product:p._id,quantity:1}]},shopper));ok(await post('/quote',{code:c.code},shopper),400)
 assert.ok(ok(await get('/trending')).some(x=>x._id===p._id))
 })
}


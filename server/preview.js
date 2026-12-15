import express from 'express'
import QRCode from 'qrcode'
import { rateLimit } from 'express-rate-limit'
import { readFileSync } from 'node:fs'
import { search, gifts, occasions, recipients } from './discovery.js'
import { bundles, ecoScore } from './logic.js'

// Public catalogue only. Preview IDs are deterministic across cold starts.
export function cataloguePreview() {
  const app = express()
  app.set('trust proxy', 1)
  const api = express.Router()
  app.use('/api', rateLimit({windowMs:60000, limit:300}), express.json({limit:'8kb'}), api)
  const data = JSON.parse(readFileSync(new URL('./data/catalog.json', import.meta.url)))
  const categories = [...new Set(data.map(p=>p.category))].map((name,index)=>({
    _id:String(index+1).padStart(24,'0'), name, preview:true, image:data.find(p=>p.category===name).images[0]
  }))
  const products = data.map((p,index)=>({
    ...p, _id:String(100+index).padStart(24,'0'),
    category:categories.find(c=>c.name===p.category),
    reviewCount:p.sampleReviews.length,
    rating:p.sampleReviews.reduce((sum,r)=>sum+r.rating,0)/Math.max(1,p.sampleReviews.length),
    sampleReviews:p.sampleReviews.map((r,i)=>({...r,_id:String(i)}))
  }))
  const available = products.filter(p=>p.stock>0)
  const unavailable = (req,res)=>res.status(503).json({error:'Catalogue preview. Customer accounts and transactions require a connected store database.'})
  api.get('/categories',(req,res)=>res.json(categories))
  api.get('/products',(req,res)=>{
    const q=req.query
    const rows=search(products,String(q.search||'').slice(0,120)).rows.filter(p=>
      (!q.category||q.category===p.category._id)&&(!q.available||p.stock)&&
      (!q.eco||ecoScore(p)>=60)&&p.price>=Number(q.min||0)&&p.price<=Number(q.max||Infinity)&&p.rating>=Number(q.rating||0))
    if(q.sort==='price-low') rows.sort((a,b)=>a.price-b.price)
    if(q.sort==='price-high') rows.sort((a,b)=>b.price-a.price)
    if(q.sort==='rating') rows.sort((a,b)=>b.rating-a.rating)
    if(q.sort==='popular') rows.sort((a,b)=>b.reviewCount-a.reviewCount)
    res.json(rows)
  })
  api.get('/products/:id', (req,res)=>{
    const product=products.find(p=>p._id===req.params.id)
    if(!product) return res.status(404).json({error:'Product unavailable.'})
    res.json({product,history:[],reviews:[]})
  })
  api.get('/products/:id/qr',async(req,res)=>{
    if(!products.some(p=>p._id===req.params.id)) return res.sendStatus(404)
    const site=process.env.WEBSITE_URL||'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL
    res.type('png').send(await QRCode.toBuffer(site+'/product/'+req.params.id,{width:300}))
  })
  api.get('/discovery',(req,res)=>{
    const term=String(req.query.q||'').slice(0,120)
    const result=search(products,term)
    res.json({terms:result.terms,products:term?result.rows.slice(0,5):[],popular:[]})
  })
  api.post('/searches',(req,res)=>res.sendStatus(204))
  api.get(['/offers','/trending'],(req,res)=>res.json([]))
  api.get('/recommendations',(req,res)=>{
    const item=products.find(p=>p._id===req.query.anchor)
    const ranked=available.filter(p=>p!==item).sort((a,b)=>b.rating-a.rating)
    res.json({recommended:ranked.slice(0,8),similar:ranked.filter(p=>p.category===item?.category).slice(0,4),together:[]})
  })
  api.get('/compare',(req,res)=>{
    const ids=String(req.query.ids).split(',')
    const rows=products.filter(p=>ids.includes(p._id))
    if(!rows.length||rows.length>3||rows.length!==ids.length||new Set(rows.map(p=>p.category)).size!==1)
      return res.status(400).json({error:'Choose up to three products from one category.'})
    res.json(rows)
  })
  api.get('/budget',(req,res)=>res.json(bundles(available.filter(p=>p.category._id===req.query.category),Number(req.query.budget))))
  api.get('/gifts',(req,res)=>{
    const {occasion,recipient,interest,budget}=req.query
    if(!Object.hasOwn(occasions,occasion)||!Object.hasOwn(recipients,recipient)||typeof interest!=='string'||!(Number(budget)>0))return res.sendStatus(400)
    res.json(gifts(available,{occasion,recipient,interest,budget:Number(budget)}))
  })
  api.post('/chat',(req,res)=>{
    const message=String(req.body?.message||'').slice(0,120)
    const matches=search(available,message).rows.slice(0,4)
    res.json({products:matches,reply:matches.length?'Available in the preview catalogue.':'This preview supports product searches. Try “headphones” or “products under ₹3000”.'})
  })
  api.use(unavailable)
  return app
}

import mongoose from 'mongoose'
import {MongoMemoryReplSet} from 'mongodb-memory-server'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import bcrypt from 'bcryptjs'
import {User,Category,Product,Coupon,PriceHistory,Notification,transaction} from './models.js'
let cleanupReplica=false
let replica
export async function connect({temporary=false}={}){
  cleanupReplica=temporary
  let uri=temporary?'':process.env.MONGODB_URI
  if(!uri){
    mkdirSync('.local/mongo',{recursive:true})
    replica=await MongoMemoryReplSet.create({binary:{downloadDir:process.cwd()+'/node_modules/.cache/mongodb-memory-server'},replSet:{count:1,storageEngine:'wiredTiger'},instanceOpts:temporary?[]:[{dbPath:process.cwd()+'/.local/mongo',port:27941}]})
    uri=replica.getUri('smartcart')
  }
  await mongoose.connect(uri)
  await Promise.all(Object.values(mongoose.models).map(m=>m.init()))
}
export async function close(){await mongoose.disconnect();if(replica)await replica.stop({doCleanup:cleanupReplica})}
export function secret(){
  if(process.env.JWT_SECRET?.length>=32)return process.env.JWT_SECRET
  if(process.env.MONGODB_URI)throw Error('Set JWT_SECRET to at least 32 characters for an external database.')
  mkdirSync('.local',{recursive:true})
  if(!existsSync('.local/signing-key'))writeFileSync('.local/signing-key',randomBytes(48).toString('hex'),{mode:0o600})
  return readFileSync('.local/signing-key','utf8')
}
export async function seed(demo){
  if(await Product.exists({}))return
  const rows=JSON.parse(readFileSync(new URL('./data/catalog.json',import.meta.url)))
  const categoryNames=['Electronics','Fashion','Computer Accessories','Home Appliances','Books','Sports & Fitness']
  await transaction(async session=>{
    const categories=await Category.insertMany(categoryNames.map(name=>({name,image:rows.find(x=>x.category===name).images[0]})),{session})
    const products=await Product.insertMany(rows.map(row=>({...row,category:categories.find(c=>c.name===row.category)._id,reviewCount:row.sampleReviews.length,rating:row.sampleReviews.length?row.sampleReviews.reduce((n,r)=>n+r.rating,0)/row.sampleReviews.length:0})),{session})
    await PriceHistory.insertMany(products.map(p=>({product:p._id,price:p.price})),{session})
    await Coupon.create([{code:'SMART10',percent:10,minimum:999,active:true}],{session})
    if(demo){
      const accounts=[]
      for(const role of ['customer','admin'])accounts.push({name:role==='admin'?'Store Manager':'Aarav Sharma',email:role+'@smartcart.local',passwordHash:await bcrypt.hash(role==='admin'?'LocalAdmin!42':'LocalShopper!42',12),role})
      const users=await User.insertMany(accounts,{session})
      await Notification.insertMany(products.filter(p=>p.stock<=5).map(p=>({user:users[1]._id,message:p.name+' has '+p.stock+' units remaining.',path:'/admin/inventory'})),{session})
    }
  })
}

import 'dotenv/config'
import express from 'express'
import path from 'node:path'
import {connect,close,secret,seed} from './db.js'
import {makeApp} from './api.js'
const key=secret()
await connect()
await seed(!process.env.MONGODB_URI)
if(process.argv.includes('--seed')){console.log('SmartCart catalogue ready.');await close()}else{
 const app=makeApp(key),port=Number(process.env.PORT||5173)
 if(process.argv.includes('--production')){
   app.use(express.static('dist'));app.get('/{*path}',(req,res)=>res.sendFile(path.resolve('dist/index.html')))
 }else{const vite=await import('vite');const server=await vite.createServer({server:{middlewareMode:true,fs:{deny:['.env','.env.*','**/.local/**','**/server/**','**/tests/**','**/.git/**']}},appType:'spa'});app.use(server.middlewares)}
 const listener=app.listen(port,process.env.LISTEN_HOST||'127.0.0.1',()=>console.log('SmartCart ready at http://localhost:'+port))
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>listener.close(async()=>{await close();process.exit(0)}))
}


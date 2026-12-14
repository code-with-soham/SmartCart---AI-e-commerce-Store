import React,{createContext,useContext,useEffect,useState,useCallback} from 'react'
import axios from 'axios'
import {useNavigate} from 'react-router-dom'
export const api=axios.create({baseURL:'/api'})
api.interceptors.request.use(c=>{const token=sessionStorage.getItem('smart-token');if(token)c.headers.Authorization='Bearer '+token;return c})
api.interceptors.response.use(r=>r,e=>{if(e.response?.status===401&&sessionStorage.getItem('smart-token')){sessionStorage.removeItem('smart-token');window.dispatchEvent(new Event('smart-expired'))}return Promise.reject(Error(e.response?.data?.error||'Unable to reach SmartCart. Please retry.'))})
export const money=n=>'₹'+Number(n||0).toLocaleString('en-IN')
export const discount=p=>Math.round(100*(1-p.price/p.mrp))
export const stages=['Order Placed','Order Confirmed','Packed','Shipped','Out for Delivery','Delivered']
export const ecoLabels=['Recyclable packaging','Energy efficient','Reusable materials','Durable construction','Plastic-free packaging']
export const local=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
export const useLoad=(url,tick=0)=>{
 const [state,set]=useState({data:null,error:'',loading:true})
 useEffect(()=>{let live=true;if(!url){set({url,tick,data:null,error:'',loading:false});return}
 set({data:null,error:'',loading:true});api.get(url).then(r=>live&&set({url,tick,data:r.data,error:'',loading:false})).catch(e=>live&&set({url,tick,data:null,error:e.message,loading:false}));return()=>{live=false}},[url,tick])
 return state.url===url&&state.tick===tick?state:{data:null,error:"",loading:true}
}
const Context=createContext(null)
export const useShop=()=>useContext(Context)
export function Provider({children}){
 const nav=useNavigate(),[user,setUser]=useState(null),[ready,setReady]=useState(false),[lists,setLists]=useState({items:[],wishlist:[]}),[toast,setToast]=useState(''),[tick,setTick]=useState(0),[compare,setCompare]=useState(()=>local('smart-compare',[])),[dark,setDark]=useState(()=>local('smart-dark',false))
 const categories=useLoad('/categories',tick),catalog=useLoad('/products',tick)
 const refresh=()=>setTick(t=>t+1)
 function clear(){sessionStorage.removeItem('smart-token');setUser(null);setLists({items:[],wishlist:[]})}
 useEffect(()=>{let live=true;async function init(){try{if(sessionStorage.getItem('smart-token')){const [u,l]=await Promise.all([api.get('/me'),api.get('/lists')]);if(live){setUser(u.data);setLists(l.data)}}}catch(e){clear();setToast(e.message)}finally{if(live)setReady(true)}}init();window.addEventListener('smart-expired',clear);return()=>{live=false;window.removeEventListener('smart-expired',clear)}},[])
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('smart-dark',JSON.stringify(dark))},[dark])
 useEffect(()=>{if(toast){const id=setTimeout(()=>setToast(''),3800);return()=>clearTimeout(id)}},[toast])
 const run=async(fn,msg)=>{try{const v=await fn();if(msg)setToast(msg);return v}catch(e){setToast(e.message);return null}}
 const gate=()=>{if(user)return true;nav('/login',{state:{from:location.pathname+location.search}});return false}
 async function login(result){sessionStorage.setItem('smart-token',result.token);setUser(result.user);setLists((await api.get('/lists')).data)}
 async function cart(items,mode='add'){if(!gate())return;return run(async()=>{setLists((await api.put('/cart',{items,mode})).data);return true},mode==='add'?'Added to your cart':'Cart updated')}
 async function save(p){if(!gate())return;const saved=!lists.wishlist.some(x=>x._id===p._id);await run(async()=>setLists((await api.put('/wishlist/'+p._id,{saved})).data),saved?'Saved to wishlist':'Removed from wishlist')}
 function toggleCompare(p){const exists=compare.some(x=>x._id===p._id);if(!exists&&(compare.length>=3||compare.length&&compare[0].category._id!==p.category._id)){setToast('Compare up to three products in the same category.');return}const next=exists?compare.filter(x=>x._id!==p._id):[...compare,p];setCompare(next);localStorage.setItem('smart-compare',JSON.stringify(next));setToast(exists?'Removed from comparison':'Added to comparison')}
 return <Context.Provider value={{user,setUser,ready,login,logout:()=>{clear();nav('/')},lists,setLists,cart,save,compare,toggleCompare,categories:categories.data||[],products:catalog.data||[],catalog,refresh,toast,setToast,run,gate,dark,setDark}}>{children}{toast&&<div role="status" className="toast">{toast}<button aria-label="Dismiss notification" onClick={()=>setToast('')}>×</button></div>}</Context.Provider>
}


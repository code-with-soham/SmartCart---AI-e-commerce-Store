import React,{useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,useLocation,Link} from 'react-router-dom'
import {Provider,useShop,api} from './store'
import {Header,Footer,Chat,Guard,Empty,Heading} from './components'
import {Home,Shop,Details,Budget,Compare} from './Storefront'
import {Auth,Profile,Cart,Checkout,Tracking,Orders,Wishlist,Notifications} from './Account'
import {Admin} from './Admin'
import {GiftFinder,Spending} from './Advanced'
import './styles.css'
function About(){const s=useShop();return <><Heading title="About SmartCart"/><div className="twocol"><div className="panel stack"><h3>Intelligent shopping, explained</h3><p>SmartCart is a final-year engineering project that brings product comparison, budget planning and explainable recommendations into one Indian shopping catalogue.</p><p>Prices are shown in rupees. Checkout supports simulated payments and cash on delivery for demonstration.</p><h3>Returns and cancellations</h3><p>Cancel before shipment in My orders. For a return request within seven days of delivery, send the store team your order reference.</p></div><form className="panel stack" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await s.run(()=>api.post('/contact',Object.fromEntries(new FormData(form))),'Message sent to store administration'))form.reset()}}><h3>Contact the store</h3><label>Reply email<input name="email" required type="email" defaultValue={s.user?.email}/></label><label>Message<textarea name="message" required minLength={3} maxLength={600}/></label><button className="btn primary">Send message</button></form></div></>}
function App(){const l=useLocation();useEffect(()=>{window.scrollTo(0,0)},[l.pathname]);const guarded=child=><Guard>{child}</Guard>
return <><Header/><main className="wrap"><Routes><Route path="/" element={<Home/>}/><Route path="/shop" element={<Shop/>}/><Route path="/product/:id" element={<Details/>}/><Route path="/compare" element={<Compare/>}/><Route path="/budget" element={<Budget/>}/><Route path="/gifts" element={<GiftFinder/>}/><Route path="/spending" element={guarded(<Spending/>)}/><Route path="/about" element={<About/>}/><Route path="/login" element={<Auth key="login"/>}/><Route path="/register" element={<Auth register key="register"/>}/>{[['profile',<Profile/>],['cart',<Cart/>],['checkout',<Checkout/>],['orders',<Orders/>],['orders/:id',<Tracking/>],['confirmation/:id',<Tracking confirmation/>],['wishlist',<Wishlist/>],['notifications',<Notifications/>]].map(([p,el])=><Route key={p} path={'/'+p} element={guarded(el)}/>)}<Route path="/admin/:tab?" element={<Guard admin><Admin/></Guard>}/><Route path="*" element={<Empty title="404 · Page not found" link="/" label="Back to SmartCart"/>}/></Routes></main><Footer/><Chat/></>}
createRoot(document.getElementById('root')).render(<BrowserRouter><Provider><App/></Provider></BrowserRouter>)


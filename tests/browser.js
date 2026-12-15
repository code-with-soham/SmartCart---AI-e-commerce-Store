import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import path from 'node:path'
import express from 'express'
import assert from 'node:assert/strict'
import {connect,seed,close} from '../server/db.js'
import {makeApp} from '../server/api.js'
const executablePath=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p))
let browser,server
try{
 await connect({temporary:true});await seed(true)
 const app=makeApp(randomBytes(40).toString('hex'));app.use(express.static('dist'));app.get('/{*path}',(req,res)=>res.sendFile(path.resolve('dist/index.html')))
 server=app.listen(0,'127.0.0.1');await new Promise(done=>server.once('listening',done))
 const base='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch({executablePath,headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(8000)
 const errors=[];page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('pageerror',e=>errors.push(e.message));mkdirSync('.local/screenshots',{recursive:true})
 const go=async p=>{await page.goto(base+p);await page.waitForLoadState('networkidle')}
 await go('/');await page.getByRole('heading',{name:'Featured picks'}).waitFor()
 const products=await (await page.request.get(base+'/api/products')).json()
 for(const [width,height] of [[1440,1000],[768,1024],[390,844],[360,780]]){
   await page.setViewportSize({width,height});await page.locator('.heroart img').waitFor()
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
   assert.ok(await page.locator('.heroart img').evaluate(i=>i.naturalWidth>0))
   await page.screenshot({path:'.local/screenshots/home-'+width+'.png'})
 }
 console.log('PASS homepage at four viewport sizes and hero image loads')
 await go('/shop')
 await page.locator('.productphoto img').first().waitFor()
 assert.equal(await page.locator('.card').count(),products.length)
 await page.locator('.productphoto img').evaluateAll(images=>Promise.all(images.map(image=>{
   image.loading='eager'
   return image.decode()
 })))
 for (const width of [1440,1024,768,390,360]) {
   await page.setViewportSize({width,height:800})
   const overlaps=await page.locator('.card').evaluateAll(cards=>cards.flatMap(card=>{
     const image=card.querySelector('img')
     const rect=image.getBoundingClientRect()
     const frame=card.querySelector('.productphoto').getBoundingClientRect()
     const text=card.querySelector('.cardbody').getBoundingClientRect()
     const fits=rect.height>0 && rect.width>0 && rect.top>=frame.top-1 &&
       rect.left>=frame.left-1 && rect.right<=frame.right+1 &&
       rect.bottom<=Math.min(frame.bottom,text.top)+1
     return fits ? [] : [image.alt]
   }))
   assert.deepEqual(overlaps,[],'Product image overflow at '+width)
 }
 console.log('PASS all catalogue image bounds at five widths')
 await go('/')
 await page.getByRole('button',{name:'Next promotion'}).click();await page.getByRole('heading',{name:'Find your stride.'}).waitFor()
 await page.getByRole('button',{name:'Toggle colour theme'}).click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
 await page.getByRole('button',{name:'Toggle colour theme'}).click()
 await page.getByLabel('Search products',{exact:true}).fill('AirPods Max');await page.getByLabel('Submit search').click();await page.waitForURL('**/shop?search=*');await page.locator('.shoplayout .card h3').first().waitFor()
 assert.equal(await page.locator('.card').count(),1);await page.locator('.card h3').click();await page.getByRole('heading',{name:'Recorded price history'}).waitFor()
 await page.getByRole('button',{name:'Add to cart',exact:true}).click()
 await page.getByLabel('Email address').fill('customer@smartcart.local');await page.getByLabel('Password',{exact:true}).fill('LocalShopper!42');await page.getByRole('button',{name:'Sign in',exact:true}).click()
 await page.getByRole('button',{name:'Add to cart',exact:true}).click();await page.getByLabel('Cart, 1 items').click()
 await page.getByLabel('Coupon code').fill('SMART10');await page.getByRole('button',{name:'Apply',exact:true}).click();await page.getByRole('status').filter({hasText:'Coupon applied'}).waitFor()
 await page.getByRole('link',{name:'Proceed to checkout'}).click();await page.getByLabel('Street address').fill('12 College Road');await page.getByLabel('City',{exact:true}).fill('Kolkata');await page.getByLabel('PIN code').fill('700001');await page.getByRole('button',{name:'Place order',exact:true}).click();await page.getByRole('heading',{name:'Order placed successfully'}).waitFor()
 console.log('PASS mobile search, details, authentication, cart, coupon and checkout')
 await go('/budget');await page.getByRole('combobox',{name:'Category',exact:true}).selectOption(products[0].category._id);await page.getByRole('button',{name:'Find combinations'}).click();await page.getByRole('heading',{name:'Closest budget match'}).waitFor()
 await go('/gifts');await page.getByRole('button',{name:'Find gifts'}).click();await page.locator('.giftreason').first().waitFor()
 await go('/spending');await page.getByLabel('Monthly budget').fill('2500');await page.getByRole('button',{name:'Save budget'}).click();await page.getByText('₹2,500 remaining').waitFor()
 await page.getByLabel('Search products',{exact:true}).fill('hedphone');await page.locator('.suggest a').first().waitFor();await page.getByLabel('Search products',{exact:true}).press('Escape')
 await go('/compare');await page.getByRole('combobox',{name:'Add a product',exact:true}).selectOption(products[0]._id);await page.getByRole('combobox',{name:'Add a product',exact:true}).selectOption(products[1]._id);await page.getByRole('columnheader',{name:products[1].name}).waitFor();assert.ok(await page.locator('.winner').count()>=2)
 for(const p of ['/shop','/orders','/profile','/wishlist','/notifications','/about','/missing']){await go(p);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile overflow on '+p)}
 await go('/profile');await page.getByRole('button',{name:'Sign out'}).click();await go('/admin');await page.getByLabel('Email address').fill('admin@smartcart.local');await page.getByLabel('Password',{exact:true}).fill('LocalAdmin!42');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('heading',{name:'Monthly sales'}).waitFor()
 await page.setViewportSize({width:1280,height:850})
 for(const tab of ['products','orders','inventory','customers','categories','coupons','reviews','insights','overview']){await page.locator('.admintabs').getByRole('link',{name:tab,exact:true}).click();await page.waitForLoadState('networkidle');await page.getByRole('heading',{name:'Store administration'}).waitFor()}
 await go('/admin/products');await page.getByRole('button',{name:'Edit',exact:true}).first().click();await page.getByLabel('Product name').waitFor()
 assert.deepEqual(errors,[]);console.log('PASS budget, comparison, account pages, admin tabs and product form; no browser exceptions')
}finally{await browser?.close();if(server)await new Promise(done=>server.close(done));await close()}


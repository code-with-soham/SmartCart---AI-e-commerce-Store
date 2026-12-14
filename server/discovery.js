const synonyms={headphone:['headphone','airpods','earphone'],mobile:['smartphone'],smartphone:['smartphone'],technology:['electronics','accessories'],fitness:['sports'],laptop:['laptop','notebook computer']}
const tokens=s=>s.toLowerCase().match(/[a-z0-9]+/g)||[]
function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(row[j+1]+1,next[j]+1,row[j]+Number(a[i]!==b[j])));row=next}
 return row[b.length]
}
export function search(rows,input){
 if(!input.trim())return {terms:[],rows}
 const cap=input.match(/(?:under|below|within|less than)\s*(?:₹|rs\.?)?\s*([\d,]+)/i)
 const words=tokens(input.replace(cap?.[0]||'','')).filter(w=>!['show','find','me','some','two','compare','products','please','the','a','for','and'].includes(w))
 const vocabulary=[...new Set([...Object.keys(synonyms),...rows.flatMap(p=>tokens([p.name,p.brand,p.category.name,...p.tags].join(' ')))])]
 const corrected=words.map(w=>{
   if(w.length<4||vocabulary.includes(w))return w
   const singular=w.endsWith('s')?w.slice(0,-1):w
   if(vocabulary.includes(singular))return singular
   let best=w,limit=w.length>6?3:2
   for(const v of vocabulary){if(Math.abs(v.length-w.length)>=limit)continue;const d=distance(w,v);if(d<limit){best=v;limit=d}}
   return best
 })
 return {terms:corrected,rows:rows.filter(p=>{
   if(cap&&p.price>Number(cap[1].replaceAll(',','')))return false
   const label=[p.name,p.brand,p.category.name,...p.tags].join(' ').toLowerCase()
   return corrected.every(w=>(synonyms[w]||[w]).some(t=>label.includes(t))||!synonyms[w]&&p.description.toLowerCase().includes(w))
 })}
}
export const occasions={Birthday:['Electronics','Sports & Fitness','Fashion'],Anniversary:['Fashion','Books'],Festival:['Home Appliances','Fashion'],Wedding:['Home Appliances'],Graduation:['Computer Accessories','Books']}
export const recipients={Friend:['Electronics','Sports & Fitness'],Parents:['Home Appliances','Books'],Partner:['Fashion','Electronics'],Sibling:['Sports & Fitness','Fashion'],Colleague:['Computer Accessories','Books']}
export function gifts(rows,{occasion,recipient,budget,interest}){
 return rows.filter(p=>p.stock&&p.price<=budget).map(p=>{
 const c=p.category.name,match=(synonyms[interest.toLowerCase()]||[interest.toLowerCase()]).some(w=>[p.name,c,...p.tags].join(' ').toLowerCase().includes(w)),occ=occasions[occasion].includes(c),rec=recipients[recipient].includes(c)
 const score=Math.round(45*match+20*occ+15*rec+10*p.rating/5+10*p.price/budget)
 return {product:p,score,reason:[match&&'Matches '+interest,occ&&'Category suited to '+occasion,rec&&'Category suggested for '+recipient,'Within your budget'].filter(Boolean).join(' · ')}
 }).sort((a,b)=>b.score-a.score).slice(0,8)
}
const good=new Set('good great excellent amazing comfortable love durable quality perfect nice happy'.split(' ')),bad=new Set('bad poor broken disappointed hate terrible damaged defective uncomfortable awful'.split(' '))
export function sentiment(text){
 let score=0,negate=0;const keywords=[]
 for(const w of tokens(text)){if(['not','never','no'].includes(w)){negate=3;continue}const sign=Number(good.has(w))-Number(bad.has(w));if(sign){score+=negate?-sign:sign;keywords.push(w);negate=0}else negate=Math.max(0,negate-1)}
 return {label:score>0?'Positive':score<0?'Negative':'Neutral',keywords}
}


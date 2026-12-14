import {z} from 'zod'
export const id=z.string().regex(/^[0-9a-f]{24}$/i,'Invalid record ID')
export const str=(max=160)=>z.string().trim().min(1).max(max)
export const amount=z.number().int().min(1).max(100000000)
export const address=z.object({label:str(40),recipient:str(80),line:str(240),city:str(80),pin:z.string().regex(/^[1-9]\d{5}$/,'Enter a six-digit Indian PIN code')})
const image=z.string().max(1000).regex(/^(\/products\/[\w.-]+|https:\/\/[^\s]+)$/)
export const product=z.object({name:str(),brand:str(90),category:id,price:amount,mrp:amount,stock:z.number().int().min(0).max(100000),description:str(2500),warranty:str(),tags:z.array(str(60)).max(12),images:z.array(image).min(1).max(8),specs:z.record(z.string().regex(/^[\w -]{1,50}$/),str()).refine(x=>Object.keys(x).length<=30),eco:z.array(z.boolean()).length(5)}).refine(p=>p.mrp>=p.price,'List price must cover the selling price')
export const coupon=z.object({code:z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,20}$/),percent:z.number().int().min(1).max(100),minimum:z.number().int().min(0).max(10000000),active:z.boolean(),expiresAt:z.coerce.date().nullable().optional()})


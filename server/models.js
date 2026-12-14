import mongoose from 'mongoose'
const { Schema } = mongoose
const ref = model => ({type:Schema.Types.ObjectId,ref:model,required:true})
const model = (name,fields,indexes=[]) => {
  const schema=new Schema(fields,{timestamps:true,versionKey:false})
  for(const [keys,options] of indexes) schema.index(keys,options)
  return mongoose.model(name,schema)
}
export const statuses=['Order Placed','Order Confirmed','Packed','Shipped','Out for Delivery','Delivered']
export const addressFields={label:String,recipient:String,line:String,city:String,pin:String}
export const User=model('User',{name:{type:String,required:true},email:{type:String,unique:true,lowercase:true,required:true},passwordHash:{type:String,required:true,select:false},role:{type:String,enum:['customer','admin'],default:'customer'},active:{type:Boolean,default:true},addresses:[addressFields],preferences:[String],monthlyBudget:{type:Number,min:0,default:0}})
export const Category=model('Category',{name:{type:String,required:true,unique:true},image:String})
export const Product=model('Product',{name:{type:String,required:true},brand:String,category:ref('Category'),description:String,images:[String],tags:[String],specs:{type:Map,of:String},warranty:String,eco:[Boolean],price:{type:Number,min:1,required:true},mrp:{type:Number,min:1,required:true},stock:{type:Number,min:0,required:true},archived:{type:Boolean,default:false},sampleReviews:[{rating:Number,comment:String}],rating:{type:Number,default:0},reviewCount:{type:Number,default:0}},[[{category:1,price:1},{}]])
export const Cart=model('Cart',{user:ref('User'),items:[{product:ref('Product'),quantity:{type:Number,min:1,max:99}}]},[[{user:1},{unique:true}]])
export const Wishlist=model('Wishlist',{user:ref('User'),products:[ref('Product')]},[[{user:1},{unique:true}]])
export const Order=model('Order',{user:ref('User'),requestId:String,items:[{product:ref('Product'),name:String,image:String,category:String,price:Number,quantity:Number}],address:addressFields,payment:String,subtotal:Number,discount:Number,total:Number,coupon:String,status:{type:String,enum:[...statuses,'Cancelled']},timeline:[{status:String,at:Date}]},[[{user:1,requestId:1},{unique:true}],[{user:1,status:1},{}],[{status:1,createdAt:-1},{}]])
export const Review=model('Review',{user:ref('User'),product:ref('Product'),rating:{type:Number,min:1,max:5},comment:String},[[{user:1,product:1},{unique:true}]])
export const Coupon=model('Coupon',{code:{type:String,unique:true},percent:{type:Number,min:1,max:100},minimum:{type:Number,min:0},expiresAt:Date,active:Boolean})
export const PriceHistory=model('PriceHistory',{product:ref('Product'),price:Number},[[{product:1,createdAt:1},{}]])
export const PriceAlert=model('PriceAlert',{user:ref('User'),product:ref('Product'),target:Number,triggered:{type:Boolean,default:false}},[[{user:1,product:1},{unique:true}]])
export const Notification=model('Notification',{user:ref('User'),category:String,eventKey:String,message:String,path:String,read:{type:Boolean,default:false}},[[{user:1,createdAt:-1},{}],[{user:1,eventKey:1},{unique:true,partialFilterExpression:{eventKey:{$type:'string'}}}]])
export const BrowsingHistory=model('BrowsingHistory',{user:ref('User'),product:ref('Product')},[[{user:1,product:1},{unique:true}]])
export const SearchTerm=model('SearchTerm',{term:{type:String,unique:true},count:Number})
export const transaction=fn=>mongoose.connection.transaction(fn)


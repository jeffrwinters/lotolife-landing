import type Stripe from 'stripe';
import type {Providers,Item,Recipient,Order,PrintfulOrder,PrintFile} from './types.ts';
import {HttpError} from './types.ts';
import {boundedText} from './request.ts';
type SyncVariant={id:number;variant_id:number;synced:boolean;is_ignored:boolean;availability_status:string;files?:(PrintFile&{status:string})[]};
export function createProviders({token,storeId,siteOrigin,stripe,fetcher=fetch}:{token:string;storeId:string;siteOrigin:string;stripe:Stripe;fetcher?:typeof fetch}):Providers {
 async function pf<T>(path:string,body?:unknown,allowMissing=false):Promise<T|null>{
  const response=await fetcher('https://api.printful.com'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'X-PF-Store-Id':storeId,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  if(allowMissing&&response.status===404){await response.body?.cancel();return null;}
  if(!response.ok){await response.body?.cancel();throw new HttpError(502,'Printful is temporarily unavailable');}
  const data=JSON.parse(await boundedText(response,1024*1024)) as {code:number;result:T};
  if(data.code!==200||!data.result)throw new HttpError(502,'Printful returned an invalid response');return data.result;
 }
 async function variant(id:number){return (await pf<SyncVariant>('/store/variants/'+id))!;}
 async function verified(i:Item){
  const v=await variant(i.syncVariantId);const files=v.files?.filter(f=>f.type!=='preview')||[];
  const fingerprint=(f:PrintFile)=>JSON.stringify([f.type,f.id,f.hash]);
  const expected=i.printFiles?.map(fingerprint).sort();const observed=files.map(fingerprint).sort();
  if(v.id!==i.syncVariantId||v.variant_id!==i.catalogVariantId||v.synced!==true||v.is_ignored||v.availability_status!=='active'||files.length===0||files.some(f=>f.status!=='ok')||JSON.stringify(expected)!==JSON.stringify(observed))throw new HttpError(409,'A selected garment or print file changed. Please contact the store.');
  return v;
 }
 return {
  async validateVariants(items:Item[]){await Promise.all(items.map(verified));},
  async shipping(items:Item[],recipient:Recipient){
   const shippingItems=await Promise.all(items.map(async i=>{const v=await verified(i);return {variant_id:v.variant_id,quantity:i.quantity,value:(i.priceCents/100).toFixed(2)};}));
   const rates=(await pf<{id:string;name:string;rate:string;currency:string}[]>('/shipping/rates',{recipient,items:shippingItems,currency:'USD'}))!;
   const options=rates.filter(r=>r.currency==='USD'&&/^\d+(\.\d{1,2})?$/.test(r.rate)).sort((a,b)=>Number(a.rate)-Number(b.rate));
   const r=options[0];if(!r)throw new HttpError(409,'Delivery is not available to this address');return {id:r.id,name:r.name,rateCents:Math.round(Number(r.rate)*100)};
  },
  async createCheckout(o:Order){
   const r=o.recipient;const customer=await stripe.customers.create({name:r.name,shipping:{name:r.name,address:{line1:r.address1,line2:r.address2,city:r.city,state:r.state_code,country:r.country_code,postal_code:r.zip}},metadata:{order_id:o.id}},{idempotencyKey:'customer/'+o.id});
   return stripe.checkout.sessions.create({mode:'payment',customer:customer.id,allowed_payment_method_types:['card'],billing_address_collection:'required',automatic_tax:{enabled:true},client_reference_id:o.id,metadata:{order_id:o.id},line_items:o.items.map(i=>({quantity:i.quantity,price_data:{currency:'usd',unit_amount:i.priceCents,tax_behavior:'exclusive',product_data:{name:i.name,...(i.taxCode?{tax_code:i.taxCode}:{})}}})),shipping_options:[{shipping_rate_data:{type:'fixed_amount',fixed_amount:{amount:o.shippingCents,currency:'usd'},display_name:o.shippingName,tax_behavior:'exclusive'}}],success_url:siteOrigin+'/?order='+encodeURIComponent(o.id)+'#order-status',cancel_url:siteOrigin+'/?checkout=canceled#collection',expires_at:Math.floor(o.createdAt/1000)+3600,custom_text:{submit:{message:'Your delivery address was confirmed on LOTO Life. Return to your bag to change it. Orders are printed on demand.'}}},{idempotencyKey:'checkout/'+o.id});
  },
  async session(id:string){const s=await stripe.checkout.sessions.retrieve(id,{expand:['payment_intent.latest_charge']});const intent=s.payment_intent;const charge=typeof intent==='object'&&intent?intent.latest_charge:null;return {...s,refunded:typeof charge==='object'&&charge!==null&&charge.amount_refunded>0};},
  async findOrder(id:string){return pf<PrintfulOrder>('/orders/@'+encodeURIComponent(id),undefined,true);},
  async createDraft(o:Order){return (await pf<PrintfulOrder>('/orders?confirm=0',{external_id:o.id,recipient:o.recipient,shipping:o.shippingId,items:o.items.map(i=>({sync_variant_id:i.syncVariantId,quantity:i.quantity,retail_price:(i.priceCents/100).toFixed(2)})),retail_costs:{currency:'USD',shipping:(o.shippingCents/100).toFixed(2)}}))!;},
  async printfulOrder(id:number){return (await pf<PrintfulOrder>('/orders/'+id))!;}
 };
}

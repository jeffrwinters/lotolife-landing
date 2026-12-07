import {boundedText} from './request.ts';
import {HttpError} from './types.ts';
import type {Order,Session} from './types.ts';
type Money={currency_code?:string;value?:string};
type Address={address_line_1?:string;address_line_2?:string;admin_area_2?:string;admin_area_1?:string;postal_code?:string;country_code?:string};
type Capture={id?:string;status?:string;final_capture?:boolean;amount?:Money};
type Unit={custom_id?:string;invoice_id?:string;payee?:{merchant_id?:string};shipping?:{name?:{full_name?:string};address?:Address};amount?:Money&{breakdown?:{item_total?:Money;shipping?:Money;tax_total?:Money;discount?:Money;shipping_discount?:Money;handling?:Money;insurance?:Money}};payments?:{captures?:Capture[]}};
type PayPalOrder={id:string;status?:string;intent?:string;purchase_units?:Unit[];links?:{rel:string;href:string}[]};
function check(ok:unknown,message='Payment details do not match the approved order',status=409):asserts ok{if(!ok)throw new HttpError(status,message);}
function cents(m?:Money){check(m?.currency_code==='USD'&&typeof m.value==='string'&&/^\d+\.\d{2}$/.test(m.value));const value=Math.round(Number(m.value)*100);check(Number.isSafeInteger(value)&&value>=0);return value;}
const dollars=(n:number)=>(n/100).toFixed(2);
const normalized=(s?:string)=>(s||'').trim().replace(/\s+/g,' ').toUpperCase();
const validId=(s:string)=>/^[A-Z0-9]{6,40}$/.test(s);

export function createPayPalPayments({clientId,clientSecret,merchantId,webhookId='',live,siteOrigin,fetcher=fetch}:{clientId:string;clientSecret:string;merchantId:string;webhookId?:string;live:boolean;siteOrigin:string;fetcher?:typeof fetch}) {
 // No live tax implementation exists yet. Never silently treat real sales as tax-free.
 check(!live,'Live PayPal checkout requires completed tax setup',503);
 const api='https://api-m.sandbox.paypal.com';let accessToken='',tokenUntil=0;
 async function read<T>(r:Response):Promise<T>{if(!r.ok){await r.body?.cancel();throw new HttpError(502,'PayPal is temporarily unavailable');}try{return JSON.parse(await boundedText(r,1024*1024)) as T;}catch{throw new HttpError(502,'PayPal returned an invalid response');}}
 async function access(){check(clientId&&clientSecret&&merchantId,'PayPal is not configured',503);if(accessToken&&Date.now()<tokenUntil)return accessToken;
  const data=await read<{access_token:string;expires_in?:number}>(await fetcher(api+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+btoa(clientId+':'+clientSecret),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(10000),redirect:'error'}));
  check(typeof data.access_token==='string'&&data.access_token.length>0,'PayPal authorization unavailable',502);accessToken=data.access_token;tokenUntil=Date.now()+Math.max(0,Math.min(data.expires_in||0,300)-30)*1000;return accessToken;
 }
 async function request<T>(path:string,body?:unknown,requestId?:string,rawBody?:string):Promise<T>{return read<T>(await fetcher(api+path,{method:body||rawBody?'POST':'GET',headers:{Authorization:'Bearer '+await access(),'Content-Type':'application/json',Prefer:'return=representation',...(requestId?{'PayPal-Request-Id':requestId}:{})},body:rawBody|| (body?JSON.stringify(body):undefined),signal:AbortSignal.timeout(10000),redirect:'error'}));}
 function verify(r:PayPalOrder,o:Order){
  check(r.id===o.sessionId&&r.intent==='CAPTURE'&&r.purchase_units?.length===1);const u=r.purchase_units[0],b=u.amount?.breakdown,a=u.shipping?.address;
  check(u.custom_id===o.id&&u.invoice_id===o.id&&u.payee?.merchant_id===merchantId);
  check(cents(u.amount)===o.subtotalCents+o.shippingCents&&cents(b?.item_total)===o.subtotalCents&&cents(b?.shipping)===o.shippingCents&&(!b?.tax_total||cents(b.tax_total)===0));
  for(const extra of [b?.discount,b?.shipping_discount,b?.handling,b?.insurance])check(!extra||cents(extra)===0);
  const expected={address_line_1:o.recipient.address1,address_line_2:o.recipient.address2,admin_area_2:o.recipient.city,admin_area_1:o.recipient.state_code,postal_code:o.recipient.zip,country_code:o.recipient.country_code};
  check(a&&Object.entries(expected).every(([k,v])=>normalized(a[k as keyof Address])===normalized(v))&&normalized(u.shipping?.name?.full_name)===normalized(o.recipient.name));
  return u;
 }
 function session(r:PayPalOrder,o:Order):Session{
  const u=verify(r,o),captures=u.payments?.captures||[];check(captures.length<=1);const capture=captures[0];
  if(capture)check(capture.id&&capture.final_capture===true&&cents(capture.amount)===o.subtotalCents+o.shippingCents);
  const refunded=Boolean(capture&&['REFUNDED','PARTIALLY_REFUNDED'].includes(capture.status||''));
  return {id:r.id,metadata:{order_id:o.id},payment_status:r.status==='COMPLETED'&&capture?.status==='COMPLETED'?'paid':'unpaid',status:r.status==='VOIDED'?'expired':'open',amount_subtotal:o.subtotalCents,amount_total:o.subtotalCents+o.shippingCents,total_details:{amount_shipping:o.shippingCents,amount_tax:0,amount_discount:0},currency:'usd',livemode:false,refunded};
 }
 return {
  async createCheckout(o:Order):Promise<Session>{
   const r=o.recipient,m=(n:number)=>({currency_code:'USD',value:dollars(n)});
   const result=await request<PayPalOrder>('/v2/checkout/orders',{intent:'CAPTURE',purchase_units:[{reference_id:o.id,custom_id:o.id,invoice_id:o.id,description:'LOTO Life merchandise · Midwestboatparty LLC',payee:{merchant_id:merchantId},items:o.items.map(i=>({name:i.name.slice(0,127),quantity:String(i.quantity),unit_amount:m(i.priceCents),category:'PHYSICAL_GOODS'})),amount:{...m(o.subtotalCents+o.shippingCents),breakdown:{item_total:m(o.subtotalCents),shipping:m(o.shippingCents),tax_total:m(0)}},shipping:{name:{full_name:r.name},address:{address_line_1:r.address1,...(r.address2?{address_line_2:r.address2}:{}),admin_area_2:r.city,admin_area_1:r.state_code,postal_code:r.zip,country_code:r.country_code}}}],payment_source:{paypal:{experience_context:{brand_name:'LOTO Life / Midwest Boat Party',shipping_preference:'SET_PROVIDED_ADDRESS',user_action:'PAY_NOW',return_url:siteOrigin+'/?order='+encodeURIComponent(o.id)+'&paypal=complete#order-status',cancel_url:siteOrigin+'/?checkout=canceled#collection'}}}},'ppc-'+o.id);
   check(validId(result.id),'Checkout unavailable',502);const link=result.links?.find(l=>['payer-action','approve'].includes(l.rel));let url:URL;try{url=new URL(link?.href||'');}catch{throw new HttpError(502,'Checkout unavailable');}
   check(url.protocol==='https:'&&url.hostname==='www.sandbox.paypal.com'&&url.pathname==='/checkoutnow'&&url.searchParams.get('token')===result.id&&!url.username&&!url.password&&!url.port,'Checkout unavailable',502);
   return {id:result.id,url:url.href,metadata:{order_id:o.id},payment_status:'unpaid',livemode:false};
  },
  async session(id:string,o?:Order):Promise<Session>{
   check(validId(id),'Invalid payment reference',400);check(o&&o.paymentProvider==='paypal'&&o.paymentAccount===merchantId&&o.paymentLive===false,'Payment account changed',409);
   let result=await request<PayPalOrder>('/v2/checkout/orders/'+id);verify(result,o);
   if(result.status==='APPROVED'){
    // Validate original quote before capturing. Idempotent retry recovers a lost response.
    result=await request<PayPalOrder>('/v2/checkout/orders/'+id+'/capture',{},'ppp-'+o.id);
   }
   return session(result,o);
  },
  async verifyWebhook(raw:string,headers:Headers){
   check(webhookId,'PayPal webhook is not configured',503);const fields:Record<string,string>={};
   for(const [key,header] of Object.entries({transmission_id:'paypal-transmission-id',transmission_time:'paypal-transmission-time',cert_url:'paypal-cert-url',auth_algo:'paypal-auth-algo',transmission_sig:'paypal-transmission-sig'})){const value=headers.get(header);check(value&&value.length<4096,'Invalid PayPal signature',400);fields[key]=value;}
   let cert:URL;try{cert=new URL(fields.cert_url);}catch{throw new HttpError(400,'Invalid PayPal signature');}
   check(cert.protocol==='https:'&&['api.sandbox.paypal.com','api-m.sandbox.paypal.com'].includes(cert.hostname)&&cert.pathname.startsWith('/v1/notifications/certs/')&&!cert.port&&!cert.username&&!cert.password&&fields.auth_algo==='SHA256withRSA','Invalid PayPal signature',400);
   let event:{event_type?:string;resource?:{id?:string;supplementary_data?:{related_ids?:{order_id?:string}}}};try{event=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid PayPal event');}
   const body=JSON.stringify({...fields,webhook_id:webhookId}).slice(0,-1)+',"webhook_event":'+raw+'}';
   const result=await request<{verification_status:string}>('/v1/notifications/verify-webhook-signature',undefined,undefined,body);check(result.verification_status==='SUCCESS','Invalid PayPal signature',400);
   const type=event.event_type||'';const orderId=type==='CHECKOUT.ORDER.APPROVED'?event.resource?.id:type.startsWith('PAYMENT.CAPTURE.')?event.resource?.supplementary_data?.related_ids?.order_id:undefined;
   return {type,orderId:orderId&&validId(orderId)?orderId:undefined};
  }
 };
}

import {isSellable} from '../shared/catalog.js';
import {HttpError} from './types.ts';
import type {Product,Providers,Store,Order,Recipient,Item,PrintfulOrder,Session} from './types.ts';
export async function hash(value:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');}
function requireThat(ok:unknown,message:string,status=400):asserts ok {if(!ok)throw new HttpError(status,message);}
function parseRecipient(v:unknown):Recipient {
 requireThat(v&&typeof v==='object','Delivery address is required');const r=v as Record<string,unknown>;
 const result:Record<string,string>={};
 for(const k of ['name','address1','city','state_code','country_code','zip']){requireThat(typeof r[k]==='string'&&r[k].trim().length>0&&r[k].length<=120,'Complete the delivery address');result[k]=r[k].trim();}
 requireThat(result.country_code==='US','US delivery only');
 const states='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY';
 requireThat(states.split(' ').includes(result.state_code)&&/^\d{5}(-\d{4})?$/.test(result.zip),'Use a valid US state and ZIP code');
 if(r.address2){requireThat(typeof r.address2==='string'&&r.address2.length<=120,'Invalid address');result.address2=r.address2.trim();}
 return result as Recipient;
}
export function createService({store,providers,catalog,config,now=Date.now}:{store:Store;providers:Providers;catalog:Product[];config:{enabled:boolean;live:boolean;paymentProvider?:'stripe'|'paypal';paymentAccount?:string};now?:()=>number}) {
 const provider=config.paymentProvider||'stripe';
 function matches(o:Order){return (o.paymentProvider||'stripe')===provider&&(o.paymentAccount||'')===(config.paymentAccount||'')&&(o.paymentLive??config.live)===config.live;}
 function open(){requireThat(config.enabled,'Ordering is not open yet',503);}
 function itemsFrom(input:unknown):Item[]{
  requireThat(Array.isArray(input)&&input.length>0&&input.length<=10,'Choose 1–10 items');
  const seen=new Set<string>();let total=0;
  return input.map((i:Record<string,unknown>)=>{
   requireThat(i&&typeof i==='object'&&typeof i.productId==='string'&&typeof i.variantId==='string'&&Object.keys(i).every(k=>['productId','variantId','quantity'].includes(k)),'Invalid item');
   requireThat(Number.isSafeInteger(i.quantity)&&Number(i.quantity)>=1&&Number(i.quantity)<=20,'Choose a quantity from 1 to 20');total+=Number(i.quantity);requireThat(total<=20,'Maximum 20 items per order');
   const p=catalog.find(p=>p.id===i.productId);requireThat(p&&isSellable(p),'This product is not available');
   const v=p.variants.find(v=>v.id===i.variantId);requireThat(v?.approved&&v.available&&Number.isSafeInteger(v.syncVariantId)&&v.syncVariantId>0&&Number.isSafeInteger(v.priceCents)&&v.priceCents>0,'This option is not available');
   const key=p.id+':'+v.id;requireThat(!seen.has(key),'Combine duplicate items');seen.add(key);
   return {taxCode:p.taxCode,productId:p.id,variantId:v.id,name:p.name+' · '+v.name,quantity:Number(i.quantity),priceCents:v.priceCents,syncVariantId:v.syncVariantId,catalogVariantId:v.catalogVariantId,printFiles:structuredClone(v.printFiles)};
  });
 }
 async function locked<T>(id:string,fn:(o:Order)=>Promise<T>):Promise<T>{
  requireThat(await store.claim(id,now()),'Order is being processed. Try again shortly.',409);
  try{const o=await store.get(id);requireThat(o,'Order not found',404);return await fn(o);}finally{await store.release(id);}
 }
 function currentItems(o:Order){const fresh=itemsFrom(o.items.map(i=>({productId:i.productId,variantId:i.variantId,quantity:i.quantity})));requireThat(fresh.every((i,n)=>i.taxCode===o.items[n].taxCode&&i.priceCents===o.items[n].priceCents&&i.syncVariantId===o.items[n].syncVariantId&&i.catalogVariantId===o.items[n].catalogVariantId&&JSON.stringify(i.printFiles)===JSON.stringify(o.items[n].printFiles)),'Product changed. Request a new quote.',409);}
 function applyPrintful(o:Order,p:PrintfulOrder){
  requireThat(p.external_id===o.id,'Fulfillment reference mismatch',502);
  o.printfulId=p.id;o.providerStatus=p.status;o.shipments=p.shipments||[];
  const states:Record<string,Order['state']>={draft:'draft',fulfilled:'shipped',pending:'submitted',inprocess:'submitted',onhold:'hold',partial:'partial'};
  o.state=states[p.status]||'review';
  delete o.error;o.lastCheckedAt=now();
 }
 async function submit(o:Order){
  try{
   const existing=await providers.findOrder(o.id);
   if(existing){applyPrintful(o,existing);await store.save(o);return;}
   if(o.items.some(i=>catalog.find(p=>p.id===i.productId)?.fulfillmentBlocked)){o.state='review';o.error='artwork_revoked';await store.save(o);return;}
   await providers.validateVariants(o.items);
   const p=await providers.createDraft(o);applyPrintful(o,p);await store.save(o);
  }catch(error){o.state=error instanceof HttpError&&error.status===409?'review':'paid';o.error=o.state==='review'?'fulfillment_mapping_changed':'fulfillment_retry';o.lastCheckedAt=now();o.retryAfter=now()+300000;await store.save(o);}
 }
 return {
  async quote(input:unknown){open();requireThat(input&&typeof input==='object','Invalid request');const v=input as Record<string,unknown>;requireThat(Object.keys(v).every(k=>['items','recipient'].includes(k)),'Invalid request');
   const items=itemsFrom(v.items);const recipient=parseRecipient(v.recipient);await providers.validateVariants(items);const rate=await providers.shipping(items,recipient);
   requireThat(Number.isSafeInteger(rate.rateCents)&&rate.rateCents>=0,'Shipping unavailable',502);
   const token=crypto.randomUUID()+crypto.randomUUID();const o:Order={paymentProvider:provider,paymentAccount:config.paymentAccount,paymentLive:config.live,id:crypto.randomUUID().replaceAll('-',''),tokenHash:await hash(token),createdAt:now(),expiresAt:now()+15*60000,state:'pending',items,recipient,subtotalCents:items.reduce((a,i)=>a+i.priceCents*i.quantity,0),shippingCents:rate.rateCents,shippingId:rate.id,shippingName:rate.name};
   await store.insert(o);return {id:o.id,token,subtotalCents:o.subtotalCents,shippingCents:o.shippingCents,shippingName:o.shippingName,expiresAt:o.expiresAt};
  },
  async checkout(id:string){open();return locked(id,async o=>{requireThat(matches(o),'Payment account changed. Request a new quote.',409);requireThat(o.state==='pending'&&now()<o.expiresAt,'Quote expired. Request a new quote.',409);currentItems(o);await providers.validateVariants(o.items);
   if(o.sessionId&&o.checkoutUrl)return {url:o.checkoutUrl,sessionId:o.sessionId};
   const rate=await providers.shipping(o.items,o.recipient);requireThat(rate.id===o.shippingId&&rate.rateCents===o.shippingCents,'Shipping changed. Request a new quote.',409);
   const s=await providers.createCheckout(o);requireThat(s.url&&s.id&&s.metadata?.order_id===o.id,'Checkout unavailable',502);o.sessionId=s.id;o.checkoutUrl=s.url;await store.save(o);return {url:s.url,sessionId:s.id};});
  },
  async receivePayment(sessionId:string){const known=await store.bySession(sessionId);if(!known||!matches(known))return;
   return locked(known.id,async o=>{if(o.state==='canceled'||o.state==='review'||(o.paidAt&&o.state!=='paid'))return;let s:Session;try{s=await providers.session(sessionId,o);}catch(error){if(error instanceof HttpError&&error.status===409){o.state='review';o.error='payment_mismatch';await store.save(o);return;}throw error;}
    if(s.refunded){o.state='review';o.error='payment_refunded';await store.save(o);return;}
    if(s.payment_status!=='paid'){if(s.status==='expired'&&!o.paidAt)o.state='expired';o.lastCheckedAt=now();await store.save(o);return;}
    const totals=s.total_details;
    if(s.id!==o.sessionId||s.metadata?.order_id!==o.id||s.amount_subtotal!==o.subtotalCents||s.currency!=='usd'||s.livemode!==config.live||!totals||totals.amount_shipping!==o.shippingCents||totals.amount_discount!==0||typeof totals.amount_tax!=='number'||!Number.isSafeInteger(totals.amount_tax)||totals.amount_tax<0||s.amount_total!==o.subtotalCents+o.shippingCents+totals.amount_tax){o.state='review';o.error='payment_mismatch';await store.save(o);return;}
    o.paidAt ||= now();o.state='paid';await store.save(o);await submit(o);
   }).catch(error=>{if(error instanceof HttpError&&error.status===409)return;throw error;});
  },
  async complete(id:string,token:string){const o=await store.get(id);requireThat(o&&token&&await hash(token)===o.tokenHash,'Order not found',404);requireThat(matches(o)&&provider==='paypal','Payment account changed',409);if(o.sessionId)await this.receivePayment(o.sessionId);return this.status(id,token);},
  async status(id:string,token:string){const o=await store.get(id);requireThat(o&&token&&await hash(token)===o.tokenHash,'Order not found',404);return {id:o.id,state:o.state,shipments:o.shipments||[],needsAttention:['review','paid','hold'].includes(o.state)};},
  async hold(id:string){return locked(id,async o=>{requireThat(o.state!=='pending'&&o.state!=='expired'&&o.state!=='shipped','This order cannot be stopped here. Check provider dashboards.',409);o.state='canceled';o.error='operator_stopped';await store.save(o);return {id:o.id,state:o.state};});},
  async reconcile(){const started=Date.now();for(const o of await store.candidates(now())){
   if(Date.now()-started>45000)break;
   try{if(['pending','paid'].includes(o.state)&&o.sessionId&&!matches(o)){await locked(o.id,async x=>{if(['pending','paid'].includes(x.state)&&!matches(x)){x.state='review';x.error='payment_account_changed';await store.save(x);}});}else if(['pending','paid'].includes(o.state)&&o.sessionId){await this.receivePayment(o.sessionId);}else if(o.state==='pending'&&now()>o.expiresAt){await locked(o.id,async x=>{if(x.state==='pending'&&!x.sessionId){x.state='expired';await store.save(x);}});}else if(o.printfulId){await locked(o.id,async x=>{if(!['draft','submitted','hold','partial'].includes(x.state))return;applyPrintful(x,await providers.printfulOrder(x.printfulId!));delete x.retryAfter;await store.save(x);});}}catch{try{await locked(o.id,async x=>{x.lastCheckedAt=now();x.retryAfter=now()+300000;await store.save(x);});}catch{/* Another worker owns the lease; it will persist its result. */}}
  }},
  async attention(){return (await store.attention()).map(o=>({id:o.id,state:o.state,error:o.error,printfulId:o.printfulId,createdAt:o.createdAt}));}
 };
}

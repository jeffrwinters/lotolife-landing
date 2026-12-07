import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProviders} from '../worker/providers.ts';
import {input} from './helpers.js';
test('Printful shipping and draft payloads use verified sync IDs and confirmation is always false',async()=>{
 const sent=[];const provider=createProviders({token:'test',storeId:'10',siteOrigin:'https://lotolife.us',stripe:{},fetcher:async(url,init)=>{if(url.includes('/store/variants/'))return Response.json({code:200,result:{variant_id:456}});sent.push({url,body:init.body&&JSON.parse(init.body)});return Response.json({code:200,result:url.endsWith('/shipping/rates')?[{id:'STANDARD',name:'Standard',rate:'6.00',currency:'USD'}]:{id:99,external_id:'order-id',status:'draft'}});}});
 const items=[{syncVariantId:123,quantity:2,priceCents:2800,name:'Tee'}];
 assert.equal((await provider.shipping(items,input.recipient)).rateCents,600);
 await provider.createDraft({id:'order-id',items,recipient:input.recipient,shippingId:'STANDARD'});
 assert.equal(sent[0].body.items[0].variant_id,456);
 assert.equal(sent[1].body.items[0].sync_variant_id,123);
 assert.equal(sent[1].body.confirm,false);
 assert.equal(sent[1].body.external_id,'order-id');
 assert.equal(sent[1].url,'https://api.printful.com/orders');
});
test('Printful unavailable or ignored variants are blocked before checkout',async()=>{
 for(const patch of [{is_ignored:true},{availability_status:'discontinued'},{availability_status:'out_of_stock'},{synced:false}]){
 const p=createProviders({token:'test',storeId:'10',siteOrigin:'https://lotolife.us',stripe:{},fetcher:async()=>Response.json({code:200,result:{id:123,synced:true,is_ignored:false,availability_status:'active',...patch}})});
 await assert.rejects(()=>p.validateVariants([{syncVariantId:123}]));
 }
});
test('upstream outages are not treated as proof that an order does not exist',async()=>{
 const p=createProviders({token:'test',storeId:'10',siteOrigin:'https://lotolife.us',stripe:{},fetcher:async()=>Response.json({code:500,error:{message:'down'}},{status:500})});
 await assert.rejects(()=>p.findOrder('order-id'));
});
test('Stripe checkout fixes prices and recipient shipping server-side with stable idempotency keys',async()=>{
 let customer,session,options;
 const stripe={customers:{create:async(p,o)=>{customer=p;assert.equal(o.idempotencyKey,'customer/order-id');return {id:'cus_test'};}},checkout:{sessions:{create:async(p,o)=>{session=p;options=o;return {id:'cs_test',url:'https://checkout.stripe.com/test'};}}}};
 const p=createProviders({token:'test',storeId:'10',siteOrigin:'https://lotolife.us',stripe});
 await p.createCheckout({id:'order-id',recipient:input.recipient,items:[{name:'Tee',quantity:2,priceCents:2800}],shippingCents:600,shippingName:'Standard',createdAt:1800000000000});
 assert.equal(customer.shipping.address.postal_code,'60601');assert.equal(session.line_items[0].price_data.unit_amount,2800);assert.equal(session.shipping_options[0].shipping_rate_data.fixed_amount.amount,600);assert.equal(session.automatic_tax.enabled,true);assert.equal(session.customer,'cus_test');assert.equal(session.shipping_address_collection,undefined);assert.equal(options.idempotencyKey,'checkout/order-id');
 assert.ok(session.expires_at>=1800000900+1800,'even a 15-minute-old quote gives Stripe its minimum 30-minute session lifetime');
});

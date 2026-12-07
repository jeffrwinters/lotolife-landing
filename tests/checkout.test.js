import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createService} from '../worker/service.ts';
import {D1Store} from '../worker/store.ts';
import {database,providers,sellable,input,recipient} from './helpers.js';
function setup(){const store=new D1Store(database());const p=providers();let now=1800000000000;return {store,p,service:createService({store,providers:p,catalog:sellable,config:{enabled:true,live:false},now:()=>now}),advance:ms=>now+=ms};}

test('tax classification is a server-owned quote snapshot and changes require a new quote',async()=>{
 const store=new D1Store(database()),catalog=structuredClone(sellable);catalog[0].taxCode='txcd_30011000';
 const service=createService({store,providers:providers(),catalog,config:{enabled:true,live:false}});
 const quote=await service.quote(input);assert.equal((await store.get(quote.id)).items[0].taxCode,'txcd_30011000');
 catalog[0].taxCode='txcd_99999999';await assert.rejects(()=>service.checkout(quote.id),e=>e.status===409);
});
test('quote uses backend prices and rejects price, SKU, quantity and destination tampering',async()=>{
 const {service}=setup();const q=await service.quote(input);assert.equal(q.subtotalCents,5600);assert.equal(q.shippingCents,600);
 for(const bad of [{...input,items:[{...input.items[0],quantity:0}]},{...input,items:[{...input.items[0],quantity:21}]},{...input,items:[{...input.items[0],priceCents:1}]},{...input,items:[{...input.items[0],variantId:'fake'}]},{...input,recipient:{...recipient,country_code:'CA'}}])await assert.rejects(()=>service.quote(bad));
});
test('checkout retries reuse one session and stale quotes fail before payment',async()=>{
 const {service,advance}=setup();const q=await service.quote(input);const a=await service.checkout(q.id);const b=await service.checkout(q.id);assert.equal(a.url,b.url);assert.equal(a.sessionId,b.sessionId);advance(16*60*1000);await assert.rejects(()=>service.checkout(q.id));
});
test('unpaid and mismatched payments never submit Printful orders',async()=>{
 const {service,p,store}=setup();const q=await service.quote(input);const c=await service.checkout(q.id);await service.receivePayment(c.sessionId);assert.equal(p.creates,0);p.sessions.get(c.sessionId).payment_status='paid';p.sessions.get(c.sessionId).amount_subtotal=1;await service.receivePayment(c.sessionId);assert.equal(p.creates,0);assert.equal((await store.get(q.id)).state,'review');
});
test('concurrent paid events create one Printful draft and never confirm',async()=>{
 const {service,p,store}=setup();const q=await service.quote(input);const c=await service.checkout(q.id);p.sessions.get(c.sessionId).payment_status='paid';await Promise.all([service.receivePayment(c.sessionId),service.receivePayment(c.sessionId)]);await service.receivePayment(c.sessionId);assert.equal(p.creates,1);assert.equal((await store.get(q.id)).state,'draft');assert.equal(p.records.get(q.id).status,'draft');
});
test('catalog approvals and live availability are required even with a valid quote',async()=>{
 const {service,p}=setup();const q=await service.quote(input);p.validateVariants=async()=>{throw Error('unavailable');};await assert.rejects(()=>service.checkout(q.id));
 const closed=createService({store:new D1Store(database()),providers:p,catalog:sellable,config:{enabled:false,live:false}});await assert.rejects(()=>closed.quote(input));
});
test('order status requires an unguessable capability and does not disclose recipient data',async()=>{
 const {service}=setup();const q=await service.quote(input);await assert.rejects(()=>service.status(q.id,'wrong'));const s=await service.status(q.id,q.token);assert.equal(s.state,'pending');assert.equal(JSON.stringify(s).includes('Test Buyer'),false);assert.equal(JSON.stringify(s).includes('60601'),false);
});

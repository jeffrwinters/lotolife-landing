import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createService} from '../worker/service.ts';
import {D1Store} from '../worker/store.ts';
import {database,providers,sellable,input} from './helpers.js';
function setup(){const store=new D1Store(database()),p=providers();let t=1800000000000;return {store,p,service:createService({store,providers:p,catalog:sellable,config:{enabled:true,live:false},now:()=>t}),advance:()=>t+=301000};}
async function paid(f){const q=await f.service.quote(input);const c=await f.service.checkout(q.id);f.p.sessions.get(c.sessionId).payment_status='paid';return {q,c};}
test('scheduled reconciliation recovers missed Stripe events',async()=>{const f=setup();const {q}=await paid(f);await f.service.reconcile();assert.equal((await f.store.get(q.id)).state,'draft');assert.equal(f.p.creates,1);});
test('accepted-but-timed-out Printful orders are recovered by external reference without resubmission',async()=>{
 const f=setup();const {q,c}=await paid(f);const original=f.p.createDraft.bind(f.p);f.p.createDraft=async o=>{await original(o);throw Error('connection lost');};await f.service.receivePayment(c.sessionId);assert.equal((await f.store.get(q.id)).state,'paid');f.advance();await f.service.reconcile();assert.equal((await f.store.get(q.id)).state,'draft');assert.equal(f.p.creates,1);
});
test('provider outage after payment stays recoverable and operator results contain no recipient',async()=>{
 const f=setup();const {q,c}=await paid(f);f.p.findOrder=async()=>{throw Error('outage');};await f.service.receivePayment(c.sessionId);assert.equal((await f.store.get(q.id)).state,'paid');assert.equal(f.p.creates,0);const list=await f.service.attention();assert.equal(list[0].error,'fulfillment_retry');assert.equal(JSON.stringify(list).includes('Test Buyer'),false);
});
test('tracking reconciliation keeps split shipments and terminal states',async()=>{
 const f=setup();const {q}=await paid(f);await f.service.reconcile();f.p.records.get(q.id).status='fulfilled';f.p.records.get(q.id).shipments=[{carrier:'USPS',tracking_number:'one',tracking_url:'https://tools.usps.com/one'},{carrier:'UPS',tracking_number:'two',tracking_url:'https://www.ups.com/two'}];await f.service.reconcile();const s=await f.service.status(q.id,q.token);assert.equal(s.state,'shipped');assert.equal(s.shipments.length,2);
});
test('expired checkout sessions remain unpaid and never create orders',async()=>{const f=setup();const {q,c}=await paid(f);f.p.sessions.get(c.sessionId).payment_status='unpaid';f.p.sessions.get(c.sessionId).status='expired';await f.service.reconcile();assert.equal((await f.store.get(q.id)).state,'expired');assert.equal(f.p.creates,0);});

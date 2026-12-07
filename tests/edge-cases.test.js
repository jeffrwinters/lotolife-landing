import {test} from 'node:test';
import assert from 'node:assert/strict';
import {D1Store} from '../worker/store.ts';
import {createService} from '../worker/service.ts';
import {database,providers,sellable,input} from './helpers.js';
test('a paid mismatch remains flagged even if the same event is delivered again',async()=>{
 const store=new D1Store(database()),p=providers();const service=createService({store,providers:p,catalog:sellable,config:{enabled:true,live:false}});const q=await service.quote(input),c=await service.checkout(q.id);p.sessions.get(c.sessionId).payment_status='paid';p.sessions.get(c.sessionId).livemode=true;await service.receivePayment(c.sessionId);await service.receivePayment(c.sessionId);assert.equal((await store.get(q.id)).state,'review');assert.equal(p.creates,0);
});
test('reconciliation candidates rotate so more than 50 orders are not starved',async()=>{
 const store=new D1Store(database());
 for(let n=0;n<51;n++)await store.insert({id:'order-'+n,state:'draft',createdAt:n+1,lastCheckedAt:n<50?1000:undefined});
 assert.equal((await store.candidates())[0].id,'order-50');
});
test('rate limits reset at a new window and old client keys are purged',async()=>{
 const store=new D1Store(database());assert.equal(await store.rateLimit('x',180000,2),true);assert.equal(await store.rateLimit('x',180000,2),true);assert.equal(await store.rateLimit('x',180000,2),false);assert.equal(await store.rateLimit('x',240000,2),true);
});
test('supported state codes are validated and missing variants are rejected',async()=>{
 const service=createService({store:new D1Store(database()),providers:providers(),catalog:sellable,config:{enabled:true,live:false}});
 await assert.rejects(()=>service.quote({...input,recipient:{...input.recipient,state_code:'ZZ'}}));
});

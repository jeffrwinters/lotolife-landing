import {test} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {handleRequest} from '../worker/index.ts';
import {D1Store} from '../worker/store.ts';
import {database} from './helpers.js';
const env={SITE_ORIGIN:'https://lotolife.us',CHECKOUT_ENABLED:'false',PAYMENT_MODE:'test',PRINTFUL_STORE_ID:'',STRIPE_SECRET_KEY:'sk_test_fake',STRIPE_WEBHOOK_SECRET:'whsec_test',ADMIN_TOKEN:'a'.repeat(64)};
function setup(){const store=new D1Store(database());return {store,env:{...env,DB:store.db}};}

test('unexpected provider failures log only their class and never private messages or payloads',async(t)=>{const f=setup(),logs=[];t.mock.method(console,'warn',v=>logs.push(v));t.mock.method(f.env.DB,'prepare',()=>{throw new TypeError('private-credential-and-recipient');});const response=await handleRequest(new Request('https://api.test/api/orders/known'),f.env);assert.equal(response.status,503);assert.equal(logs.length,1);assert.match(logs[0],/TypeError/);assert.equal(logs[0].includes('private'),false);});

test('PayPal sandbox requires its own complete configuration and live tax remains blocked',async()=>{
 const f=setup(),base={...f.env,PAYMENT_PROVIDER:'paypal',CHECKOUT_ENABLED:'true',PRINTFUL_TOKEN:'pf',PRINTFUL_STORE_ID:'19194950',PAYPAL_CLIENT_ID:'client',PAYPAL_CLIENT_SECRET:'secret',PAYPAL_MERCHANT_ID:'MERCHANT',PAYPAL_WEBHOOK_ID:'WEBHOOK'};
 for(const [patch,want] of [[{},true],[{PAYPAL_CLIENT_ID:''},false],[{PAYPAL_CLIENT_SECRET:''},false],[{PAYPAL_MERCHANT_ID:''},false],[{PAYPAL_WEBHOOK_ID:''},false]]){const r=await handleRequest(new Request('https://api.test/api/catalog'),{...base,...patch});const data=await r.json();assert.equal(data.enabled,want);assert.equal(data.paymentProvider,'paypal');}
 const live=await handleRequest(new Request('https://api.test/api/catalog'),{...base,PAYMENT_MODE:'live'});assert.equal(live.status,503);
});
test('PayPal completion requires origin, capability and configured signature headers',async(t)=>{
 const f=setup(),configured={...f.env,PAYMENT_PROVIDER:'paypal',PAYPAL_CLIENT_ID:'client',PAYPAL_CLIENT_SECRET:'secret',PAYPAL_MERCHANT_ID:'MERCHANT',PAYPAL_WEBHOOK_ID:'WEBHOOK'};let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected network');});
 const req=(path,body,origin=f.env.SITE_ORIGIN)=>new Request('https://api.test'+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await handleRequest(req('/api/paypal/complete',{orderId:'unknown',token:'wrong'}),configured)).status,404);
 assert.equal((await handleRequest(req('/api/paypal/complete',{orderId:'unknown',token:'wrong'},'https://evil.test'),configured)).status,403);
 assert.equal((await handleRequest(req('/api/webhooks/paypal',{}),configured)).status,400);assert.equal(calls,0);
});

test('checkout accepts restricted server keys only in their matching payment mode',async()=>{
 const f=setup();
 for(const [mode,key,expected] of [['test','sk_test_fake',true],['test','rk_test_fake',true],['live','sk_live_fake',true],['live','rk_live_fake',true],['test','rk_live_fake',false],['live','rk_test_fake',false],['test','pk_test_fake',false],['test','sk_test_',false]]){
  const configured={...f.env,CHECKOUT_ENABLED:'true',PAYMENT_MODE:mode,STRIPE_SECRET_KEY:key,PRINTFUL_TOKEN:'test-token',PRINTFUL_STORE_ID:'19194950'};
  const response=await handleRequest(new Request('https://api.test/api/catalog'),configured);
  assert.equal((await response.json()).enabled,expected,mode+' '+key);
 }
});
test('HTTP rejects hostile origins, malformed JSON and oversized bodies',async()=>{
 const f=setup();for(const [request,status] of [[new Request('https://api.test/api/quote',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'}),403],[new Request('https://api.test/api/quote',{method:'POST',headers:{origin:env.SITE_ORIGIN,'content-type':'application/json'},body:'{'}),400],[new Request('https://api.test/api/quote',{method:'POST',headers:{origin:env.SITE_ORIGIN,'content-type':'application/json'},body:'x'.repeat(17000)}),413]])assert.equal((await handleRequest(request,f.env)).status,status);
});
test('operator attention and order lookup cannot be read without credentials',async()=>{
 const f=setup();assert.equal((await handleRequest(new Request('https://api.test/api/admin/attention'),f.env)).status,401);assert.equal((await handleRequest(new Request('https://api.test/api/orders/not-real'),f.env)).status,404);
 assert.equal((await handleRequest(new Request('https://api.test/api/admin/attention',{headers:{authorization:'Bearer '+env.ADMIN_TOKEN}}),f.env)).status,200);
});

test('prepared product lookup requires operator authentication before contacting Printful',async(t)=>{
 const f=setup();let calls=0;
 t.mock.method(globalThis,'fetch',async url=>{calls++;return Response.json({code:200,result:{sync_product:{id:Number(url.split('/').pop()),name:'Prepared'},sync_variants:[]}});});
 const request=()=>new Request('https://api.test/api/admin/printful-products');
 assert.equal((await handleRequest(request(),f.env)).status,401);assert.equal(calls,0);
 const response=await handleRequest(new Request(request(),{headers:{authorization:'Bearer '+env.ADMIN_TOKEN}}),{...f.env,PRINTFUL_TOKEN:'private-token',PRINTFUL_STORE_ID:'19194950'});
 assert.equal(response.status,200);assert.equal((await response.json()).products.length,2);assert.equal(calls,2);
});
test('operator fulfillment stop requires authentication and cannot be invoked by the public',async()=>{
 const f=setup();await f.store.insert({id:'known-order',state:'paid',createdAt:Date.now()});
 assert.equal((await handleRequest(new Request('https://api.test/api/admin/orders/known-order/hold',{method:'POST'}),f.env)).status,401);
 const r=await handleRequest(new Request('https://api.test/api/admin/orders/known-order/hold',{method:'POST',headers:{authorization:'Bearer '+env.ADMIN_TOKEN}}),f.env);assert.equal(r.status,200);assert.equal((await f.store.get('known-order')).state,'canceled');
});
test('Stripe webhook rejects invalid signatures and accepts an authentic unrelated event',async()=>{
 const f=setup(),payload=JSON.stringify({id:'evt_test',type:'customer.created',data:{object:{id:'cus_test'}}});
 assert.equal((await handleRequest(new Request('https://api.test/api/webhooks/stripe',{method:'POST',body:payload,headers:{'stripe-signature':'bad'}}),f.env)).status,400);
 const stripe=new Stripe(env.STRIPE_SECRET_KEY);const signature=stripe.webhooks.generateTestHeaderString({payload,secret:env.STRIPE_WEBHOOK_SECRET});
 assert.equal((await handleRequest(new Request('https://api.test/api/webhooks/stripe',{method:'POST',body:payload,headers:{'stripe-signature':signature}}),f.env)).status,200);
});
test('disabled checkout advertises preview state and refuses payments',async()=>{
 const f=setup();const r=await handleRequest(new Request('https://api.test/api/catalog'),f.env);const body=await r.json();assert.equal(body.enabled,false);assert.equal(body.products.every(p=>!p.sellable),true);
 const post=await handleRequest(new Request('https://api.test/api/checkout',{method:'POST',headers:{origin:env.SITE_ORIGIN,'content-type':'application/json'},body:JSON.stringify({quoteId:'x'})}),f.env);assert.equal(post.status,503);
});

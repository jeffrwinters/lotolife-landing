import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import fs from 'node:fs/promises';
import {initCommerce} from '../commerce.js';
import vm from 'node:vm';
import {catalog,filterProducts} from '../shared/catalog.js';
async function page(){const w=new Window({url:'http://localhost:4173/'});w.document.write(await fs.readFile(new URL('../index.html',import.meta.url),'utf8'));for(const d of w.document.querySelectorAll('dialog')){d.showModal=function(){this.open=true;};d.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};}return w;}
const product={id:'cove-club',name:'The Cove Club Tee',sellable:true,variants:[{id:'natural-m',name:'Natural / M',priceCents:2800}]};

test('PayPal return completes only the saved local order capability and ignores forged provider tokens',async()=>{
 const w=await page();w.location.href='http://localhost:4173/?order=local&paypal=complete&token=FORGED';w.sessionStorage.setItem('lotolife.order.local','saved-capability');w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';const calls=[];
 await initCommerce({window:w,fetcher:async(url,opts)=>{calls.push({url,body:opts?.body&&JSON.parse(opts.body)});return Response.json(url.endsWith('/catalog')?{enabled:true,paymentProvider:'paypal',products:[product]}:{state:'draft',shipments:[]});}});
 assert.deepEqual(calls.find(c=>c.url.endsWith('/api/paypal/complete'))?.body,{orderId:'local',token:'saved-capability'});assert.match(w.document.querySelector('#cart-content').textContent,/reviewed before printing/);await w.happyDOM.close();
});

test('PayPal bag shows its merchant and redirects only to the matching sandbox checkout host',async()=>{
 for(const url of ['https://www.sandbox.paypal.com/checkoutnow?token=PAYPAL123','https://www.paypal.com/checkoutnow?token=PAYPAL123','https://www.sandbox.paypal.com.evil.test/checkoutnow?token=PAYPAL123']){
 const w=await page();w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';let destination;
 await initCommerce({window:w,navigate:u=>destination=u,fetcher:async u=>Response.json(u.endsWith('/catalog')?{enabled:true,paymentProvider:'paypal',paymentMode:'test',products:[product]}:u.endsWith('/quote')?{id:'q',token:'cap',subtotalCents:2800,shippingCents:600,shippingName:'Standard'}:{url})});
 const slot=w.document.createElement('div');slot.dataset.purchase='cove-club';w.document.body.append(slot);w.document.dispatchEvent(new w.CustomEvent('product-opened',{detail:{id:'cove-club'}}));slot.querySelector('button').click();w.document.querySelector('#open-cart').click();assert.match(w.document.querySelector('#cart-content').textContent,/Midwestboatparty LLC/);
 const form=w.document.querySelector('form.shipping-form');for(const [k,v]of Object.entries({name:'Test',address1:'123 Test St',city:'Chicago',state_code:'IL',zip:'60601'}))form.elements.namedItem(k).value=v;form.dispatchEvent(new w.Event('submit',{cancelable:true}));await w.happyDOM.whenAsyncComplete();w.document.querySelector('#proceed-checkout').click();await w.happyDOM.whenAsyncComplete();assert.equal(destination,url.includes('paypal.com/checkoutnow')&&url.includes('www.sandbox.')?url:undefined);await w.happyDOM.close();}
});

test('choosing a prepared Navy variant updates the actual mockup and the item added to the bag',async()=>{
 const w=await page();w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';
 const code=(await fs.readFile(new URL('../app.js',import.meta.url),'utf8')).replace(/^import .*;$/m,'');
 vm.runInContext(code,vm.createContext({window:w,document:w.document,localStorage:w.localStorage,CustomEvent:w.CustomEvent,matchMedia:()=>({matches:true}),products:catalog,filterProducts}));
 const tee={id:'mwbp-heavyweight',name:'MWBP Heavyweight Tee',sellable:true,variants:[{id:'black-m',name:'Black / M',priceCents:2800,colorKey:'black'},{id:'navy-m',name:'Navy / M',priceCents:2800,colorKey:'printful-navy'}]};
 await initCommerce({window:w,fetcher:async()=>Response.json({enabled:true,products:[tee]})});
 w.document.querySelector('[data-open="mwbp-heavyweight"]').click();
 const select=w.document.querySelector('select[aria-label="Available product options"]');select.value='navy-m';select.dispatchEvent(new w.Event('change'));
 assert.equal(w.document.querySelector('#detail-artwork img').getAttribute('src'),'assets/products/mwbp-heavyweight-navy.png');
 w.document.querySelector('[data-purchase="mwbp-heavyweight"] button').click();
 assert.equal(JSON.parse(w.sessionStorage.getItem('lotolife.cart.v1'))[0].variantId,'navy-m');
 await w.happyDOM.close();
});
test('unconfigured storefront makes no requests and does not collect shipping details',async()=>{
 const w=await page();let calls=0;await initCommerce({window:w,fetcher:async()=>{calls++;throw Error('unexpected');}});
 w.document.querySelector('#open-cart').click();assert.equal(calls,0);assert.equal(w.document.querySelector('#cart-content form'),null);assert.match(w.document.querySelector('#cart-content').textContent,/not open/);await w.happyDOM.close();
});
test('approved options enter bag, server quote is shown, checkout submits only quote ID',async()=>{
 const w=await page();w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';const requests=[];let destination;
 await initCommerce({window:w,navigate:url=>destination=url,fetcher:async(url,opts)=>{requests.push({url,body:opts?.body&&JSON.parse(opts.body)});return Response.json(url.endsWith('/catalog')?{enabled:true,products:[product]}:url.endsWith('/quote')?{id:'order-1',token:'secret-capability',subtotalCents:2800,shippingCents:600,shippingName:'Standard'}:{url:'https://checkout.stripe.com/c/pay/test'});}});
 const slot=w.document.createElement('div');slot.dataset.purchase='cove-club';w.document.body.append(slot);w.document.dispatchEvent(new w.CustomEvent('product-opened',{detail:{id:'cove-club'}}));await w.happyDOM.whenAsyncComplete();
 slot.querySelector('button').click();assert.equal(w.document.querySelector('#cart-count').textContent,'1');w.document.querySelector('#open-cart').click();
 const form=w.document.querySelector('#cart-content form');for(const [k,v] of Object.entries({name:'Test Buyer',address1:'123 Test St',city:'Chicago',state_code:'IL',zip:'60601'}))form.elements.namedItem(k).value=v;
 form.dispatchEvent(new w.Event('submit',{cancelable:true}));await w.happyDOM.whenAsyncComplete();assert.match(w.document.querySelector('#quote-result').textContent,/34\.00/);
 w.document.querySelector('#proceed-checkout').click();await w.happyDOM.whenAsyncComplete();assert.deepEqual(requests.at(-1).body,{quoteId:'order-1'});assert.equal(destination,'https://checkout.stripe.com/c/pay/test');assert.equal(w.sessionStorage.getItem('lotolife.order.order-1'),'secret-capability');assert.equal(w.sessionStorage.getItem('lotolife.cart.v1').includes('123 Test'),false);
 await w.happyDOM.close();
});
test('unavailable products never expose add-to-bag controls',async()=>{
 const w=await page();w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';await initCommerce({window:w,fetcher:async()=>Response.json({enabled:true,products:[{...product,sellable:false}]})});const slot=w.document.createElement('div');slot.dataset.purchase='cove-club';w.document.body.append(slot);w.document.dispatchEvent(new w.CustomEvent('product-opened',{detail:{id:'cove-club'}}));await w.happyDOM.whenAsyncComplete();assert.equal(slot.querySelector('button'),null);await w.happyDOM.close();
});
test('temporary catalog failure preserves the saved bag for a later retry',async()=>{const w=await page();const previous=JSON.stringify([{productId:'cove-club',variantId:'natural-m',quantity:2}]);w.sessionStorage.setItem('lotolife.cart.v1',previous);w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';await initCommerce({window:w,fetcher:async()=>{throw Error('offline');}});assert.equal(w.sessionStorage.getItem('lotolife.cart.v1'),previous);await w.happyDOM.close();});
test('changing delivery while checkout is pending prevents a redirect to an old address',async()=>{
 const w=await page();w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';let release,navigated=false;
 await initCommerce({window:w,navigate:()=>navigated=true,fetcher:async url=>url.endsWith('/catalog')?Response.json({enabled:true,products:[product]}):url.endsWith('/quote')?Response.json({id:'q',token:'cap',subtotalCents:2800,shippingCents:600,shippingName:'Standard'}):new Promise(resolve=>release=()=>resolve(Response.json({url:'https://checkout.stripe.com/c/pay/test'})))});
 const slot=w.document.createElement('div');slot.dataset.purchase='cove-club';w.document.body.append(slot);w.document.dispatchEvent(new w.CustomEvent('product-opened',{detail:{id:'cove-club'}}));slot.querySelector('button').click();w.document.querySelector('#open-cart').click();const form=w.document.querySelector('#cart-content form');for(const [k,v]of Object.entries({name:'Test',address1:'123 Test St',city:'Chicago',state_code:'IL',zip:'60601'}))form.elements.namedItem(k).value=v;form.dispatchEvent(new w.Event('submit',{cancelable:true}));await w.happyDOM.whenAsyncComplete();w.document.querySelector('#proceed-checkout').click();await Promise.resolve();form.elements.namedItem('address1').value='456 Changed St';form.dispatchEvent(new w.Event('input'));release();await w.happyDOM.whenAsyncComplete();assert.equal(navigated,false);await w.happyDOM.close();
});
test('viewing an old paid order does not clear a newly filled bag',async()=>{
 const w=await page();w.location.href='http://localhost:4173/?order=old';w.sessionStorage.setItem('lotolife.cart.v1',JSON.stringify([{productId:'cove-club',variantId:'natural-m',quantity:1}]));w.sessionStorage.setItem('lotolife.order.old','cap');w.document.querySelector('meta[name="commerce-api"]').content='http://localhost:8787';await initCommerce({window:w,fetcher:async url=>Response.json(url.endsWith('/catalog')?{enabled:true,products:[product]}:{state:'draft',shipments:[]})});assert.equal(w.document.querySelector('#cart-count').textContent,'1');await w.happyDOM.close();
});

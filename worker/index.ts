import Stripe from 'stripe';
import {timingSafeEqual} from 'node:crypto';
import {publicCatalog} from '../shared/catalog.js';
import {loadCatalog} from './catalog.ts';
import {createProviders} from './providers.ts';
import {D1Store} from './store.ts';
import {createService,hash} from './service.ts';
import {boundedText} from './request.ts';
import {HttpError} from './types.ts';
import {readPreparedPrintfulProducts} from './product-import.ts';
import {createPayPalPayments} from './paypal.ts';
type Bindings=Env & {PAYMENT_PROVIDER?:string;PAYPAL_CLIENT_ID?:string;PAYPAL_CLIENT_SECRET?:string;PAYPAL_MERCHANT_ID?:string;PAYPAL_WEBHOOK_ID?:string;STRIPE_SECRET_KEY?:string;STRIPE_WEBHOOK_SECRET?:string;PRINTFUL_TOKEN?:string;ADMIN_TOKEN?:string};
function service(env:Bindings){
 const paymentProvider=env.PAYMENT_PROVIDER||'stripe';if(!['stripe','paypal'].includes(paymentProvider))throw new HttpError(503,'Payment provider is not configured');
 const stripe=new Stripe(env.STRIPE_SECRET_KEY||'sk_test_unconfigured',{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:0,timeout:10000});
 const store=new D1Store(env.DB);const configured=Boolean(env.PRINTFUL_TOKEN&&env.PRINTFUL_STORE_ID&&env.ADMIN_TOKEN&&(paymentProvider==='paypal'?(env.PAYPAL_CLIENT_ID&&env.PAYPAL_CLIENT_SECRET&&env.PAYPAL_MERCHANT_ID&&env.PAYPAL_WEBHOOK_ID):(env.STRIPE_SECRET_KEY&&env.STRIPE_WEBHOOK_SECRET)));
 const live=env.PAYMENT_MODE==='live';const keyMode=env.STRIPE_SECRET_KEY?.match(/^(?:sk|rk)_(test|live)_[A-Za-z0-9]+$/)?.[1];const modeMatches=keyMode===(live?'live':'test');
 const enabled=env.CHECKOUT_ENABLED==='true'&&configured&&(paymentProvider==='paypal'?env.PAYMENT_MODE==='test':modeMatches===true);
 const paypal=paymentProvider==='paypal'?createPayPalPayments({clientId:env.PAYPAL_CLIENT_ID||'',clientSecret:env.PAYPAL_CLIENT_SECRET||'',merchantId:env.PAYPAL_MERCHANT_ID||'',webhookId:env.PAYPAL_WEBHOOK_ID,live,siteOrigin:env.SITE_ORIGIN}):undefined;
 const catalog=loadCatalog();
 const providers={...createProviders({token:env.PRINTFUL_TOKEN||'',storeId:env.PRINTFUL_STORE_ID,siteOrigin:env.SITE_ORIGIN,stripe}),...(paypal?{createCheckout:paypal.createCheckout,session:paypal.session}:{})};
 return {stripe,paypal,paymentProvider,store,catalog,enabled,app:createService({store,providers,catalog,config:{enabled,live,paymentProvider:paymentProvider as 'stripe'|'paypal',paymentAccount:paypal?env.PAYPAL_MERCHANT_ID:undefined}})};
}
function json(value:unknown,status=200,origin?:string|null){return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(origin?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'}:{})}});}
export async function handleRequest(request:Request,env:Bindings):Promise<Response>{
 const url=new URL(request.url);const origin=request.headers.get('Origin');const allowed=origin===env.SITE_ORIGIN;
 if(origin&&!allowed)return json({error:'Origin not allowed'},403);
 try{
  if(request.method==='OPTIONS')return json({},200,allowed?origin:undefined);
  const {stripe,paypal,paymentProvider,store,catalog,enabled,app}=service(env);
  if(request.method==='GET'&&url.pathname==='/api/catalog')return json({enabled,paymentProvider,paymentMode:env.PAYMENT_MODE,products:publicCatalog(catalog).map(p=>({...p,sellable:enabled&&p.sellable}))},200,allowed?origin:undefined);
  if(request.method==='POST'&&url.pathname==='/api/webhooks/paypal'){
   if(!paypal)throw new HttpError(503,'PayPal webhook is not configured');
   const event=await paypal.verifyWebhook(await boundedText(request,256000),request.headers);
   if(event.orderId&&['CHECKOUT.ORDER.APPROVED','PAYMENT.CAPTURE.COMPLETED','PAYMENT.CAPTURE.PENDING','PAYMENT.CAPTURE.DENIED','PAYMENT.CAPTURE.REFUNDED','PAYMENT.CAPTURE.REVERSED'].includes(event.type))await app.receivePayment(event.orderId);
   return json({received:true});
  }
  if(request.method==='POST'&&url.pathname==='/api/webhooks/stripe'){
   if(paymentProvider!=='stripe'||!env.STRIPE_WEBHOOK_SECRET)throw new HttpError(503,'Webhook is not configured');
   const raw=await boundedText(request,256000);let event:Stripe.Event;
   try{event=await stripe.webhooks.constructEventAsync(raw,request.headers.get('stripe-signature')||'',env.STRIPE_WEBHOOK_SECRET,300,Stripe.createSubtleCryptoProvider());}catch{throw new HttpError(400,'Invalid webhook signature');}
   if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event.type))await app.receivePayment((event.data.object as Stripe.Checkout.Session).id);
   return json({received:true});
  }
  if(url.pathname.startsWith('/api/admin/')){
   const presented=request.headers.get('Authorization')||'';const expected='Bearer '+(env.ADMIN_TOKEN||'');
   if(!env.ADMIN_TOKEN||!timingSafeEqual(new TextEncoder().encode(await hash(presented)),new TextEncoder().encode(await hash(expected))))throw new HttpError(401,'Unauthorized');
   if(url.pathname==='/api/admin/printful-products'&&request.method==='GET')return json(await readPreparedPrintfulProducts({token:env.PRINTFUL_TOKEN||'',storeId:env.PRINTFUL_STORE_ID}));
   if(url.pathname==='/api/admin/attention'&&request.method==='GET')return json({orders:await app.attention()});
   const hold=/^\/api\/admin\/orders\/([^/]+)\/hold$/.exec(url.pathname);
   if(hold&&request.method==='POST')return json(await app.hold(hold[1]));
   throw new HttpError(404,'Not found');
  }
  if(url.pathname.startsWith('/api/orders/')&&request.method==='GET'){
   const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
   return json(await app.status(url.pathname.slice('/api/orders/'.length),token),200,allowed?origin:undefined);
  }
  if(request.method==='POST'&&['/api/quote','/api/checkout','/api/paypal/complete'].includes(url.pathname)){
   if(!allowed)throw new HttpError(403,'Origin not allowed');
   if(!request.headers.get('content-type')?.startsWith('application/json'))throw new HttpError(415,'Use JSON');
   const raw=await boundedText(request,16000);let body:unknown;try{body=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid JSON');}
   const ip=request.headers.get('CF-Connecting-IP')||'local';if(!await store.rateLimit(await hash(ip),Date.now(),15))throw new HttpError(429,'Please wait a minute before trying again');
   if(url.pathname==='/api/paypal/complete'){
    const v=body as {orderId?:unknown;token?:unknown};
    if(!v||typeof v!=='object'||Object.keys(v).length!==2||typeof v.orderId!=='string'||v.orderId.length>64||typeof v.token!=='string'||v.token.length>200)throw new HttpError(400,'Invalid payment return');
    return json(await app.complete(v.orderId,v.token),200,origin);
   }
   if(url.pathname==='/api/quote')return json(await app.quote(body),200,origin);
   if(!body||typeof body!=='object'||typeof (body as {quoteId?:unknown}).quoteId!=='string'||Object.keys(body).length!==1)throw new HttpError(400,'Invalid checkout');
   return json(await app.checkout((body as {quoteId:string}).quoteId),200,origin);
  }
  return json({error:'Not found'},404,allowed?origin:undefined);
 }catch(error){const status=error instanceof HttpError?error.status:503;if(!(error instanceof HttpError)){const kind=error instanceof Error&&['TypeError','ReferenceError','RangeError','SyntaxError','AbortError','TimeoutError'].includes(error.name)?error.name:'Error';console.warn(JSON.stringify({event:'commerce_failure',kind}));}return json({error:error instanceof HttpError?error.message:'Service temporarily unavailable. Please try again.'},status,allowed?origin:undefined);}
}
export default {
 fetch:handleRequest,
 async scheduled(_controller:ScheduledController,env:Bindings,ctx:ExecutionContext){
  ctx.waitUntil((async()=>{const {app}=service(env);await app.reconcile();const attention=await app.attention();console.log(JSON.stringify({event:'commerce_reconciliation',attentionCount:attention.length}));})());
 }
};

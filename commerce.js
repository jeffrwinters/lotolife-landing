const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);

export async function initCommerce({window:w,fetcher=fetch,navigate=url=>w.location.assign(url)}) {
  const d=w.document, dialog=d.querySelector('#cart-dialog'), content=d.querySelector('#cart-content');
  const apiValue=d.querySelector('meta[name="commerce-api"]')?.content.trim();
  let api='';
  try {const u=new URL(apiValue);if(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))api=u.origin;}catch{/* An unconfigured store is a preview. */}
  let paymentProvider='stripe',paymentMode='test',enabled=false,catalogLoaded=false,products=[],cart=[],version=0,returnFocus=null;
  const el=(tag,text,attrs={})=>{const e=d.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
  const saved=(key,value)=>{try{w.sessionStorage.setItem(key,value);return true;}catch{return false;}};
  const read=key=>{try{return w.sessionStorage.getItem(key);}catch{return null;}};
  const notify=text=>{d.querySelector('#site-status').textContent=text;};
  async function request(path,body,token){
    const response=await fetcher(api+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Please try again.');return result;
  }
  const find=(id,variantId)=>{const p=products.find(p=>p.id===id&&p.sellable);const v=p?.variants.find(v=>v.id===variantId);return p&&v?{p,v}:null;};
  function persist(){if(catalogLoaded)saved('lotolife.cart.v1',JSON.stringify(cart));d.querySelector('#cart-count').textContent=String(cart.reduce((n,i)=>n+i.quantity,0));}
  function show(){if(!dialog.open){returnFocus=d.activeElement;d.querySelector('#preview-dialog')?.close();dialog.showModal();d.body.classList.add('dialog-open');dialog.querySelector('.dialog-close').focus();}}
  dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{version++;d.body.classList.remove('dialog-open');returnFocus?.focus();});
  function purchase(id){
    const slot=[...d.querySelectorAll('[data-purchase]')].find(e=>e.dataset.purchase===id);if(!slot)return;
    slot.replaceChildren();const p=products.find(p=>p.id===id);
    if(!enabled||!p?.sellable||!p.variants.length){slot.append(el('p','Ordering is not open for this design yet.',{class:'detail-note'}));return;}
    for(const fieldset of d.querySelectorAll('#dialog-content .variant-fieldset'))fieldset.hidden=true;
    const previewNote=d.querySelector('#dialog-content .detail-copy > .detail-note');
    if(previewNote)previewNote.textContent='Choose an available product option below. Shipping is quoted in your bag; final tax is shown before payment.';
    const label=el('label','Choose your product option',{class:'purchase-label'}),select=el('select',null,{'aria-label':'Available product options'});
    for(const v of p.variants)select.append(el('option',`${v.name} · ${money(v.priceCents)}`,{value:v.id}));
    label.append(select);const button=el('button','Add to bag',{type:'button',class:'button button-forest'});
    const updateMockup=()=>{const option=p.variants.find(v=>v.id===select.value);if(option?.colorKey)d.dispatchEvent(new w.CustomEvent('product-variant-selected',{detail:{id:p.id,colorKey:option.colorKey}}));button.textContent='Add to bag';};
    select.addEventListener('change',updateMockup);updateMockup();
    button.addEventListener('click',()=>{const key=select.value;const found=find(id,key);if(!found)return;const count=cart.reduce((n,i)=>n+i.quantity,0);if(count>=20){notify('Maximum 20 items per order.');return;}
      const current=cart.find(i=>i.productId===id&&i.variantId===key);if(current)current.quantity++;else cart.push({productId:id,variantId:key,quantity:1});version++;persist();notify(`${p.name} added to your bag.`);button.textContent='Added to bag';});
    slot.append(label,button);
  }
  d.addEventListener('product-opened',event=>purchase(event.detail.id));
  function decorateCards(){for(const card of d.querySelectorAll('.product-card')){const id=card.querySelector('[data-open]')?.dataset.open;const p=products.find(p=>p.id===id);if(enabled&&p?.sellable&&p.variants.length){card.querySelector('.preview-price').textContent='From '+money(Math.min(...p.variants.map(v=>v.priceCents)));card.querySelector('.view-label').textContent='Choose your option';}}}
  new w.MutationObserver(decorateCards).observe(d.querySelector('#product-grid'),{childList:true});
  function renderBag(){
    version++;
    content.replaceChildren(el('p','Your lake-day essentials',{class:'eyebrow'}),el('h2','Your bag',{id:'cart-title'}));
    if(!enabled){content.append(el('p','Online ordering is not open yet. Browse both collections and save your favorites.'));return;}
    cart=cart.filter(i=>find(i.productId,i.variantId));persist();
    if(!cart.length){content.append(el('p','Your bag is taking a little shore leave. Choose an available design to get started.'));return;}
    const list=el('div',null,{class:'bag-items'});
    for(const item of cart){const {p,v}=find(item.productId,item.variantId);const row=el('div',null,{class:'bag-row'});const copy=el('div',null);copy.append(el('strong',p.name),el('p',`${v.name} · ${item.quantity} × ${money(v.priceCents)}`));const remove=el('button','Remove',{type:'button','aria-label':`Remove ${p.name}`});remove.addEventListener('click',()=>{cart=cart.filter(i=>i!==item);version++;persist();renderBag();});row.append(copy,remove);list.append(row);}
    if(paymentProvider==='paypal')content.append(el('p','LOTO Life merchandise is sold by Midwestboatparty LLC. PayPal or your card statement may show MIDWEST BOAT PARTY.',{class:'detail-note'}));
    content.append(list,el('p','Confirm your delivery address to see shipping. Final tax is shown in secure checkout. Items are printed on demand; deliveries may arrive separately.',{class:'detail-note'}));
    const form=el('form',null,{class:'shipping-form'});
    const fields=[['name','Full name','name'],['address1','Street address','shipping address-line1'],['address2','Apartment or suite (optional)','shipping address-line2'],['city','City','shipping address-level2'],['state_code','State (two-letter code)','shipping address-level1'],['zip','ZIP code','shipping postal-code']];
    for(const [name,title,auto] of fields){const label=el('label',title),input=el('input',null,{name,autocomplete:auto,maxlength:name==='state_code'?2:120});if(name!=='address2')input.required=true;if(name==='state_code'){input.pattern='[A-Za-z]{2}';input.style.textTransform='uppercase';}if(name==='zip')input.pattern='[0-9]{5}(-[0-9]{4})?';label.append(input);form.append(label);}
    form.append(el('p','United States delivery',{class:'detail-note'}));const submit=el('button','Get shipping quote',{type:'submit',class:'button button-forest'});form.append(submit);
    const result=el('div',null,{id:'quote-result',role:'status','aria-live':'polite'});let quote=null;
    form.addEventListener('input',()=>{version++;quote=null;result.replaceChildren();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!form.checkValidity()){form.reportValidity();return;}quote=null;result.replaceChildren();submit.disabled=true;submit.textContent='Checking delivery…';const revision=version;
      const recipient={country_code:'US'};for(const [name]of fields)recipient[name]=form.elements.namedItem(name).value.trim();recipient.state_code=recipient.state_code.toUpperCase();
      try{const q=await request('/api/quote',{items:cart.map(i=>({...i})),recipient});if(revision!==version)return;quote=q;
        result.append(el('p',`Items ${money(q.subtotalCents)} + ${q.shippingName} ${money(q.shippingCents)} = ${money(q.subtotalCents+q.shippingCents)} before tax.`),el('p',`Deliver to ${recipient.name}, ${recipient.address1}${recipient.address2?', '+recipient.address2:''}, ${recipient.city}, ${recipient.state_code} ${recipient.zip}.`,{class:'delivery-summary'}));
        const proceed=el('button',paymentProvider==='paypal'?'Continue to PayPal':'Continue to secure checkout',{type:'button',id:'proceed-checkout',class:'button button-forest'});
        proceed.addEventListener('click',async()=>{if(!quote||revision!==version)return;proceed.disabled=true;
          try{if(!saved('lotolife.order.'+q.id,q.token))throw Error('Session storage is needed to securely view your order. Enable it and try again.');const checkout=await request('/api/checkout',{quoteId:q.id});if(!quote||revision!==version||!dialog.open)return;if(!saved('lotolife.purchase.'+q.id,JSON.stringify(cart)))throw Error('Session storage is unavailable. Please try again.');const url=new URL(checkout.url);const validHost=paymentProvider==='paypal'?url.hostname===(paymentMode==='test'?'www.sandbox.paypal.com':'www.paypal.com')&&url.pathname==='/checkoutnow':url.hostname==='checkout.stripe.com';if(url.protocol!=='https:'||!validHost||url.username||url.password||url.port)throw Error('Checkout is unavailable. Please try again.');navigate(url.href);}catch(error){result.append(el('p',error.message,{role:'alert'}));proceed.disabled=false;}});
        result.append(proceed);
      }catch(error){if(revision===version)result.append(el('p',error.message||'Could not quote delivery. Please try again.',{role:'alert'}));}finally{submit.disabled=false;submit.textContent='Get shipping quote';}
    });
    content.append(form,result);
  }
  d.querySelector('#open-cart').addEventListener('click',()=>{renderBag();show();});
  if(api){try{const data=await request('/api/catalog');catalogLoaded=true;paymentProvider=data.paymentProvider==='paypal'?'paypal':'stripe';paymentMode=data.paymentMode==='live'?'live':'test';enabled=data.enabled===true;products=Array.isArray(data.products)?data.products:[];}catch{notify('Ordering is temporarily unavailable. You can still browse both collections.');}}
  try{const stored=JSON.parse(read('lotolife.cart.v1')||'[]');if(Array.isArray(stored)){let count=0;cart=stored.filter(i=>{if(!i||(catalogLoaded&&!find(i.productId,i.variantId))||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>20)return false;count+=i.quantity;return count<=20;});}}catch{/* Invalid browser storage starts a fresh bag. */}
  persist();
  decorateCards();
  if(enabled&&products.some(p=>p.sellable)){
    d.querySelector('#commerce-ordering-answer').textContent='Ordering is open for designs showing an available product option. Select your option, add it to your bag, and confirm delivery to see shipping and checkout. Other apparel, dealer gear and party packages remain previews.';
    d.querySelector('#commerce-footer-status').textContent='LOTO Life · Midwest Boat Party';
  }
  d.dispatchEvent(new w.CustomEvent('commerce-ready',{detail:{enabled,products}}));
  for(const slot of d.querySelectorAll('[data-purchase]'))purchase(slot.dataset.purchase);
  const orderId=new URL(w.location.href).searchParams.get('order');
  if(orderId&&api){
    content.replaceChildren(el('h2','Your order',{id:'cart-title'}));show();const token=read('lotolife.order.'+orderId);
    if(!token){content.append(el('p','Open your order from the browser session used for checkout, or contact the store for help.'));return;}
    async function refresh(){try{const s=await request('/api/orders/'+encodeURIComponent(orderId),undefined,token);content.replaceChildren(el('h2','Your order',{id:'cart-title'}));const copy={pending:'We’re checking your payment. Refresh in a moment.',paid:'Payment received. Your order is awaiting fulfillment review.',draft:'Payment received. Your order is being reviewed before printing.',review:'Your order needs our attention. Please contact the store for help.',submitted:'Your order is in production.',shipped:'Your order has shipped.',hold:'Your order is on hold with the printer. We are reviewing it.',partial:'Part of your order has shipped. The remaining items are being processed.',canceled:'Fulfillment has been stopped. Contact the store about cancellation or refund status.',expired:'This checkout expired without a completed payment.'};content.append(el('p',copy[s.state]||'Your order is being updated.'));if(['paid','draft','submitted','shipped','partial','hold'].includes(s.state)){const purchase=read('lotolife.purchase.'+orderId);if(purchase){if(purchase===JSON.stringify(cart)){cart=[];persist();}saved('lotolife.purchase.'+orderId,'');}}for(const shipment of s.shipments||[]){const line=el('p',`${shipment.carrier||'Shipment'} · ${shipment.tracking_number||'Tracking pending'}`);try{const u=new URL(shipment.tracking_url);if(u.protocol==='https:'){const a=el('a',' Track shipment',{href:u.href,target:'_blank',rel:'noopener noreferrer'});line.append(a);}}catch{/* Tracking can be pending. */}content.append(line);}const button=el('button','Refresh order status',{type:'button',class:'button button-forest'});button.addEventListener('click',refresh);content.append(button);}catch{content.append(el('p','Order status is temporarily unavailable. Please try again shortly.',{role:'alert'}));}}
    if(paymentProvider==='paypal'&&new URL(w.location.href).searchParams.get('paypal')==='complete'){try{await request('/api/paypal/complete',{orderId,token});}catch{notify('Payment confirmation is pending. Refresh order status shortly.');}}
    await refresh();
  }
}
if(typeof window!=='undefined')void initCommerce({window});

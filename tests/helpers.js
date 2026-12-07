import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function database() {
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8'));
  return {prepare(sql){const statement=args=>({bind(...values){return statement(values);},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});return statement([]);}};
}
export const printFiles=[{type:'default',id:7,hash:'approved-file-hash'}];
export const sellable=[{id:'test-tee',name:'Test Tee',brand:'mwbp',category:'tees',approved:true,artworkApproved:true,variants:[{id:'navy-m',name:'Navy / M',syncVariantId:123,catalogVariantId:456,printFiles,priceCents:2800,approved:true,available:true}]}];
export const recipient={name:'Test Buyer',address1:'123 Test St',city:'Chicago',state_code:'IL',country_code:'US',zip:'60601'};
export const input={items:[{productId:'test-tee',variantId:'navy-m',quantity:2}],recipient};
export function providers() {
  const records=new Map();const sessions=new Map();
  return {
    records,sessions, creates:0,
    async validateVariants(items){if(items.some(i=>i.syncVariantId!==123))throw Error('invalid mapping');},
    async shipping(){return {id:'STANDARD',name:'Standard',rateCents:600};},
    async createCheckout(order){const s={id:'cs_test_'+order.id,url:'https://checkout.stripe.com/c/pay/test',payment_status:'unpaid',status:'open',amount_subtotal:5600,amount_total:6200,total_details:{amount_shipping:600,amount_discount:0,amount_tax:0},currency:'usd',metadata:{order_id:order.id},livemode:false};sessions.set(s.id,s);return s;},
    async session(id){if(!sessions.has(id))throw Error('missing session');return sessions.get(id);},
    async findOrder(id){return records.get(id)||null;},
    async createDraft(order){this.creates++;const p={id:99,status:'draft',external_id:order.id,shipments:[]};records.set(order.id,p);return p;},
    async printfulOrder(id){return [...records.values()].find(o=>o.id===id);}
  };
}

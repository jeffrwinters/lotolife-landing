import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPreparedPrintfulProducts} from '../worker/product-import.ts';

test('operator product lookup reads only prepared products and returns mapping data without credentials or order data',async()=>{
 const calls=[];
 const result=await readPreparedPrintfulProducts({token:'private-token',storeId:'19194950',fetcher:async(url,options)=>{
  calls.push({url,options}); const id=Number(url.split('/').pop());
  return Response.json({code:200,result:{sync_product:{id,name:'Prepared product',thumbnail_url:'https://example.test/mockup.png',private_notes:'hidden'},sync_variants:[{id:123,variant_id:456,name:'Navy / M',retail_price:'28.00',currency:'USD',synced:true,is_ignored:false,availability_status:'active',customer_email:'private@example.test',files:[{id:789,type:'front',hash:'approved-hash',status:'ok',url:'https://example.test/print.png'},{id:790,type:'preview',hash:'preview-hash',status:'ok',preview_url:'https://example.test/preview.png'}]}],recipient:{name:'Private name'}}});
 }});
 assert.deepEqual(calls.map(c=>c.url),['https://api.printful.com/store/products/505176864','https://api.printful.com/store/products/505175217']);
 assert.equal(calls.every(c=>c.options.headers.Authorization==='Bearer private-token'&&c.options.headers['X-PF-Store-Id']==='19194950'),true);
 assert.equal(result.products[0].variants[0].syncVariantId,123);
 assert.equal(result.products[0].variants[0].catalogVariantId,456);
 assert.deepEqual(result.products[0].variants[0].printFiles,[{id:789,type:'front',hash:'approved-hash',status:'ok',url:'https://example.test/print.png'}]);
 assert.equal(result.products[0].variants[0].previewUrl,'https://example.test/preview.png');
 assert.equal(/private-token|customer_email|Private name|private_notes/.test(JSON.stringify(result)),false);
 assert.equal('approved' in result.products[0],false);
});

test('operator product lookup refuses missing configuration, provider errors and mismatched product IDs',async()=>{
 await assert.rejects(readPreparedPrintfulProducts({token:'',storeId:'19194950',fetcher:()=>{throw Error('must not fetch');}}),e=>e.status===503);
 for (const fetcher of [async()=>new Response('private upstream error',{status:401}),async()=>Response.json({code:200,result:{sync_product:{id:1},sync_variants:[]}})]) {
  await assert.rejects(readPreparedPrintfulProducts({token:'token',storeId:'19194950',fetcher}),e=>e.status===502&&!e.message.includes('private'));
 }
});

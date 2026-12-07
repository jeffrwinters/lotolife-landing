import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog, filterProducts, isSellable, publicCatalog} from '../shared/catalog.js';

test('brand, category and search combine without dropping the existing LOTO IDs', () => {
  assert.deepEqual(filterProducts(catalog, {brand:'lotolife', category:'tees', search:'last light'}).map(p=>p.id), ['last-light']);
  assert.equal(filterProducts(catalog, {brand:'mwbp', category:'tees', search:'heavyweight'}).length, 1);
  assert.equal(filterProducts(catalog, {brand:'mwbp', category:'hats', search:'heavyweight'}).length, 0);
  assert.ok(catalog.find(p=>p.id==='cove-club'));
  assert.ok(catalog.find(p=>p.id==='mwbp-heavyweight'));
});
test('unverified legacy records and concepts cannot be sold', () => {
  for (const p of catalog) assert.equal(isSellable(p), false);
  const valid = {approved:true, artworkApproved:true, id:'ready', variants:[{id:'v1',syncVariantId:123,catalogVariantId:456,printFiles:[{type:'default',id:7,hash:'approved-file-hash'}],priceCents:2800,approved:true,available:true}]};
  assert.equal(isSellable(valid), true);
  for (const patch of [{approved:false},{artworkApproved:false},{variants:[]},{variants:[{...valid.variants[0],priceCents:0}]},{variants:[{...valid.variants[0],syncVariantId:null}]}]) assert.equal(isSellable({...valid,...patch}),false);
  assert.equal(isSellable({...valid,variants:[{...valid.variants[0],printFiles:[]}]}),false);
});
test('public catalog hides fulfillment identifiers and internal approval notes', () => {
  const result=publicCatalog([{...catalog[0], internalNote:'private',variants:[{id:'v',syncVariantId:999,priceCents:2500,approved:true,available:true}]}]);
  assert.equal(JSON.stringify(result).includes('syncVariantId'),false);
  assert.equal(JSON.stringify(result).includes('private'),false);
  assert.equal(result[0].sellable,false);
});

test('prepared launch products use actual mockups and approved prices while remaining closed to payment',()=>{
 const tee=catalog.find(p=>p.id==='mwbp-heavyweight'),tank=catalog.find(p=>p.id==='loto-classic-racerback');
 assert.deepEqual(tee.colors,['black','printful-navy']);assert.equal(tee.priceLabel,'$28–$30');
 assert.equal(tee.mockups.black,'assets/products/mwbp-heavyweight-black.png');
 assert.equal(tank.brand,'lotolife');assert.deepEqual(tank.sizes,['XS','S','M','L','XL']);
 assert.equal(tank.priceLabel,'$32');assert.equal(tank.mockups.royal,'assets/products/loto-classic-racerback-royal.png');
 assert.equal(isSellable(tee),false);assert.equal(isSellable(tank),false);
});

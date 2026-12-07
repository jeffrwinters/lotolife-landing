import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {buildPublicTestStorefront} from '../tools/build-public-test-storefront.mjs';

test('public sandbox artifact preserves domain, labels test payments and excludes private backend files',async()=>{
 const output=await buildPublicTestStorefront();
 const files=await fs.readdir(output,{recursive:true});
 const html=await fs.readFile(path.join(output,'index.html'),'utf8');
 assert.equal((await fs.readFile(path.join(output,'CNAME'),'utf8')).trim(),'lotolife.us');
 assert.ok(html.includes('TEST MODE · Sandbox payments only. No real charges. Orders are not released for fulfillment.'));
 assert.ok(html.includes('name="commerce-api" content="https://lotolife-commerce-staging.jeff-r-winters.workers.dev"'));
 assert.ok(html.includes('noindex, nofollow'));
 assert.ok(files.includes(path.join('assets','products','mwbp-heavyweight-black.png')));
 assert.equal(files.some(f=>/\.dev\.vars|\.env|worker|catalog-overrides|launch-products|node_modules|superpowers/i.test(f)),false);
});

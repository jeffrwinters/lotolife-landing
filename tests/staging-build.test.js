import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {buildStagingStorefront} from '../tools/build-staging-storefront.mjs';

test('staging build includes product imagery and API configuration without publishing backend files or secrets',async()=>{
 const source=await fs.readFile('index.html','utf8');
 const output=await buildStagingStorefront();
 const files=await fs.readdir(output,{recursive:true});
 assert.ok(files.includes(path.join('assets','products','mwbp-heavyweight-black.png')));
 assert.ok(files.includes(path.join('shared','catalog.js')));
 assert.equal(files.some(f=>/\.dev\.vars|\.env|worker|catalog-overrides|launch-products|printful-products|node_modules/i.test(f)),false);
 const html=await fs.readFile(path.join(output,'index.html'),'utf8');
 assert.ok(html.includes('name="commerce-api" content="https://lotolife-commerce-staging.jeff-r-winters.workers.dev"'));
 assert.equal(await fs.readFile('index.html','utf8'),source);
});

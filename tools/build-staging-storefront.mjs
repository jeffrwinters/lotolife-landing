import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root=path.resolve(import.meta.dirname,'..');
const stagingOrigin='https://lotolife-commerce-staging.jeff-r-winters.workers.dev';
const publicFiles=['index.html','app.js','commerce.js','styles.css','commerce.css','gear-catalog.js','favicon.svg','shared/catalog.js'];

export async function buildStagingStorefront({publicTest=false}={}){
 const distRoot=path.resolve(root,'dist'),outputName=publicTest?'public-test':'storefront',output=path.resolve(distRoot,outputName);
 if(path.relative(distRoot,output)!==outputName)throw Error('Unexpected staging output directory');
 await fs.rm(output,{recursive:true,force:true});
 await fs.mkdir(output,{recursive:true});
 for(const name of publicFiles){
  await fs.mkdir(path.dirname(path.join(output,name)),{recursive:true});
  await fs.copyFile(path.join(root,name),path.join(output,name));
 }
 async function images(relative){
  for(const entry of await fs.readdir(path.join(root,relative),{withFileTypes:true})){
   if(entry.name.startsWith('.')||entry.isSymbolicLink())continue;
   const name=path.join(relative,entry.name);
   if(entry.isDirectory())await images(name);
   else if(entry.isFile()&&/\.(png|jpe?g|webp|svg)$/i.test(entry.name)){
    await fs.mkdir(path.dirname(path.join(output,name)),{recursive:true});
    await fs.copyFile(path.join(root,name),path.join(output,name));
   }
  }
 }
 await images('assets');
 const htmlPath=path.join(output,'index.html');let html=await fs.readFile(htmlPath,'utf8');
 if(!html.includes('name="commerce-api" content=""'))throw Error('Expected unconfigured source API origin');
 html=html.replace('name="commerce-api" content=""','name="commerce-api" content="'+stagingOrigin+'"').replace('<head>','<head>\n<meta name="robots" content="noindex, nofollow">').replace('<body>','<body>\n<div class="announcement" role="status">STAGING · Test payments only. Orders are not released for fulfillment.</div>');
 if(publicTest){
  html=html.replace('STAGING · Test payments only. Orders are not released for fulfillment.','TEST MODE · Sandbox payments only. No real charges. Orders are not released for fulfillment.');
  await fs.copyFile(path.join(root,'CNAME'),path.join(output,'CNAME'));
  await fs.writeFile(path.join(output,'.nojekyll'),'');
 }
 await fs.writeFile(htmlPath,html);
 await fs.writeFile(path.join(output,'robots.txt'),'User-agent: *\nDisallow: /\n');
 await fs.writeFile(path.join(output,'_headers'),'/*\n  X-Robots-Tag: noindex, nofollow\n');
 return output;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 console.log('Built staging storefront: '+await buildStagingStorefront());
}

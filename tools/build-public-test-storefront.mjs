import {pathToFileURL} from 'node:url';
import {buildStagingStorefront} from './build-staging-storefront.mjs';
export async function buildPublicTestStorefront(){return buildStagingStorefront({publicTest:true});}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log('Built public test storefront: '+await buildPublicTestStorefront());

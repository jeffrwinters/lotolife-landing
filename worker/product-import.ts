import prepared from '../commerce/launch-products.json' with {type:'json'};
import {boundedText} from './request.ts';
import {HttpError} from './types.ts';

type FileRecord={id:number;type:string;hash:string;status:string;url?:string;preview_url?:string};
type SyncVariant={id:number;variant_id:number;name:string;retail_price:string;currency:string;synced:boolean;is_ignored:boolean;availability_status:string;files?:FileRecord[]};
type ProductResponse={code:number;result?:{sync_product:{id:number;name:string;thumbnail_url?:string};sync_variants:SyncVariant[]}};

/** Read only the prepared launch products. This lookup never approves or activates them. */
export async function readPreparedPrintfulProducts({token,storeId,fetcher=fetch}:{token:string;storeId:string;fetcher?:typeof fetch}){
 if(!token||storeId!==String(prepared.printfulStoreId))throw new HttpError(503,'Product lookup is not configured');
 const products=await Promise.all(prepared.products.map(async p=>{
  try {
   const response=await fetcher('https://api.printful.com/store/products/'+p.printfulProductId,{headers:{Authorization:'Bearer '+token,'X-PF-Store-Id':storeId},signal:AbortSignal.timeout(10000)});
   if(!response.ok){await response.body?.cancel();throw new Error('Provider error');}
   const data=JSON.parse(await boundedText(response,1024*1024)) as ProductResponse;
   const result=data.result;
   if(data.code!==200||result?.sync_product?.id!==p.printfulProductId||!Array.isArray(result.sync_variants))throw new Error('Invalid product');
   return {id:p.id,productId:result.sync_product.id,name:result.sync_product.name,thumbnailUrl:result.sync_product.thumbnail_url,variants:result.sync_variants.map(v=>({syncVariantId:v.id,catalogVariantId:v.variant_id,name:v.name,retailPrice:v.retail_price,currency:v.currency,synced:v.synced,ignored:v.is_ignored,availability:v.availability_status,printFiles:(v.files||[]).filter(f=>f.type!=='preview').map(f=>({id:f.id,type:f.type,hash:f.hash,status:f.status,url:f.url})),previewUrl:v.files?.find(f=>f.type==='preview')?.preview_url}))};
  }catch{throw new HttpError(502,'Printful product lookup is temporarily unavailable');}
 }));
 return {products};
}

import {catalog} from '../shared/catalog.js';
import overrides from '../commerce/catalog-overrides.json' with {type:'json'};
import type {Product} from './types.ts';
export function loadCatalog():Product[]{
 const updates=overrides as Partial<Product>[];
 if(updates.some(p=>!catalog.some(base=>base.id===p.id)))throw new Error('Unknown catalog override');
 return catalog.map(p=>({...p,...updates.find(v=>v.id===p.id),id:p.id,brand:p.brand})) as Product[];
}

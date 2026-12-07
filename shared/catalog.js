const loto = [
  { id:'cove-club', name:'The Cove Club Tee', category:'tees', type:'Graphic tee', shape:'tee', art:'cove', tag:'The lake uniform', description:'A little cove-club energy. No membership required.', detail:'A sun-faded lake graphic, a familiar shoreline, and a reminder to take the long way back. This original design puts the lake state of mind front and center.', colors:['natural','pine','clay'] },
  { id:'last-light', name:'The Last Light Tee', category:'tees', type:'Graphic tee', shape:'tee', art:'sunset', tag:'One more sunset', description:'For the days you wish would last a little longer.', detail:'Inspired by the last warm light on the water. A bold, retro sun-and-waves graphic in a mellow palette, made for a future everyday favorite.', colors:['navy','natural','pine'] },
  { id:'dockside', name:'The Dockside Cap', category:'hats', type:'Cap concept', shape:'cap', art:'badge', tag:'Dock to downtown', description:'Lake state. Anywhere you go.', detail:'An understated LOTO Life badge on a classic cap silhouette. A low-key design direction for dock mornings and days away from the water.', colors:['oatmeal','pine','navy'] },
  { id:'cove-crew', name:'The Afterglow Crew', category:'layers', type:'Crewneck concept', shape:'crew', art:'wordmark', tag:'After the sun goes down', description:'The lake-day feeling doesn’t end at sunset.', detail:'A simple, collegiate-inspired LOTO Life wordmark. We’re exploring a relaxed crewneck direction for cool mornings and the ride back to the dock.', colors:['oatmeal','navy','pine'] },
  { id:'long-way-home', name:'The Long Way Home', category:'layers', type:'Long-sleeve concept', shape:'longsleeve', art:'cove', tag:'Take the scenic route', description:'A graphic for the one-more-cove crowd.', detail:'The Cove Club graphic, imagined on a long-sleeve silhouette. An easy layer concept that carries the lake-day spirit into the rest of the week.', colors:['mist','natural','navy'] },
  { id:'shore-leave', name:'The Shore Leave Cap', category:'hats', type:'Cap concept', shape:'cap', art:'sunset', tag:'Off the clock', description:'Less hurry. More lake.', detail:'A warm sunset patch and a decidedly off-duty mood. This cap concept pairs our original sun-and-water artwork with a simple everyday shape.', colors:['pine','clay','oatmeal'] }
];
const mwbp = [
  {id:'mwbp-heavyweight',name:'MWBP Heavyweight Tee',category:'tees',type:'Graphic tee',shape:'tee',art:'mwbp',tag:'Midwest Boat Party',description:'The boating community, on your everyday tee.',detail:'A returning heavyweight tee from our legacy assortment. Final garment options and print placement will be confirmed before ordering opens.',colors:['navy','pine'],legacyProductId:244458731},
  {id:'mwbp-racerback',name:'MWBP Racerback Tank',category:'tees',type:'Tank preview',shape:'tee',art:'mwbp',tag:'Midwest Boat Party',description:'For the crew that stays out one more hour.',detail:'A returning racerback tank. The illustration shows the brand direction, not the final cut, print or garment.',colors:['navy','pine'],legacyProductId:244438767},
  {id:'mwbp-cap',name:'MWBP Low Profile Cap',category:'hats',type:'Cap preview',shape:'cap',art:'mwbp',tag:'Midwest Boat Party',description:'Your boating community goes wherever you do.',detail:'A low profile cap from the legacy assortment. Embroidery, fit and available colors need verification.',colors:['navy','pine'],legacyProductId:244409837},
  {id:'mwbp-hoodie',name:'MWBP Hoodie',category:'layers',type:'Hoodie preview',shape:'crew',art:'mwbp',tag:'Midwest Boat Party',description:'A little warmth for the ride back.',detail:'A hoodie from the legacy assortment. The silhouette is illustrative; production garment and decoration will be confirmed.',colors:['navy','pine']}
];
export const catalog=[...loto.map(p=>({...p,brand:'lotolife'})),...mwbp.map(p=>({...p,brand:'mwbp'}))].map(p=>({...p,approved:false,artworkApproved:false,variants:[]}));
export function isSellable(p) {
  return p.approved===true && p.artworkApproved===true && !p.fulfillmentBlocked && p.variants?.some(v=>v.approved===true && v.available===true && Number.isSafeInteger(v.syncVariantId) && v.syncVariantId>0 && Number.isSafeInteger(v.catalogVariantId)&&v.catalogVariantId>0&&v.printFiles?.length>0&&v.printFiles.every(f=>typeof f.type==='string'&&f.type!=='preview'&&Number.isSafeInteger(f.id)&&f.id>0&&typeof f.hash==='string'&&f.hash.length>0)&&Number.isSafeInteger(v.priceCents) && v.priceCents>0)===true;
}
export function filterProducts(products,{brand='all',category='all',search=''}={}) {
  const term=search.trim().toLowerCase();
  return products.filter(p=>(brand==='all'||p.brand===brand)&&(category==='all'||p.category===category)&&`${p.name} ${p.description} ${p.type} ${p.brand==='mwbp'?'Midwest Boat Party':'LOTO Life'}`.toLowerCase().includes(term));
}
/** @param {import('../worker/types.ts').Product[]} products */
export function publicCatalog(products) {
  return products.map(p=>({id:p.id,name:p.name,brand:p.brand,category:p.category,sellable:isSellable(p),variants:(p.variants||[]).filter(v=>v.approved&&v.available).map(v=>({id:v.id,name:v.name,priceCents:v.priceCents}))}));
}

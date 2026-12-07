import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const publicFiles=new Set(['index.html','app.js','commerce.js','styles.css','commerce.css','gear-catalog.js','favicon.svg','robots.txt','sitemap.xml','shared/catalog.js']);
http.createServer(async(req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,'')||'index.html';
  const allowed=publicFiles.has(name)||(/^assets\/(?:products\/)?[a-zA-Z0-9._-]+$/.test(name));
  if(!allowed){res.writeHead(404).end();return;}
  try{const data=await fs.readFile(path.join(root,name));const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'}[path.extname(name)]||'text/plain';res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(data);}catch{res.writeHead(404).end();}
}).listen(4179,'127.0.0.1',()=>console.log('LOTO preview: http://127.0.0.1:4179'));

import type {Order,Store} from './types.ts';
export class D1Store implements Store {
  db:D1Database;
  constructor(db:D1Database){this.db=db;}
  async insert(o:Order){await this.db.prepare('INSERT INTO orders(id,state,created_at,payload) VALUES(?,?,?,?)').bind(o.id,o.state,o.createdAt,JSON.stringify(o)).run();}
  async get(id:string){const r=await this.db.prepare('SELECT payload FROM orders WHERE id=?').bind(id).first<{payload:string}>();return r?JSON.parse(r.payload) as Order:null;}
  async bySession(id:string){const r=await this.db.prepare('SELECT payload FROM orders WHERE session_id=?').bind(id).first<{payload:string}>();return r?JSON.parse(r.payload) as Order:null;}
  async save(o:Order){await this.db.prepare('UPDATE orders SET state=?,session_id=?,payload=? WHERE id=?').bind(o.state,o.sessionId||null,JSON.stringify(o),o.id).run();}
  async claim(id:string,now:number){const r=await this.db.prepare('UPDATE orders SET lease_until=? WHERE id=? AND lease_until<?').bind(now+120000,id,now).run();return r.meta.changes===1;}
  async release(id:string){await this.db.prepare('UPDATE orders SET lease_until=0 WHERE id=?').bind(id).run();}
  async candidates(now=Date.now()){await this.db.prepare('DELETE FROM rate_limits WHERE window<?').bind(Math.floor(Date.now()/60000)-1440).run();const r=await this.db.prepare("SELECT payload FROM orders WHERE state IN ('pending','paid','draft','submitted','hold','partial') AND COALESCE(json_extract(payload,'$.retryAfter'),0)<=? ORDER BY COALESCE(json_extract(payload,'$.lastCheckedAt'),created_at) LIMIT 50").bind(now).all<{payload:string}>();return r.results.map(x=>JSON.parse(x.payload) as Order);}
  async attention(){const r=await this.db.prepare("SELECT payload FROM orders WHERE state IN ('review','paid','draft','hold') ORDER BY created_at DESC LIMIT 100").all<{payload:string}>();return r.results.map(x=>JSON.parse(x.payload) as Order);}
  async rateLimit(key:string,now:number,max:number){const window=Math.floor(now/60000);const r=await this.db.prepare('INSERT INTO rate_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count').bind(key,window).first<{count:number}>();return !!r&&r.count<=max;}
}

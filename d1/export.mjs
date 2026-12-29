// Run with node --env-file=web/.env.local d1/export.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert(key && url === "https://xbiofbyfhpjpawimtmau.supabase.co");
const headers = { apikey:key, Authorization:"Bearer "+key, Prefer:"count=exact" };
async function get(path) {
  const r = await fetch(url+path,{headers,redirect:"error"});
  if(!r.ok) throw Error(path+" "+r.status);
  return [await r.json(),r.headers];
}
const dir = join(homedir(),".atlas-backups",new Date().toISOString().replaceAll(":","-"));
mkdirSync(dir,{recursive:true,mode:0o700});
console.log(dir);
const save = (name,data)=>writeFileSync(join(dir,name),JSON.stringify(data),{mode:0o600,flag:"wx"});
const [schema] = await get("/rest/v1/");
console.log("Tables", Object.keys(schema.definitions));
save("schema.json",schema);
const users=[];
for(let page=1;;page++){
  const [{users:batch},h]=await get("/auth/v1/admin/users?page="+page+"&per_page=100");
  users.push(...batch);
  if(batch.length<100){
    if(h.has("x-total-count")) assert.equal(users.length,Number(h.get("x-total-count")));
    break;
  }
}
for (const u of users) {
  const [detail]=await get("/auth/v1/admin/users/"+u.id);
  assert.equal(detail.id,u.id);
  u.identities=detail.identities;
}
save("auth.json",users);
console.log("Users",users.length,users.map(u=>u.identities?.map(i=>i.provider)));
const tables={};
for (const [table,pk] of Object.entries({allowed_emails:"email",trips:"id",messages:"id",trip_budgets:"trip_id",user_profiles:"user_id"})) {
  const rows=tables[table]=[];
  do {
    const [batch,h]=await get("/rest/v1/"+table+"?select=*&order="+pk+"&limit=100&offset="+rows.length);
    const total=Number(h.get("content-range")?.split("/")[1]);
    rows.push(...batch);
    if(rows.length===total) break;
    assert(batch.length && rows.length<total);
  } while(true);
  assert.equal(new Set(rows.map(r=>r[pk])).size,rows.length);
  save(table+".json",rows);
  console.log(table,rows.length,Math.max(0,...rows.map(r=>Buffer.byteLength(JSON.stringify(r)))),Object.keys(rows[0]??{}).join(","));
}
console.log("Saved",tables.trips.filter(t=>t.is_saved).length,"shared",tables.trips.filter(t=>t.share_token).length);
const [buckets]=await get("/storage/v1/bucket");
console.log("Storage buckets",buckets.length);
assert.equal(buckets.length,0);
assert.deepEqual(Object.keys(schema.definitions).sort(), Object.keys(tables).sort());

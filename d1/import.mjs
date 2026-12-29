// From d1/ with wrangler on PATH. Insert-only into an empty database, then compare every field.
import {execFileSync} from "node:child_process";
import {readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {isDeepStrictEqual} from "node:util";
const [dir,mode]=process.argv.slice(2);
const read=name=>JSON.parse(readFileSync(join(dir,name+".json")));
const tables={users:read("auth").map(u=>{
  const identity=u.identities.find(i=>i.provider==="google")?.identity_data;
  assert(u.email_confirmed_at && identity?.sub && identity.email===u.email && !u.banned_until);
  return {id:u.id,email:u.email,google_sub:identity.sub};
})};
for(const table of ["allowed_emails","trips","messages","trip_budgets","user_profiles"]) tables[table]=read(table);
function encode(v){
  if(typeof v==="boolean")return Number(v);
  return v!==null && typeof v==="object"?JSON.stringify(v):v;
}
const literal=v=>v===null?"NULL":typeof v==="number"?String(v):"'"+v.replaceAll("'","''")+"'";
const sql=[readFileSync("schema.sql","utf8")];
for(const [table,rows] of Object.entries(tables)){
  for(const row of rows){
    const keys=Object.keys(row);
    assert(keys.every(k=>/^[a-z_]+$/.test(k)));
    const stmt="INSERT INTO "+table+" ("+keys.join(",")+") VALUES ("+Object.values(row).map(v=>literal(encode(v))).join(",")+");";
    assert(Buffer.byteLength(stmt)<100000);
    sql.push(stmt);
  }
}
function run(...args){
  const result=execFileSync("wrangler",["d1","execute","atlas","--remote","--json",...args],{maxBuffer:50_000_000,stdio:["ignore","pipe","pipe"]});
  if (!args.includes("--file")) return JSON.parse(result);
}
if(mode==="--import"){
  const file=join(dir,"atlas.sql");
  writeFileSync(file,sql.join("\n"),{mode:0o600,flag:"wx"});
  run("--file",file,"--yes");
}
for(const [table,rows] of Object.entries(tables)){
  const [result]=run("--command","SELECT * FROM "+table);
  const actual=result.results;
  assert.equal(actual.length,rows.length,table);
  const pk={user_profiles:"user_id",allowed_emails:"email",trip_budgets:"trip_id"}[table]??"id";
  for(const row of rows){
    const match=actual.find(r=>r[pk]===row[pk]);
    assert(match,table);
    assert.deepEqual(Object.keys(match).sort(),Object.keys(row).sort());
    for(const [key,v] of Object.entries(row)){
      assert(isDeepStrictEqual(match[key],encode(v)),table+" mismatch: "+key);
    }
  }
  console.log(table,rows.length,"verified");
}
assert.equal(run("--command","PRAGMA foreign_key_check")[0].results.length,0);

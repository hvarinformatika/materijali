import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import worker from "../worker.mjs";
const local=new DatabaseSync(":memory:");local.exec(readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
const fake={
 withSession(){return this;},
 prepare(sql){return{bind(...params){
  const stmt=local.prepare(sql);
  return {first:async()=>stmt.get(...params),run:()=>/^SELECT\b/i.test(sql)?{results:stmt.all(...params),meta:{changes:0}}:{results:[],meta:{changes:stmt.run(...params).changes}}};
 }};},
 async batch(stmts){local.exec("BEGIN");try{let r=stmts.map(s=>s.run());local.exec("COMMIT");return r;}catch(e){local.exec("ROLLBACK");throw e;}}
};
const env={DB:fake,PORTAL_SECRET:"test only",PORTAL_TEACHER_KEY:"teacher test only"};
async function call(route,body,token){
 const headers={"Content-Type":"application/json","CF-Connecting-IP":"198.51.100.20"};
 if(token)headers.Authorization="Bearer "+token;
 const r=await worker.fetch(new Request("https://example.test/api/"+route,{headers,method:body===undefined?"GET":"POST",body:body===undefined?undefined:JSON.stringify(body)}),env);
 return {status:r.status,...await r.json()};
}
let teacher=(await call("teacher/login",{key:env.PORTAL_TEACHER_KEY})).token;
assert.equal((await call("teacher/roster")).status,401);
const group="5.a", code=(await call("teacher/invite",{group},teacher)).code;
const concurrent=await Promise.all([
 call("register",{group,first:"Ivana",last:"Katić",code}),
 call("register",{group,first:"Luka",last:"Babić",code})
]);
assert.deepEqual(concurrent.map(x=>x.status).sort(),[201,401]);const old=concurrent.find(x=>x.status===201).pin;
assert.equal((await call("login",{group,pin:old})).status,403);
assert.equal((await call("teacher/window",{group,open:true},teacher)).status,200);
const a=await call("login",{group,pin:old});assert.equal(a.status,200);
const work={i:3,step:0,score:20,attempts:1,results:{0:10,1:0,2:10}};
assert.equal((await call("state",{rev:0,work},a.token)).rev,1);
const b=await call("login",{group,pin:old});assert.deepEqual(b.work,work);
assert.equal((await call("state",{rev:0,work},b.token)).status,409);
const row=(await call("teacher/roster",undefined,teacher)).accounts[0];
const [first,last]=row.name.split(" ");
assert.equal((await call("request-reset",{group,first,last})).status,200);
assert.equal((await call("teacher/roster",undefined,teacher)).accounts[0].requested,true);
assert.equal((await call("teacher/reset",{group,id:row.id},a.token)).status,401);
const n=await call("teacher/reset",{group,id:row.id},teacher);assert.notEqual(n.pin,old);
assert.equal((await call("state",undefined,b.token)).status,401);
assert.equal((await call("login",{group,pin:old})).status,401);
const c=await call("login",{group,pin:n.pin});assert.deepEqual(c.work,work);
await call("teacher/window",{group,open:false},teacher);
assert.equal((await call("state",undefined,c.token)).status,401);
console.log("PASS: Worker routes, SQLite transaction fence, one-use registration, progress across sessions, reset, invalidation and class closure.");

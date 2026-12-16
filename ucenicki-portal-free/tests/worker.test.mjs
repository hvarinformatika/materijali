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
const roster=(await call("teacher/roster",undefined,teacher));
const link=roster.links[group];
assert.match(link,/^[a-f0-9]{64}$/);
assert.equal((await call("class-link",{group,link:"0".repeat(64)})).status,403);
const roster2=(await call("class-link",{group,link})).students;
assert.equal(roster2.length,1);assert.match(roster2[0].label,/^(Ivana K\.|Luka B\.)$/);
assert.equal("name" in roster2[0],false);
const student=roster2[0].id;
const dupCode=(await call("teacher/invite",{group},teacher)).code;
const a1=roster2[0].label.startsWith("Ivana")?["Ivana","Kovač"]:["Luka","Barić"];
const duplicate=await call("register",{group,first:a1[0],last:a1[1],code:dupCode});
assert.equal(duplicate.status,201);
const labels=(await call("class-link",{group,link})).students;
assert.equal(new Set(labels.map(x=>x.label)).size,2);
assert.ok(labels.every(x=>/\. \([12]\)$/.test(x.label)));
const wrongStudent=labels.find(x=>x.id!==student).id;
assert.equal((await call("login",{group,pin:old,student:wrongStudent,link})).status,401);
const a=await call("login",{group,pin:old,student,link});assert.equal(a.status,200);
const work={i:3,step:0,score:20,attempts:1,results:{0:10,1:0,2:10}};
assert.equal((await call("state",{rev:0,work},a.token)).rev,1);
const b=await call("login",{group,pin:old});assert.deepEqual(b.work,work);
assert.equal((await call("state",{rev:0,work},b.token)).status,409);
const row=(await call("teacher/roster",undefined,teacher)).accounts.find(x=>x.id===student);
const [first,last]=row.name.split(" ");
assert.equal((await call("request-reset",{group,first,last})).status,200);
assert.equal((await call("teacher/roster",undefined,teacher)).accounts.find(x=>x.id===student).requested,true);
assert.equal((await call("teacher/reset",{group,id:row.id},a.token)).status,401);
const n=await call("teacher/reset",{group,id:row.id},teacher);assert.notEqual(n.pin,old);
assert.equal((await call("state",undefined,b.token)).status,401);
assert.equal((await call("login",{group,pin:old})).status,401);
const c=await call("login",{group,pin:n.pin});assert.deepEqual(c.work,work);
await call("teacher/window",{group,open:false},teacher);
assert.equal((await call("state",undefined,c.token)).status,401);
assert.equal((await call("class-link",{group,link})).status,403);
await call("teacher/window",{group,open:true},teacher);
assert.equal((await call("class-link",{group,link})).status,403);
const fresh=(await call("teacher/roster",undefined,teacher)).links[group];
assert.notEqual(fresh,link);
assert.equal((await call("login",{group,student,link:fresh,pin:n.pin})).work.score,20);
console.log("PASS: Worker routes, SQLite transaction fence, one-use registration, progress across sessions, reset, invalidation and class closure.");

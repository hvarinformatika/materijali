"use strict";
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const cells=new Map();
const makeRef=(id,key)=>({id,key,get:async()=>snap(key,id),delete:async()=>cells.delete(key),set:async(d,o)=>set(key,d,o)});
const snap=(key,id)=>({id,data:()=>{const x=structuredClone(cells.get(key));if(x?.expiresAt instanceof Date){const millis=x.expiresAt.getTime();x.expiresAt={toMillis:()=>millis};}return x;}});
const set=(key,d,o)=>{cells.set(key,structuredClone(o?.merge?{...cells.get(key),...d}:d));};
const db={collection:name=>({doc:id=>makeRef(id,name+"/"+id)}),getAll:async(...refs)=>Promise.all(refs.map(r=>r.get())),
 runTransaction:async(fn)=>{const ops=[],out=await fn({get:r=>r.get(),getAll:(...r)=>db.getAll(...r),set:(r,d,o)=>ops.push(()=>set(r.key,d,o)),delete:r=>ops.push(()=>cells.delete(r.key))});ops.forEach(f=>f());return out;}};
const box={exports:{},Buffer,require:(n)=>({
 "firebase-functions/v2/https":{onRequest:(_options,handler)=>handler},
 "firebase-functions/params":{defineSecret:name=>({value:()=>name==="PORTAL_SECRET"?"fake-secret-for-test":"fake-teacher-for-test"})},
 "firebase-admin/app":{initializeApp(){}},
 "firebase-admin/firestore":{getFirestore:()=>db},
})[n]||require(n)};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../functions/index.js"),"utf8"),box);
async function call(route,body,token){
 let status=200,json;
 const req={path:"/api/"+route,method:body===undefined?"GET":"POST",ip:"198.51.100.42",body,
  get:n=>n==="authorization"&&token?"Bearer "+token:undefined,is:n=>n==="application/json"};
 const res={set(){return this;},status(s){status=s;return this;},json(x){json=x;return this;}};
 await box.exports.portalApi(req,res);return {status,...json};
}
(async()=>{
 assert.equal((await call("teacher/roster")).status,401);
 let t=(await call("teacher/login",{key:"fake-teacher-for-test"})).token;
 let group="5.a";
 let code=(await call("teacher/invite",{group},t)).code;
 assert.equal((await call("register",{group,first:"ivana",last:"Katić",code})).status,400);
 let p=await call("register",{group,first:"Ivana",last:"Katić",code});
 assert.equal(p.status,201);assert.match(p.pin,/^\d{4}$/);
 assert.equal((await call("register",{group,first:"Luka",last:"Babić",code})).status,401);
 assert.equal((await call("login",{group,pin:p.pin})).status,403);
 assert.equal((await call("teacher/window",{group,open:true},t)).status,200);
 let a=await call("login",{group,pin:p.pin});assert.equal(a.name,"Ivana Katić");
 const work={i:3,step:0,score:20,attempts:1,results:{0:10,1:0,2:10}};
 assert.equal((await call("state",{rev:0,work},a.token)).rev,1);
 let b=await call("login",{group,pin:p.pin});assert.deepEqual(JSON.parse(JSON.stringify(b.work)),work);
 assert.equal((await call("state",{rev:0,work},b.token)).status,409);
 assert.equal((await call("request-reset",{group,first:"Ivana",last:"Katić"})).status,200);
 const row=(await call("teacher/roster",undefined,t)).accounts[0];assert.equal(row.requested,true);
 assert.equal((await call("teacher/reset",{group,id:row.id},a.token)).status,401);
 const n=await call("teacher/reset",{group,id:row.id},t);assert.notEqual(n.pin,p.pin);
 assert.equal((await call("state",undefined,b.token)).status,401);
 assert.equal((await call("login",{group,pin:p.pin})).status,401);
 const c=await call("login",{group,pin:n.pin});assert.equal(c.work.score,20);
 await call("teacher/window",{group,open:false},t);
 assert.equal((await call("state",undefined,c.token)).status,401);
 console.log("PASS: registration, single-use invite, class window, recovery approval, rejection of old sessions, progress preservation and revision conflicts.");
})().catch(err=>{console.error(err);process.exitCode=1;});

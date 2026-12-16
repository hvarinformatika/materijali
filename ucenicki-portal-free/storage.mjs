import { randomUUID } from "node:crypto";

// D1 batches are atomic. Mutations first acquire a version fence in SQL;
// a concurrent winner changes that fence, so a stale batch cannot write.
export function makeDb(bound){
 const sql=bound.withSession("first-primary");
 const query=(q,...args)=>sql.prepare(q).bind(...args);
 const view=(r,row)=>{
  const data=row?JSON.parse(row.value):undefined;
  if(typeof data?.expiresAt==="string"){
   const ms=Date.parse(data.expiresAt);data.expiresAt={toMillis:()=>ms};
  }
  return {id:r.id,data:()=>data};
 };
 const select=r=>query("SELECT value FROM portal_data WHERE key=?",r.key);
 const get=async r=>view(r,await select(r).first());
 const getAll=async (...refs)=>{
  if(!refs.length)return [];
  const out=await sql.batch(refs.map(select));
  return refs.map((r,j)=>view(r,out[j].results[0]));
 };
 function merge(a,b){return {...a,...b};}
 async function runTransaction(fn){
  for(let tries=0;tries<8;tries++){
   const stamp=await query("SELECT version FROM portal_guard WHERE id=1").first();
   if(!stamp)throw Error("Database schema not initialized");
   const ops=[];
   const result=await fn({get,getAll,set:(r,data,opt)=>ops.push({r,data,opt}),delete:r=>ops.push({r})});
   if(!ops.length)return result;
   const next=randomUUID(), writes=[];
   for(const {r,data,opt} of ops){
    if(data===undefined){
     writes.push(query("DELETE FROM portal_data WHERE key=? AND (SELECT version FROM portal_guard WHERE id=1)=?",r.key,next));
    }else{
     const value=opt?.merge?merge((await get(r)).data(),data):data;
     writes.push(query("INSERT INTO portal_data(key,value) SELECT ?,? WHERE (SELECT version FROM portal_guard WHERE id=1)=? ON CONFLICT(key) DO UPDATE SET value=excluded.value",r.key,JSON.stringify(value),next));
    }
   }
   const done=await sql.batch([query("UPDATE portal_guard SET version=? WHERE id=1 AND version=?",next,stamp.version),...writes]);
   if(done[0].meta.changes===1)return result;
  }
  throw Object.assign(new Error("Poslužitelj sprema druge odgovore. Pokušaj opet za trenutak."),{code:503});
 }
 return {getAll,runTransaction,collection:name=>({doc:id=>{
  const r={id,key:name+"/"+id};
  return {...r,get:()=>get(r),set:(data,opt)=>runTransaction(tx=>tx.set(r,data,opt)),delete:()=>runTransaction(tx=>tx.delete(r))};
 }})};
}

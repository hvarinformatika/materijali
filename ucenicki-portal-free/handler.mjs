import { randomUUID, randomInt, randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

export function createHandler(db, secret, teacher){
const classes=Array.from({length:4},(_,i)=>i+5).flatMap(n=>["a","b"].map(l=>n+"."+l));
const ref=(name,id)=>db.collection("portalPilotV1_"+name).doc(id);
const fail=(code,message)=>{throw Object.assign(new Error(message),{code});};
const tag=(...v)=>createHmac("sha256",secret).update(JSON.stringify(v)).digest("hex");
const same=(a,b)=>{if(typeof a!=="string"||typeof b!=="string")return false;let x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const valid=(value)=>{if(typeof value!=="string")return ""; const x=value.normalize("NFC").trim().replace(/ +/g," ");return x.length<=40&&/^\p{Lu}[\p{L}’' -]*$/u.test(x)?x:"";};
const oneHour=60*60*1000;
const teacherSession=(s)=>s?.kind==="teacher" && s.exp>Date.now();
async function throttle(key,limit){
 const id=tag("limit",key,Math.floor(Date.now()/60000)), r=ref("limits",id);
 const ok=await db.runTransaction(async tx=>{let x=(await tx.get(r)).data(),next=(x?.n||0)+1;
  if(next>limit)return false;tx.set(r,{n:next,expiresAt:new Date(Date.now()+3600000)});return true;});
 if(!ok)fail(429,"Previše zahtjeva. Pokušaj za minutu.");
}
function studentLabels(pupils){
 const rows=Object.entries(pupils||{}).map(([id,a])=>{
  const parts=a.name.trim().split(/\s+/u), first=parts[0], last=parts[parts.length-1];
  return {id,label:first+(parts.length>1?" "+[...last][0]+".":"")};
 }).sort((a,b)=>a.label.localeCompare(b.label,"hr")||a.id.localeCompare(b.id));
 const counts=new Map(), seen=new Map();
 for(const x of rows)counts.set(x.label,(counts.get(x.label)||0)+1);
 return rows.map(x=>{
  if(counts.get(x.label)===1)return x;
  const n=(seen.get(x.label)||0)+1;seen.set(x.label,n);return {...x,label:x.label+" ("+n+")"};
 });
}
const joinKey=(group,d)=>d?.joinNonce?tag("class-link",group,d.joinNonce):null;
const open=(d)=>(d?.openUntil||0)>Date.now();
const onClassLink=(group,d,provided)=>open(d)&&typeof provided==="string"&&provided.length===64&&same(provided,joinKey(group,d));
function selectPin(group,pupils){
 const used=new Set(Object.values(pupils).flatMap(x=>[x.pin,...(x.retired||[])]));
 if(used.size>=9000)fail(409,"Nema dovoljno slobodnih PIN-ova.");
 let pin,hash;do{pin=String(randomInt(10000)).padStart(4,"0");hash=tag("pin",group,pin);}while(used.has(hash));
 return {pin,hash};
}
async function issue(s){
 const token=randomBytes(32).toString("base64url");
 await ref("sessions",tag("session",token)).set({...s,expiresAt:new Date(s.exp)});
 return token;
}
function bodyOk(x){return x&&typeof x==="object"&&!Array.isArray(x)&&Buffer.byteLength(JSON.stringify(x))<=163840;}
return async(req,res)=>{
 res.set("Cache-Control","no-store").set("X-Content-Type-Options","nosniff");
 try{
 const path=req.path.replace(/^\/api\//,"").replace(/^\//,"").replace(/\/$/,"");
 if(req.method!=="GET"&&req.method!=="POST")fail(405,"Zahtjev nije dopušten.");
 if(req.method==="POST"&&!req.is("application/json"))fail(415,"Pogrešan format.");
 const body=req.method==="POST"?req.body:{};
 if(!bodyOk(body))fail(400,"Neispravni podaci.");
 const now=Date.now(), ip=req.ip||"unknown", group=body.group;
 const token=(req.get("authorization")||"").replace(/^Bearer /,"");
 const sr=/^[A-Za-z0-9_-]{43}$/.test(token)?ref("sessions",tag("session",token)):null;
 const s=sr?(await sr.get()).data():null;
 const getClass=(g)=>ref("classes",g);
 const askGroup=()=>{if(!classes.includes(group))fail(400,"Odaberi razred.");};
 const isPost=req.method==="POST";
 if(path==="teacher/login"&&isPost){
  await throttle("teacher:"+ip,6);
  if(!same(body.key,teacher))fail(401,"Nastavnički ključ nije točan.");
  return res.json({token:await issue({kind:"teacher",exp:now+4*oneHour})});
 }
 if(path.startsWith("teacher/")){
  if(!teacherSession(s))fail(401,"Najprije se prijavi kao nastavnik.");
  if(path==="teacher/roster"&&!isPost){
   const docs=await db.getAll(...classes.map(getClass));
   return res.json({classes,windows:Object.fromEntries(docs.map(x=>[x.id,x.data()?.openUntil||0])),
    links:Object.fromEntries(docs.map(x=>[x.id,open(x.data())?joinKey(x.id,x.data()):null])),
    accounts:docs.flatMap(x=>{
     const pupils=x.data()?.pupils||{};
     return studentLabels(pupils).map(({id,label})=>({id,label,group:x.id,name:pupils[id].name,requested:!!pupils[id].requested}));
    })});
  }
  if(!isPost)fail(405,"Zahtjev nije dopušten.");
  if(path==="teacher/logout"){await sr.delete();return res.json({});}
  askGroup();
  const cr=getClass(group);
  if(path==="teacher/window"){
   await cr.set({openUntil:body.open===true?now+90*60000:0,joinNonce:body.open===true?randomBytes(24).toString("base64url"):null},{merge:true});return res.json({});
  }
  if(path==="teacher/invite"){
   const code=randomBytes(9).toString("base64url");
   await ref("invites",tag("invite",code)).set({group,expiresAt:new Date(now+oneHour)});
   return res.json({code});
  }
  if(path==="teacher/reset"){
   const result=await db.runTransaction(async tx=>{
    const d=(await tx.get(cr)).data(),pupils=d?.pupils||{},a=Object.hasOwn(pupils,body.id)?pupils[body.id]:null;
    if(!a)fail(404,"Račun nije pronađen.");
    const {pin,hash}=selectPin(group,pupils);
    pupils[body.id]={...a,pin:hash,retired:[...(a.retired||[]),a.pin],ver:a.ver+1,requested:false};
    tx.set(cr,{pupils},{merge:true});return {pin,name:a.name,group};
   });return res.json(result);
  }
  fail(404,"Nepoznat zahtjev.");
 }
 if(path==="register"&&isPost){
  askGroup();await throttle("register:"+ip+":"+group,12);
  const a=valid(body.first),b=valid(body.last),code=body.code;
  if(!a||!b||typeof code!=="string"||!/^[A-Za-z0-9_-]{12}$/.test(code))fail(400,"Upiši ime i prezime početnim velikim slovom te kod nastavnika.");
  const cr=getClass(group),ir=ref("invites",tag("invite",code)),id=randomUUID(),name=a+" "+b;
  const result=await db.runTransaction(async tx=>{
   const [snap,inv]=await tx.getAll(cr,ir),i=inv.data(),pupils=snap.data()?.pupils||{};
   if(!i||i.group!==group||i.expiresAt.toMillis()<=now)fail(401,"Kod za registraciju ne vrijedi.");
   if(Object.keys(pupils).length>=50)fail(409,"Probni razred je pun.");
   if(Object.values(pupils).some(x=>x.name.toLocaleLowerCase("hr")===name.toLocaleLowerCase("hr")))fail(409,"Za registraciju tog računa obrati se nastavniku.");
   const {pin,hash}=selectPin(group,pupils);
   pupils[id]={name,pin:hash,ver:1,requested:false};tx.set(cr,{pupils},{merge:true});tx.delete(ir);return {pin,group};
  });return res.status(201).json(result);
 }
 if(path==="request-reset"&&isPost){
  askGroup();await throttle("request:"+ip+":"+group,8);
  const name=[valid(body.first),valid(body.last)];if(name.some(x=>!x))fail(400,"Upiši ime i prezime početnim velikim slovom.");
  const cr=getClass(group);await db.runTransaction(async tx=>{
   const pupils=(await tx.get(cr)).data()?.pupils||{};
   const a=Object.values(pupils).find(x=>x.name.toLocaleLowerCase("hr")===name.join(" ").toLocaleLowerCase("hr"));
   if(a&&!a.requested){a.requested=true;tx.set(cr,{pupils},{merge:true});}
  });return res.json({});
 }
 if(path==="class-link"&&isPost){
  askGroup();
  if(typeof body.link!=="string"||!/^[a-f0-9]{64}$/.test(body.link))fail(403,"Poveznica razreda nije aktivna.");
  await throttle("class-link:"+ip+":"+group,90);
  const d=(await getClass(group).get()).data();
  if(!onClassLink(group,d,body.link))fail(403,"Poveznica razreda nije aktivna. Zatraži novu od nastavnika.");
  return res.json({students:studentLabels(d.pupils)});
 }
 if(path==="login"&&isPost){
  askGroup();await throttle("login:"+ip+":"+group,80);
  if(typeof body.pin!=="string"||!/^\d{4}$/.test(body.pin))fail(400,"Upiši četiri znamenke.");
  const d=(await getClass(group).get()).data();if((d?.openUntil||0)<=now)fail(403,"Nastavnik još nije otvorio prijavu za taj razred.");
  const wanted=tag("pin",group,body.pin);
  let pair;
  if(Object.hasOwn(body,"link")||Object.hasOwn(body,"student")){
   if(!onClassLink(group,d,body.link))fail(403,"Poveznica razreda više nije aktivna.");
   const candidate=typeof body.student==="string"&&Object.hasOwn(d.pupils||{},body.student)?d.pupils[body.student]:null;
   if(candidate&&same(candidate.pin,wanted))pair=[body.student,candidate];
  }else pair=Object.entries(d.pupils||{}).find(([,x])=>same(x.pin,wanted));
  if(!pair){await throttle("pin-error:"+ip+":"+group,8);fail(401,"Razred ili PIN nije točan.");}
  const [id,a]=pair, work=(await ref("digitalna",id).get()).data();
  return res.json({name:a.name,work:work?.work||null,rev:work?.rev||0,token:await issue({kind:"pupil",group,id,ver:a.ver,exp:d.openUntil})});
 }
 if(s?.kind!=="pupil"||s.exp<=now)fail(401,"Prijava je istekla.");
 const cr=getClass(s.group), wr=ref("digitalna",s.id);
 if(path==="logout"&&isPost){await sr.delete();return res.json({});}
 if(path!=="state")fail(404,"Nepoznat zahtjev.");
 const result=await db.runTransaction(async tx=>{
  const [cs,work]=await tx.getAll(cr,wr), d=cs.data(), a=d?.pupils?.[s.id], old=work.data();
  if(!a||a.ver!==s.ver||(d.openUntil||0)<=Date.now())fail(401,"Prijava je zatvorena ili PIN više ne vrijedi.");
  if(!isPost)return {name:a.name,rev:old?.rev||0,work:old?.work||null};
  if(body.rev!==(old?.rev||0))fail(409,"Napredak je noviji u drugom pregledniku. Osvježi stranicu.");
  const w=body.work;
  if(!bodyOk(w)||![["i",41],["step",9],["score",500],["attempts",2]].every(([k,m])=>Number.isInteger(w[k])&&w[k]>=0&&w[k]<=m))fail(400,"Neispravan napredak.");
  const rev=(old?.rev||0)+1;tx.set(wr,{work:w,rev});return {rev};
 });return res.json(result);
 }catch(e){const status=Number.isInteger(e.code)&&e.code>=400&&e.code<500?e.code:500;return res.status(status).json({error:status===500?"Probni poslužitelj trenutačno nije dostupan.":e.message});}
};
}

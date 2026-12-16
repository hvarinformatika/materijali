import { createHandler } from "./handler.mjs";
import { makeDb } from "./storage.mjs";

const json=(payload,status=200,headers={})=>Response.json(payload,{status,headers:{
 "Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers
}});
export default {
 async fetch(request,env){
  const u=new URL(request.url);
  if(!u.pathname.startsWith("/api/"))return env.ASSETS.fetch(request);
  if(!env.DB||!env.PORTAL_SECRET||!env.PORTAL_TEACHER_KEY)
   return json({error:"Probni portal još nije konfiguriran."},503);
  if(!["GET","POST"].includes(request.method))return json({error:"Zahtjev nije dopušten."},405);
  const origin=request.headers.get("Origin");
  if(origin&&origin!==u.origin)return json({error:"Zahtjev nije dopušten."},403);
  let body={};
  if(request.method==="POST"){
   if(request.headers.get("Content-Type")?.split(";")[0]!=="application/json")return json({error:"Pogrešan format."},415);
   const max=163840;
   if(Number(request.headers.get("Content-Length"))>max)return json({error:"Zahtjev je prevelik."},413);
   try{
    const reader=request.body?.getReader();
    if(!reader)throw Error();
    let bytes=0,buf="";
    const dec=new TextDecoder();
    while(true){
     const {value,done}=await reader.read();
     if(done){buf+=dec.decode();break;}
     bytes+=value.byteLength;
     if(bytes>max){await reader.cancel();return json({error:"Zahtjev je prevelik."},413);}
     buf+=dec.decode(value,{stream:true});
    }
    body=JSON.parse(buf);
   }catch{return json({error:"Neispravan zahtjev."},400);}
  }
  let status=200;
  const hdr={},res={set(k,v){hdr[k]=v;return this;},status(n){status=n;return this;},json(x){return json(x,status,hdr);}};
  const req={path:u.pathname,method:request.method,body,ip:request.headers.get("CF-Connecting-IP")||"unknown",
   get:n=>request.headers.get(n),is:m=>request.headers.get("Content-Type")?.split(";")[0]===m};
  return createHandler(makeDb(env.DB),env.PORTAL_SECRET,env.PORTAL_TEACHER_KEY)(req,res);
 }
};

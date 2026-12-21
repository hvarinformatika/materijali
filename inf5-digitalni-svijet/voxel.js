/* Local lightweight WebGL renderer. No remote dependencies. */
(function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);const norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const colors=new Map();
function rgba(color){if(colors.has(color))return colors.get(color);let v;
 if(color.startsWith('#')){let s=color.slice(1);if(s.length===3||s.length===4)s=s.split('').map(x=>x+x).join('');v=[parseInt(s.slice(0,2),16)/255,parseInt(s.slice(2,4),16)/255,parseInt(s.slice(4,6),16)/255,s.length===8?parseInt(s.slice(6,8),16)/255:1]}
 else {let m=color.match(/[\d.]+/g)||[];v=[+m[0]/255,+m[1]/255,+m[2]/255,m[3]===undefined?1:+m[3]]}
 v=v.map((n,i)=>Number.isFinite(n)?clamp(n,0,1):(i===3?1:.5));colors.set(color,v);return v;
}
function tint(c,k){const v=rgba(c);return 'rgb('+v.slice(0,3).map(n=>Math.round(clamp(n*k,0,1)*255)).join(',')+')'}
class VoxelScene{
 constructor(canvas){this.canvas=canvas;this.gl=canvas.getContext('webgl',{antialias:true,alpha:false,depth:true,powerPreference:'high-performance'})||canvas.getContext('experimental-webgl',{antialias:true,alpha:false,depth:true});if(!this.gl)return new SoftwareVoxel(canvas);
 const gl=this.gl,vs=`attribute vec3 aPos;attribute vec4 aColor;uniform vec3 uEye,uForward,uRight,uUp;uniform float uTan,uAspect;varying vec4 vColor;varying float vDepth;void main(){vec3 v=aPos-uEye;float d=dot(v,uForward);float n=.12;float f=125.;gl_Position=vec4(dot(v,uRight)/(uTan*uAspect),dot(v,uUp)/uTan,(f+n)/(f-n)*d-2.*f*n/(f-n),d);vColor=aColor;vDepth=d;}`,fs=`precision mediump float;varying vec4 vColor;varying float vDepth;void main(){float haze=smoothstep(25.,80.,vDepth)*.18;gl_FragColor=vec4(mix(vColor.rgb,vec3(.75,.87,.89),haze),vColor.a);}`;
 const shader=(type,src)=>{let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
 const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);this.program=prog;this.aPos=gl.getAttribLocation(prog,'aPos');this.aColor=gl.getAttribLocation(prog,'aColor');this.uniform={};for(const k of ['uEye','uForward','uRight','uUp','uTan','uAspect'])this.uniform[k]=gl.getUniformLocation(prog,k);gl.enableVertexAttribArray(this.aPos);gl.enableVertexAttribArray(this.aColor);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(.78,.89,.90,1);this.data=[];this.transform=null;this.width=1;this.height=1;this.camera([16,10,19],[9,0,6]); }
 resize(w,h,dpr){this.width=w;this.height=h;this.canvas.width=Math.max(1,Math.round(w*dpr));this.canvas.height=Math.max(1,Math.round(h*dpr));this.gl.viewport(0,0,this.canvas.width,this.canvas.height);this.aspect=w/h}
 camera(eye,target,fov=54){this.eye=eye;this.target=target;this.forward=norm(sub(target,eye));this.right=norm(cross(this.forward,[0,1,0]));this.up=norm(cross(this.right,this.forward));this.tan=Math.tan(fov*Math.PI/360);this.aspect=this.width/this.height}
 project(x,z,y=0){const v=sub([x,y,z],this.eye),depth=dot(v,this.forward);if(depth<=.12)return {x:-1e6,y:-1e6,visible:false,depth};let nx=dot(v,this.right)/(depth*this.tan*this.aspect),ny=dot(v,this.up)/(depth*this.tan);return{x:(nx+1)*this.width/2,y:(1-ny)*this.height/2,visible:Math.abs(nx)<1.07&&Math.abs(ny)<1.07,depth}}
 ground(sx,sy){const nx=(sx/this.width*2-1)*this.aspect*this.tan,ny=(1-sy/this.height*2)*this.tan;let ray=this.forward.map((v,i)=>v+nx*this.right[i]+ny*this.up[i]);if(ray[1]>=-.001)return null;let t=-this.eye[1]/ray[1];return{x:this.eye[0]+ray[0]*t,z:this.eye[2]+ray[2]*t}}
 begin(){this.data=[];this.transform=null;this.limb=null}
 rotateLimb(y,z,angle){this.limb={y,z,c:Math.cos(angle),s:Math.sin(angle)}}
 resetLimb(){this.limb=null}
 cylinder(x,z,rx,rz,h,c,y=0){const N=12;for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;const p=[x+Math.cos(a)*rx,y,z+Math.sin(a)*rz],q=[x+Math.cos(b)*rx,y,z+Math.sin(b)*rz],r=[p[0],y+h,p[2]],t=[q[0],y+h,q[2]];this.face(p,q,t,r,c,.90+Math.sin(a)*.1);this.face([x,y+h,z],r,t,[x,y+h,z],c,1.06);this.face([x,y,z],q,p,[x,y,z],c,.7)}}
 rotateAt(x,z,angle){this.transform={x,z,c:Math.cos(angle),s:Math.sin(angle)}}
 resetTransform(){this.transform=null;this.limb=null}
 vertex(p,col){let [x,y,z]=p,t=this.transform,u=this.limb;if(u){let dy=y-u.y,dz=z-u.z;y=u.y+dy*u.c-dz*u.s;z=u.z+dy*u.s+dz*u.c}if(t){let a=x-t.x,b=z-t.z;x=t.x+a*t.c+b*t.s;z=t.z-a*t.s+b*t.c}this.data.push(x,y,z,...col)}
 face(a,b,c,d,co,k=1){let col=rgba(co).map((v,i)=>i===3?v:clamp(v*k,0,1));for(const p of [a,b,c,a,c,d])this.vertex(p,col)}
 cube(x,z,w,d,h,c,y=0){let a=x-w/2,b=x+w/2,m=z-d/2,n=z+d/2,t=y+h;let A=[a,y,m],B=[b,y,m],D=[a,y,n],E=[b,y,n],F=[a,t,m],G=[b,t,m],H=[a,t,n],I=[b,t,n];this.face(A,B,G,F,c,.79);this.face(B,E,I,G,c,.81);this.face(E,D,H,I,c,.94);this.face(D,A,F,H,c,.88);this.face(F,G,I,H,c,1.08);this.face(D,E,B,A,c,.62)}
 plane(x,z,w,d,c,y=0){let a=x-w/2,b=x+w/2,m=z-d/2,n=z+d/2;this.face([a,y,m],[b,y,m],[b,y,n],[a,y,n],c)}
 disc(x,z,rx,rz,c,y=0,inner=0){const col=rgba(c),N=32;for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;const p=[x+Math.cos(a)*rx,y,z+Math.sin(a)*rz],q=[x+Math.cos(b)*rx,y,z+Math.sin(b)*rz],r=[x+Math.cos(a)*rx*inner,y,z+Math.sin(a)*rz*inner],s=[x+Math.cos(b)*rx*inner,y,z+Math.sin(b)*rz*inner];this.vertex(r,col);this.vertex(p,col);this.vertex(q,col);if(inner){this.vertex(r,col);this.vertex(q,col);this.vertex(s,col)}}}
 mesh(old=null,dynamic=false){const gl=this.gl;let m=old||{buffer:gl.createBuffer(),count:0};const f=new Float32Array(this.data);gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);gl.bufferData(gl.ARRAY_BUFFER,f,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);m.count=f.length/7;return m}
 dispose(m){if(m)this.gl.deleteBuffer(m.buffer)}
 clear(){const gl=this.gl;gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);gl.uniform3fv(this.uniform.uEye,this.eye);gl.uniform3fv(this.uniform.uForward,this.forward);gl.uniform3fv(this.uniform.uRight,this.right);gl.uniform3fv(this.uniform.uUp,this.up);gl.uniform1f(this.uniform.uTan,this.tan);gl.uniform1f(this.uniform.uAspect,this.aspect)}
 draw(m){if(!m?.count)return;const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);gl.vertexAttribPointer(this.aPos,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(this.aColor,4,gl.FLOAT,false,28,12);gl.drawArrays(gl.TRIANGLES,0,m.count)}
}
/* Perspective software renderer for devices without WebGL. It uses the same
   3D scene, ray casting, camera, meshes and character rotations as WebGL. */
class SoftwareVoxel{
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw Error('No canvas renderer');this.software=true;this.data=[];this.transform=null;this.width=1;this.height=1;this.camera([16,10,19],[9,0,6]);console.info('Perspective 3D: software renderer')}
 resize(w,h,dpr){this.width=w;this.height=h;this.aspect=w/h;this.dpr=Math.min(dpr,1.35);this.canvas.width=Math.max(1,Math.round(w*this.dpr));this.canvas.height=Math.max(1,Math.round(h*this.dpr));this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0)}
 begin(){this.faces=[];this.transform=null;this.limb=null}
 transformed(p){let [x,y,z]=p,t=this.transform,u=this.limb;if(u){let dy=y-u.y,dz=z-u.z;y=u.y+dy*u.c-dz*u.s;z=u.z+dy*u.s+dz*u.c}if(t){let a=x-t.x,b=z-t.z;x=t.x+a*t.c+b*t.s;z=t.z-a*t.s+b*t.c}return [x,y,z]}
 polygon(points,c,k=1,double=false){let co=rgba(c).map((v,i)=>i===3?v:clamp(v*k,0,1));let p=points.map(a=>this.transformed(a));if(p[0][1]<-.31&&p.every(q=>q[1]===p[0][1])&&Math.abs(p[0][0]-p[1][0])>50)return;let minY=Math.min(...p.map(a=>a[1])),maxY=Math.max(...p.map(a=>a[1]));let n=cross(sub(p[1],p[0]),sub(p[2],p[0]));this.faces.push({p,n,co,double,minY,maxY})}
 face(a,b,c,d,co,k=1){this.polygon([a,b,c,d],co,k)}
 disc(x,z,rx,rz,c,y=0,inner=0){const N=16;if(!inner){this.polygon(Array.from({length:N},(_,i)=>{let a=i/N*Math.PI*2;return[x+Math.cos(a)*rx,y,z+Math.sin(a)*rz]}),c,1,true);return}for(let i=0;i<N;i++){let a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;this.polygon([[x+Math.cos(a)*rx*inner,y,z+Math.sin(a)*rz*inner],[x+Math.cos(a)*rx,y,z+Math.sin(a)*rz],[x+Math.cos(b)*rx,y,z+Math.sin(b)*rz],[x+Math.cos(b)*rx*inner,y,z+Math.sin(b)*rz*inner]],c,1,true)}}
 mesh(old=null,dynamic=false){return{faces:this.faces,count:this.faces.length,dynamic}}
 dispose(){}
 clear(){const g=this.ctx;const bg=g.createLinearGradient(0,0,0,this.height);bg.addColorStop(0,'#e1f1f0');bg.addColorStop(1,'#bcdde0');g.fillStyle=bg;g.fillRect(0,0,this.width,this.height);this.pending=[];this.key=[...this.eye,...this.forward,this.aspect,this.tan,this.width,this.height].map(v=>Math.round(v*1000)).join(',')}
 draw(m){if(m?.count)this.pending.push(m)}
 screenFaces(m){if(!m.dynamic&&m.key===this.key)return m.screen;const result=[],eye=this.eye,F=this.forward,R=this.right,U=this.up,W=this.width,H=this.height,tx=this.tan*this.aspect,ty=this.tan;
 for(const f of m.faces){if(!f.double&&dot(f.n,sub(eye,f.p[0]))>1e-8)continue;let coords=f.p.map(p=>{let v=sub(p,eye);return [dot(v,R),dot(v,U),dot(v,F)]});if(coords.every(v=>v[2]<=.12))continue;
 if(coords.some(v=>v[2]<=.12)){let out=[];for(let i=0;i<coords.length;i++){let a=coords[i],b=coords[(i+1)%coords.length],va=a[2]>.12,vb=b[2]>.12;if(va)out.push(a);if(va!==vb){let t=(.1201-a[2])/(b[2]-a[2]);out.push(a.map((x,j)=>x+(b[j]-x)*t))}}coords=out}
 let poly=coords.map(v=>[(1+v[0]/(v[2]*tx))*W/2,(1-v[1]/(v[2]*ty))*H/2]);if(poly.length<3||poly.every(v=>v[0]<-2)||poly.every(v=>v[0]>W+2)||poly.every(v=>v[1]<-2)||poly.every(v=>v[1]>H+2))continue;let depth=coords.reduce((n,v)=>n+v[2],0)/coords.length;
 let layer=f.maxY<=.005?0:f.maxY<=.061&&f.maxY-f.minY<.02?1:m.wall?2:3;let haze=clamp((depth-25)/55,0,.18),co=f.co.map((v,i)=>i===3?v:v*(1-haze)+[.75,.87,.89][i]*haze);let color='rgba('+co.slice(0,3).map(v=>Math.round(v*255)).join(',')+','+co[3]+')';result.push({poly,depth,layer,y:f.maxY,color,alpha:co[3]})}
 if(!m.dynamic){m.key=this.key;m.screen=result}return result}
 flush(){let all=this.pending.flatMap(m=>this.screenFaces(m));all.sort((a,b)=>a.layer-b.layer||(a.layer<2?(a.y-b.y||b.depth-a.depth):b.depth-a.depth));let g=this.ctx;for(let p of all){g.beginPath();for(let i=0;i<p.poly.length;i++){let a=p.poly[i];if(i===0)g.moveTo(a[0],a[1]);else g.lineTo(a[0],a[1])}g.closePath();g.fillStyle=p.color;g.fill();if(p.alpha>.99&&p.layer===3&&p.depth<17){g.strokeStyle=p.color;g.lineWidth=.45;g.stroke()}}}
}
Object.setPrototypeOf(SoftwareVoxel.prototype,VoxelScene.prototype);
window.VoxelScene=VoxelScene;window.SoftwareVoxel=SoftwareVoxel;window.voxelTint=tint;
})();

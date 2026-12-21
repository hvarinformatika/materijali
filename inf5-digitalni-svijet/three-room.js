/* Three.js r128, the renderer used in Upleten u mrežu. The same geometry
   is retained for compatibility with the perspective canvas renderer. */
(()=>{const T=window.THREE,V=window.VoxelScene;if(!T||!V)return;
class ThreeRoom{
 constructor(canvas){this.canvas=canvas;this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor(0xc7e2e4);this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(52,1,.12,125);this.scene.add(new T.HemisphereLight(0xfffaf0,0x849ca6,1.05));let light=new T.DirectionalLight(0xfff2d4,.55);light.position.set(-5,12,8);this.scene.add(light);this.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});this.transparent=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});this.meshes=new Set();this.data=[];this.width=1;this.height=1;this.camera([16,10,19],[9,0,6]);}
 resize(w,h,dpr){this.width=w;this.height=h;this.aspect=w/h;this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h,false);this.cam.aspect=this.aspect;this.cam.updateProjectionMatrix()}
 camera(eye,target,fov=54){V.prototype.camera.call(this,eye,target,fov);this.cam.position.set(...eye);this.cam.lookAt(...target);this.cam.fov=fov;this.cam.aspect=this.aspect;this.cam.updateProjectionMatrix()}
 mesh(old,dynamic=false){
  let m=old||{group:new T.Group(),count:0,parts:[]};if(!old){this.scene.add(m.group);this.meshes.add(m)}
  const data=this.data;
  if(dynamic){
   // One reusable buffer per material; update only the used vertices.
   for(let mode=0;mode<2;mode++){let count=0;for(let i=0;i<data.length;i+=21)if(Number(data[i+6]<.99)===mode)count+=3;
    let part=m.parts[mode];if(!count){if(part)part.object.visible=false;continue}
    if(!part||part.capacity<count){if(part){part.object.geometry.dispose();m.group.remove(part.object)}let cap=2**Math.ceil(Math.log2(Math.max(count,1024)));const g=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage),col=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',pos);g.setAttribute('color',col);const object=new T.Mesh(g,mode?this.transparent:this.material);object.frustumCulled=false;m.group.add(object);part=m.parts[mode]={object,pos,col,capacity:cap}}
    let k=0,P=part.pos.array,C=part.col.array;for(let i=0;i<data.length;i+=21){if(Number(data[i+6]<.99)!==mode)continue;for(let j=i;j<i+21;j+=7){P[k]=data[j];C[k++]=data[j+3];P[k]=data[j+1];C[k++]=data[j+4];P[k]=data[j+2];C[k++]=data[j+5]}}
    part.pos.updateRange.offset=part.col.updateRange.offset=0;part.pos.updateRange.count=part.col.updateRange.count=k;part.pos.needsUpdate=part.col.needsUpdate=true;part.object.geometry.setDrawRange(0,count);part.object.visible=true
   }
  }else{for(const child of [...m.group.children]){child.geometry.dispose();m.group.remove(child)}for(const alpha of [false,true]){let p=[],c=[];for(let i=0;i<data.length;i+=21){if((data[i+6]<.99)!==alpha)continue;for(let j=i;j<i+21;j+=7){p.push(data[j],data[j+1],data[j+2]);c.push(data[j+3],data[j+4],data[j+5])}}if(!p.length)continue;let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));let o=new T.Mesh(g,alpha?this.transparent:this.material);m.group.add(o)}}
  m.count=data.length/7;return m
 }
 dispose(m){if(!m)return;for(const x of m.group.children)x.geometry.dispose();this.scene.remove(m.group);this.meshes.delete(m)}
 clear(){for(const m of this.meshes)m.group.visible=false}
 draw(m){if(m?.count)m.group.visible=true}
 flush(){this.renderer.render(this.scene,this.cam)}
}
Object.setPrototypeOf(ThreeRoom.prototype,V.prototype);window.ThreeRoom=ThreeRoom;
})();

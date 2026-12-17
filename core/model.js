/* Procedural geometry only: group definitions live under src/procedural. */
// This renderer is pure presentation. Every pose starts with the same
// interpolated fixed-tick Planck pose. No animation changes joint ownership.
function makeModel(canvas,data,reduce=false){
 // The renderer skips identical poses. Keep the last complete frame for the compositor.
 const T=THREE,{S,W,H,clamp}=ToyMechanics,ren=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
 ren.setClearColor(0,0);ren.setSize(540,1040,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(0,W,0,-H,1,2400);
 camera.position.set(0,0,1200);
 const sun=new T.DirectionalLight(0xfff8eb,2.26);sun.position.set(-.48,.82,1.07);scene.add(sun);
 const rim=new T.DirectionalLight(0xb7ddff,1.64);rim.position.set(.82,.51,-.54);scene.add(rim);
 scene.add(new T.HemisphereLight(0xfffaff,0xe2d5ff,1.37));
 // Keep lights in world space. Translating the whole scene on impact moves
 // the directional lights away from their targets and flashes the materials.
 const rig=new T.Group();
 scene.add(rig);
 const mat=new T.MeshPhongMaterial({vertexColors:true,specular:0x514845,shininess:40,side:T.DoubleSide});
 // Author palette in sRGB. Convert once per part, keep lighting and vertex data linear.
 const paint=new Map([
   [0xd92519,0xf21f29],[0x8b1714,0xa81024],[0x3895df,0x159dff],[0x75d8ff,0x88e8ff],
   [0xa6c82c,0x93da28],[0x718e1a,0x52931c],[0xffce39,0xffda28],[0xffd109,0xffdb08],
   [0xb96630,0xad532c],[0xfff9ee,0xfff8e6],[0x342824,0x392631],[0xffa68f,0xff9998]
 ]);
 const pigment=new T.Color();
 const strapMat=new T.MeshPhongMaterial({vertexColors:true,specular:0x201c1b,shininess:28,side:T.DoubleSide});
 const mArm=new T.MeshPhongMaterial({vertexColors:true,specular:0x67434f,shininess:42,side:T.DoubleSide});
 const models={},cache=new Map(),groups=[],previous=new Float64Array(72);
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), pv=V(), ez=V(0,0,1), ta=V(), td=V(), p=V();
 // Sockets measured in the same author plane as the visible wagon
 // shells, then localized to their rigid Planck-body pivots.
 const linkDims=[
   {a:[-1.225+1.85,-.153,.362],b:[-.827+.34,-.153,.362],oa:0,ob:1},
   {a:[.143+.34,-.160,.362],b:[.542-1.12,-.160,.362],oa:1,ob:2}
 ];
 let current=null,kit,lastPose='',peel=[null,null],lastGrip=[null,null],qa={},captured=new Map();
 function snapPrev(run){
   for(let i=0;i<run.parts.length;i++){const b=run.parts[i].b,p=b.getPosition();previous[3*i]=p.x*S;previous[3*i+1]=p.y*S;previous[3*i+2]=b.getAngle()}
 }
 function create(asset,keys,pivot){
   if(!models[asset])Object.assign(models,makeProceduralToyModels(T,
     asset==='crab'?{extraOnly:asset}:{playOnly:true,only:asset}));
   if(keys[0]==='*')keys=Object.keys(models[asset]);
   const meshes=keys.flatMap(k=>{const ms=models[asset]?.[k];if(!ms?.length)throw Error('Missing procedural model group '+asset+'/'+k);return ms}),p=[],n=[],i=[],rgb=[];
   for(const m of meshes){
     const d=p.length/3;
     pigment.fromArray(m.color);
     const replacement=paint.get(pigment.getHex());
     if(replacement!==undefined)pigment.setHex(replacement);
     for(let k=0;k<m.p.length;k+=3){
       p.push(m.p[k]-pivot[0],m.p[k+1]-pivot[1],m.p[k+2]);n.push(m.n[k],m.n[k+1],m.n[k+2]);
       rgb.push(pigment.r,pigment.g,pigment.b);
     }
     for(const id of m.i)i.push(id+d);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.BufferAttribute(new Float32Array(p),3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(n),3));
   g.setAttribute('color',new T.BufferAttribute(new Float32Array(rgb),3));g.setIndex(i);
   return new T.Mesh(g,mat);
 }
 function winding(rounds,sides,material,getColor){
   const g=new T.BufferGeometry(),v=new Float32Array((rounds+1)*sides*3),n=v.slice(),rgb=v.slice(),i=[];
   for(let j=0;j<=rounds;j++)for(let s=0;s<sides;s++){
     let o=(j*sides+s)*3,c=getColor(j/rounds,s);rgb.set([c.r,c.g,c.b],o);
     const a=j*sides+s,b=j*sides+(s+1)%sides;
     if(j<rounds)i.push(a,b,a+sides,b,b+sides,a+sides)
   }
   g.setAttribute('position',new T.BufferAttribute(v,3).setUsage(T.DynamicDrawUsage));
   g.setAttribute('normal',new T.BufferAttribute(n,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(rgb,3));g.setIndex(i);
   const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;
   const path=Array.from({length:rounds+1},()=>V()),sin=Array.from({length:sides},(_,i)=>Math.sin(i/sides*Math.PI*2)),cos=sin.map((_,i)=>Math.cos(i/sides*Math.PI*2));
   return {mesh,path,paint(evalPath,radius,aspect){
     for(let j=0;j<=rounds;j++)evalPath(path[j],j/rounds);
     for(let j=0;j<=rounds;j++){
       const pth=path[j];ta.subVectors(path[Math.min(j+1,rounds)],path[Math.max(0,j-1)]).normalize();
       if(ta.lengthSq()<.001)ta.set(1,0,0);
       td.crossVectors(ez,ta).normalize();if(td.lengthSq()<.001)td.set(0,1,0);
       const rad=radius(j/rounds),frac=aspect(j/rounds);
       for(let i=0;i<sides;i++){
         const u=(j*sides+i)*3,k=cos[i],s=sin[i],r=rad*k;
         v[u]=pth.x+td.x*r;v[u+1]=pth.y+td.y*r;v[u+2]=pth.z+rad*s*frac;
         pv.set(td.x*k,td.y*k,s/frac).normalize();n[u]=pv.x;n[u+1]=pv.y;n[u+2]=pv.z;
       }
     }
     g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true;
   }};
 }
 function getKit(run){
   if(run.hookLab){
     const kit=run.board.atelier?AtelierCampaign.make(T,run.parts[0].asset):SnagArts.make(T,run.parts[0].asset);
     const lookup=new Map(kit.parts.map(p=>[p.id,p.mesh]));
     const body=run.parts.map(p=>{const v=lookup.get(p.name);if(!v)throw Error('Missing snag art '+p.name);return v;});
     return {kind:'rigid',body,links:[],all:body.slice(),dispose:kit.dispose};
   }
   if(run.visual==='train'||run.parts[0].asset==='train'){
     const chamfer=new T.Color('#8c705d'),plum=new T.Color('#181820'),litchi=new T.Color('#323338');
     const body=run.parts.map(d=>create('train',d.groups,d.pivot));
     const links=linkDims.map(()=>winding(14,16,strapMat,(t,s)=>{
       if(t<=1/14||t>=13/14||s<2||s>6)return chamfer;
       return s===2||s===6?plum:litchi;
     }));
     return {kind:'train',body,links,all:body.concat(links.map(g=>g.mesh))};
   }
   if(run.board){
     const body=run.parts.map(d=>create(d.asset,d.groups,d.pivot));
     const a=new T.Color('#df7ac7'),b=new T.Color('#761bad'),mix=new T.Color();
     const links=run.links.filter(q=>q.a.asset==='worm'&&q.b.asset==='worm').map(q=>{
       const item=winding(7,8,mArm,(u,i)=>mix.copy(b).lerp(a,.25+(Math.sin((i/8)*Math.PI*2)+1)*.25));
       return {...item,a:run.parts.indexOf(q.a),b:run.parts.indexOf(q.b),owner:q.owner};
     });
     return {kind:'rigid',body,links,all:body.concat(links.map(g=>g.mesh))};
   }
   const dark=new T.Color('#e82563'),pink=new T.Color('#ff447d'),freckle=new T.Color('#da134e'),mix=new T.Color();
   const body=run.parts.map((q,i)=>i===0?create('sticky',q.groups,q.pivot):new T.Group());
   const limbs=run.gripLimbs.map(q=>{
     const palm=create('sticky',[q.pad],q.end);
     const arm=winding(q.foot?22:18,q.foot?16:12,mArm,(t,s)=>{
       mix.copy(dark).lerp(pink,.54+.46*t);
       if(q.foot){
         const wrap=(u,v)=>{const d=Math.abs(u-v);return Math.min(d,16-d)};
         for(const [u,v,sz] of [[.63,4,1.42],[.775,5,.96],[.725,2.8,.62]]){
           const dot=(t-u)*(t-u)*210+wrap(s,v)*wrap(s,v);
           mix.lerp(freckle,clamp((sz*sz-dot)*.8,0,1));
         }
       }
       return mix;
     });
     return {q,palm,arm,shoulder:V(),elbow:V(),actual:V(),wrist:V(),pin:V(),delta:V(),bend:V(),tip:V(),q0:V(),q1:V(),q2:V()};
   });
   return {kind:'sticky',body,limbs,all:[body[0],...limbs.flatMap(h=>[h.palm,h.arm.mesh])]};
 }
 function reset(run){
   for(const o of groups)rig.remove(o);groups.length=0;
   // Campaign IDs overlap reference IDs. Keep kits separate and reclaim
   // GPU geometry after visiting many boards on a phone.
   const key=run.board?(run.hookLab?'snag/':run.board.sourceGridId!=null?'campaign/':'video/')+run.level:'lab/'+run.level;
   kit=cache.get(key)||getKit(run);
   cache.delete(key);cache.set(key,kit);
   if(cache.size>8){
     const [stale,old]=cache.entries().next().value;
     if(old.dispose)old.dispose();else for(const o of old.all)if(o.geometry)o.geometry.dispose();
     cache.delete(stale);
   }
   for(const o of kit.all){rig.add(o);groups.push(o);o.scale.setScalar(1)}
   current=run;lastPose='';peel=[];lastGrip=[];captured.clear();snapPrev(run);
 }
 function nodePoint(out,node,x,y,z){return out.set(x,y,z).multiply(node.scale).applyEuler(node.rotation).add(node.position)}
 function plano(out,node,x,y){ // board-plane local metres to updated planar world pixels
   const c=Math.cos(node.rotation.z),s=Math.sin(node.rotation.z);
   return out.set(node.position.x+S*(x*c+y*s),node.position.y+S*(x*s-y*c),0);
 }
 function dist2(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
 const curA=V(),curB=V(),ctrlA=V(),ctrlB=V(),aLocal=V(),bLocal=V();
 function curve(out,a,b,c,d,t){const q=1-t;return out.copy(a).multiplyScalar(q*q*q).addScaledVector(b,3*q*q*t).addScaledVector(c,3*q*t*t).addScaledVector(d,t*t*t)}
 const blend=(a,b,k)=>a+(b-a)*k;
 function renderTrain(run){
   return run.links.map(({j},i)=>{
     const spec=linkDims[i],L=kit.body[spec.oa],R=kit.body[spec.ob],g=kit.links[i];
     const a=nodePoint(curA,L,...spec.a),b=nodePoint(curB,R,...spec.b);
     // Push through the matching local axis of each car; endpoints remain
     // embedded, even when the inner wheel is on its hinge limit.
     nodePoint(ctrlA,L,spec.a[0]+.13,spec.a[1],spec.a[2]-.002);
     nodePoint(ctrlB,R,spec.b[0]-.13,spec.b[1],spec.b[2]-.002);
     const rad=5.72*Math.min(L.scale.x,R.scale.x)/56.76;
     g.paint((out,t)=>curve(out,a,ctrlA,ctrlB,b,t),t=>rad*(t===0||t===1?.78:1),()=>.50);
     const La=j.getLocalAnchorA(),Lb=j.getLocalAnchorB();
     plano(aLocal,L,La.x,La.y);plano(bLocal,R,Lb.x,Lb.y);
     return {socketError:Math.max(dist2(a,g.path[0]),dist2(b,g.path.at(-1))),hingeResidual:dist2(aLocal,bLocal),span:dist2(a,b),jointAngle:j.getJointAngle()};
   });
 }
 function markRelease(side,time){
   const h=lastGrip[side];if(h)peel[side]={...h,t:time};
 }
 function renderSticky(run,renderTime,press){
   const torso=kit.body[0],q=run.scale;
   return kit.limbs.map((h,i)=>{
     const d=run.gripLimbs[i],upper=kit.body[i*2+1],lower=kit.body[i*2+2],g=run.grips[i],gs=run.gripState[i],pin=gs?run.pins[gs.pin]:null;
     // Upper/fore junction service the actual hinge. Only the rubber surface
     // is rounded around that centre. Body and peg are never moved by the view.
     const shoulder=nodePoint(h.shoulder,torso,d.root[0],d.root[1],-.025);
     const ue=nodePoint(h.bend,upper,d.hinge[0]-d.root[0],d.hinge[1]-d.root[1],0);
     const elbow=h.elbow.copy(lower.position).lerp(ue,.5);
     const actual=nodePoint(h.actual,lower,d.end[0]-d.hinge[0],d.end[1]-d.hinge[1],.005);
     const wrist=h.wrist.copy(actual);
     let squeeze=0,theta=lower.rotation.z,clear=0,visualContact=0,physicalOffset=0,skinShift=0;
     if(g){
       const center=h.pin.set(pin.x,-pin.y,5.2);
       const dir=h.delta.set(actual.x-center.x,actual.y-center.y,0).normalize();
       const down=press===pin.id;
       clear=28.5*(down?.962:1);
       theta=Math.atan2(dir.y,dir.x);
       // Pad stays outside the button. Read solved eccentric radius for the
       // orbit; account for the 2D button bevel with a few pixels of rubber give.
       const r=d.radius*q,scale=down?.940:1,offset=gs.offset-r*(1-scale);
       squeeze=clamp(1-(offset-clear+.68)/r,0,.25);
       h.tip.copy(center).addScaledVector(dir,clear);
       wrist.copy(center).addScaledVector(dir,offset);
       const ap=g.getAnchorA(),bp=g.getAnchorB();
       physicalOffset=S*Math.hypot(bp.x-ap.x,bp.y-ap.y);
       visualContact=dist2(center,wrist)-r*(1-squeeze)-clear;
       peel[i]=null;
       lastGrip[i]={dx:wrist.x-actual.x,dy:wrist.y-actual.y,dz:wrist.z-actual.z,squeeze,theta,dxDir:dir.x,dyDir:dir.y};
     }else if(peel[i]){
       const e=peel[i],age=Math.max(0,renderTime-e.t),u=clamp(age/(reduce?.074:.116),0,1);
       const ease=1-u*u*(3-2*u),stretch=reduce?0:2*Math.sin(Math.PI*u)*ease;
       wrist.x+=e.dx*ease+e.dxDir*stretch;wrist.y+=e.dy*ease+e.dyDir*stretch;wrist.z+=e.dz*ease;
       theta=lower.rotation.z+Math.atan2(Math.sin(e.theta-lower.rotation.z),Math.cos(e.theta-lower.rotation.z))*ease;
       squeeze=e.squeeze*ease;
       if(u===1)peel[i]=null;
     }
     skinShift=dist2(wrist,actual);
     const mid=h.bend.subVectors(wrist,shoulder).normalize();
     if(mid.lengthSq()<.001)mid.set(1,0,0);
     const tA=h.q0.subVectors(elbow,shoulder).normalize(),tB=h.q1.subVectors(wrist,elbow).normalize(),ctl=h.q2;
     h.arm.paint((out,u)=>{
       if(u<=.5){
         const s=u*2,k=shoulder.distanceTo(elbow)*.34;
         curve(out,shoulder,p.copy(shoulder).addScaledVector(tA,k),ctl.copy(elbow).addScaledVector(mid,-k),elbow,s);
       }else{
         const s=u*2-1,k=wrist.distanceTo(elbow)*.35;
         curve(out,elbow,p.copy(elbow).addScaledVector(mid,k),ctl.copy(wrist).addScaledVector(tB,-k),wrist,s);
       }
     },t=>q*((d.foot?.111:.114)+.024*(1-t)+.019*Math.sin(t*Math.PI)-.037*t**8),t=>.86+.09*t);
     h.palm.position.copy(wrist);h.palm.rotation.set(-.034,.038,theta,'ZXY');
     h.palm.scale.set(q*(1-squeeze),q*(1+squeeze*.30),q*(1-squeeze*.22));
     return {limb:d.pad,held:!!g,pin:pin?.id??null,x:wrist.x,y:-wrist.y,rimPx:clear,rimX:pin?h.tip.x:null,rimY:pin?-h.tip.y:null,rimOverlap:-visualContact,physicalOffset,skinShift,squash:squeeze,peel:!!peel[i],elbow:[elbow.x,-elbow.y]};
   });
 }
 let renderHeight=H,renderCam=-1,renderScale=1;
 function cameraSet(height,cam,quality) {
   if(renderHeight!==height||renderScale!==quality){renderHeight=height;renderScale=quality;ren.setSize(Math.round(W*quality),Math.round(height*quality),false);camera.bottom=-height;camera.updateProjectionMatrix()}
   if(renderCam!==cam){renderCam=cam;camera.position.y=-cam;}
 }
 function renderWorm(run){
   return kit.links.map((g,i)=>{
     const a=kit.body[g.a],b=kit.body[g.b];g.mesh.visible=a.visible&&b.visible;
     if(!g.mesh.visible)return 0;
     const h=a.position,k=b.position;
     g.paint((out,t)=>out.lerpVectors(h,k,t).setZ(-55),()=>8,()=>.46);
     return h.distanceTo(k)
   })
 }
 function markCaptured(run,owner,t){
   if(run!==current||captured.has(owner))return;
   const parts=new Map();let min=Infinity,max=-Infinity,minY=Infinity,maxY=-Infinity,heroTop=Infinity;let core=null;
   for(let i=0;i<run.parts.length;i++){
     const d=run.parts[i];if(d.owner!==owner)continue;
     const q=d.b.getPosition(),x=q.x*S,y=q.y*S,a=d.b.getAngle();
     parts.set(d,[x,y,a]);
     if(!core&&!d.appendage)core=d;
     // Read actual presentation bounds. Measure the full silhouette to seat the toy
     // behind the front rim, including the feet.
     let g=kit.body[i]?.geometry;
     if(!g&&kit.body[i]&&run.hookLab){
       const mesh=kit.body[i],temp=new T.Group();
       for(const o of mesh.children)temp.add(o.clone());
       const B=new T.Box3().setFromObject(temp,true);
       if(Number.isFinite(B.min.x))g={boundingBox:B};
     }
     if(!g)continue;
     if(!g.boundingBox)g.computeBoundingBox();
     const B=g.boundingBox;if(!B)continue;
     for(const u of [B.min.x*d.scale[0],B.max.x*d.scale[0]])for(const v of [B.min.y*d.scale[1],B.max.y*d.scale[1]]){
       const px=x+u*Math.cos(a)+v*Math.sin(a),py=y+u*Math.sin(a)-v*Math.cos(a);
       min=Math.min(min,px);max=Math.max(max,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);
       if(!d.appendage&&(!d.asset||d.asset!=='train'||i===0))heroTop=Math.min(heroTop,py);
     }
   }
   const pose=parts.values().next().value;
   if(!Number.isFinite(min))min=pose[0]-54,max=pose[0]+54;
   if(!Number.isFinite(heroTop))heroTop=pose[1]-30;
   if(!Number.isFinite(minY)){minY=heroTop;maxY=pose[1]+48;}
   const dense=run.targets.length>1,span=Math.max(1,max-min),initialX=(min+max)/2,destX=dense?(owner===0?199:341):270;
   const scale=clamp((dense?145:276)/span,.56,1);
   const cy=(minY+maxY)/2, height=Math.max(64,(maxY-minY)*scale),width=Math.max(55,span*scale*.82);
   // Seat the captured toy visibly inside the open basket mouth so its head/upper body
   // peeks clearly above the front rim (lip + 40), matching Unity SupportBasket.
   const restTop=run.lip-18;
   const floor=restTop+(cy-minY)*scale+height/2;
   const velo=core?.b.getLinearVelocity(),spin=core?.b.getAngularVelocity()??0;
   const sim=BasketSettle.make(planck,{rawY:Math.min(cy,floor-height/2-14),destX,width,height,floor,vx:velo?.x??0,vy:velo?.y??6,spin,
       left:dense?(owner===0?110:267):112,right:dense?(owner===0?273:430):428});
   captured.set(owner,{t,parts,initialX,destX,cy,heroTop,destTop:restTop,scale,sim,pose:null});
 }
 function maskBasket(lip,height){
   // Keep clipping in the same GPU pass as the toy instead of re-layering the
   // WebGL element with a changing CSS clip-path on every camera frame.
   const w=canvas.width,h=canvas.height;
   const edge=Math.round(h*clamp(1-(lip+32)/height,0,1));
   if(edge<=0)return;
   const bottom=Math.round(h*clamp(1-(lip+50)/height,0,1)),side=Math.round(w*.21);
   ren.setScissorTest(true);
   if(bottom>0){ren.setScissor(0,0,w,bottom);ren.clearColor()}
   ren.setScissor(0,bottom,side,edge-bottom);ren.clearColor();
   ren.setScissor(w-side,bottom,side,edge-bottom);ren.clearColor();
   ren.setScissorTest(false);
 }
 function render(run,alpha=1,press=null,step=1/120,cam=0,height=H,quality=1,finish=0,contact=null,lip=run.lip-cam){
   if(run!==current)reset(run);
   const camSnap=Math.round(cam*8)/8;
   cameraSet(height,camSnap,quality);
   let key=run.level+':'+quality+':'+height+':'+camSnap+':'+run.gripState.map(g=>g?.pin??'_').join(',')+':'+press;
   const time=run.time+finish-(1-alpha)*step;
   // Apply the same short compression to the whole rig around the support.
   // This leaves all physics bodies, constraint anchors and grip calculations untouched.
   const age=contact?time-contact.at:1;
   const squash=age>=0&&age<.32&&!captured.size
     ?contact.strength*Math.sin(35*age)*Math.exp(-13*age):0;
   rig.scale.set(1+squash*.55,1-squash,1);
   rig.position.set(squash?-contact.x*squash*.55:0,squash?-contact.y*squash:0,0);
   key+=':'+Math.round(squash*4096)+':'+Math.round(lip*8);
   for(const item of captured.values())item.pose=item.sim.at(Math.max(0,time-item.t));
   for(let i=0;i<run.parts.length;i++){
     const spec=run.parts[i],b=spec.b,j=3*i,q=b.getPosition();
     let x=blend(previous[j],q.x*S,alpha),y=blend(previous[j+1],q.y*S,alpha),angle=blend(previous[j+2],b.getAngle(),alpha);
     const m=kit.body[i],settle=captured.get(spec.owner),caught=settle?.t;
     let scale=1, sxMul=1, syMul=1;
     if(settle){
       // Natural physics drop + soft bounce & gentle landing jiggle inside the basket
       const pose=settle.parts.get(spec),age=Math.max(0,time-settle.t),u=clamp(age/.20,0,1),ease=u*u*(3-2*u);
       const rest=settle.pose;
       scale=blend(1,settle.scale,ease);
       const hitAge=rest.first!==null?Math.max(0,age-rest.first):-1;
       const jiggle=hitAge>=0&&hitAge<.85?Math.sin(hitAge*25)*Math.exp(-hitAge*5.4):0;
       sxMul=1+jiggle*.12;
       syMul=1-jiggle*.12;
       const A=clamp(rest.a,-.52,.52)*ease+jiggle*.05;
       const co=Math.cos(A),si=Math.sin(A);
       const dx=(pose[0]-settle.initialX)*scale,dy=(pose[1]-settle.cy)*scale;
       x=blend(settle.initialX,rest.x,ease)+dx*co-dy*si;
       y=blend(settle.cy,rest.y,ease)+dx*si+dy*co;angle=pose[2]+A;
     }
     m.visible=!spec.spawnAt||run.time>=spec.spawnAt;
     if(m.visible){
       m.position.set(x,-y,0);m.rotation.set(-.020,.018,-angle,'ZXY');
       m.scale.set(spec.scale[0]*scale*sxMul,spec.scale[1]*scale*syMul,spec.scale[2]*scale);
     }
     key+=';'+m.visible+Math.round(x*16)+','+Math.round(y*16)+','+Math.round(angle*2300)+(caught?':'+Math.round(scale*sxMul*512):'');
   }
   if(peel.some(Boolean))key+='@'+Math.round(time*1000);
   if(lastPose!==key){
     let frame=kit.kind==='sticky'?{grips:renderSticky(run,time,press)}:
       kit.kind==='train'?{couplers:renderTrain(run)}:{wormLinkDistance:renderWorm(run)};
     if(kit.kind==='train')for(const g of kit.links)g.mesh.visible=kit.body[0].visible;

     qa={...frame,alpha,renderTime:time,camera:camSnap,displayCaught:[...captured.keys()],capturedPose:[...captured].map(([owner,z])=>({owner,destX:z.destX,destTop:z.destTop,displayScale:z.scale,t:z.t,basket:z.pose}))};
     ren.render(scene,camera);
     maskBasket(lip,height);
     lastPose=key;
   }
 }
 // Three recreates its GPU resources, but a static pose must be submitted again.
 canvas.addEventListener('webglcontextrestored',()=>{lastPose=''});
 return {render,snapPrev,markRelease,markCaptured,stats:()=>({rev:T.REVISION,buffer:[ren.domElement.width,ren.domElement.height],tris:ren.info.render.triangles,draws:ren.info.render.calls,pose:qa,meshSource:'procedural',cachedKits:cache.size,parts:Object.fromEntries(Object.entries(models).map(([n,m])=>[n,Object.keys(m)]))})};
}

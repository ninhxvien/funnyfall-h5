/* Two authored toy trials. Coordinates are board pixels in the designer,
   metres in Planck (+Y down), GLB Y up. No animation clip moves the toys. */
const ToyMechanics=(function(P) {
 const W=540,H=1040, S=54, LIP=925, R=27, HZ=120;
 const vec=(x,y)=>P.Vec2(x/S,y/S);
 const names=['pink','blue','yellow','green','cyan','purple','red','orange'];
 const TAU=Math.PI*2;
 const clamp=(u,a,b)=>Math.max(a,Math.min(b,u));
 const rows=[
   [ // Train. Three actual supports per axle row; pin 2 is the asymmetric release.
     [366,[[162,0],[274,1],[378,0]]],
     [487,[[79,2],[205,1],[332,0],[462,2]]],
     [609,[[135,2],[270,1],[405,2]]],
     [730,[[75,0],[200,1],[340,1],[465,0]]],
     [840,[[132,0],[270,1],[408,2]]]
   ],
   [
     [480,[[108,2],[215,1],[325,1],[432,3]]],
     [599,[[145,3],[270,2],[395,2]]],
     [719,[[79,1],[204,3],[336,3],[461,1]]],
     [839,[[142,0],[270,2],[398,0]]]
   ],
   [ // Independent Grip Lab, not a reference level.
     // Blue witness peg has room below it to see a full foot-first swing.
     [460,[[270,1]]],
     [612,[[88,2],[454,1]]],
     [730,[[117,0],[283,2],[433,0]]],
     [813,[[83,3],[186,0],[337,3],[460,2]]],
     [870,[[126,1],[261,3],[412,3]]]
   ]
 ];
 // L11 reference-led extended course. Peg locations below the tutorial are authored.
 const frogPins=[
   [77,498,1],[365,536,1],[444,666,1],[75,668,1],[178,787,2],[353,844,2],[73,922,1],[246,977,0],[430,1050,0],[110,1132,2],[310,1185,0],[457,1234,2],[169,1307,2],[338,1370,1],[88,1440,0],[242,1484,1],[426,1538,0],[124,1610,2],[329,1675,2],[448,1744,1],[190,1774,1],[76,1866,0],[365,1895,2],[235,1982,0],[449,2016,0],[110,2090,1],[310,2131,2],[190,2219,1],[420,2240,1],[260,2300,2]
 ];
 const shapes={
 crab:[
  [-7,11,24],[-24,10,18],[11,11,18],[-19,-28,11],[8,-25,11],[-71,-26,23],[66,-14,23],
  [[-71,-17],[-30,-5],[-31,12],[-64,3]],[[17,-3],[69,-9],[64,8],[15,13]],
  [[-91,-32],[-85,-54],[-70,-43],[-55,-36],[-45,-41],[-48,-13],[-83,-12]],
  [[45,-26],[80,-39],[86,-24],[81,-1],[50,1]],
  [[-29,12],[-38,6],[-55,13],[-66,31],[-60,34],[-36,20]], [[-32,21],[-18,19],[-13,54],[-23,54]], [[0,17],[15,23],[26,49],[22,60],[4,57]]
 ],
 pony:[
  [-48,-17,23],[-55,9,15],[-76,-28,13],[49,-52,22],[75,-39,14],
  [[-55,-29],[-35,-50],[-11,-34],[8,-13],[32,-48],[57,-44],[66,-12],[30,32],[-6,19],[-22,-2]],
  [[29,19],[44,-19],[67,-23],[69,30],[41,29]],
  [[-2,6],[20,-2],[31,59],[25,73],[4,74]]
 ],
 sticky:[
  [-3,-23,36],[-3,10,36],[-59,-71,14],[61,-72,14],[-45,71,14],[59,66,14],
  [[-70,-55],[-53,-63],[-45,-41],[-21,-17],[-26,-1],[-60,-28]],
  [[22,-13],[51,-61],[61,-57],[54,-29],[32,-8]],
  [[-30,17],[-10,29],[-39,71],[-55,56],[-49,38]],
  [[9,18],[30,16],[53,36],[61,64],[40,67]]
 ],
 engine:[
  [[-69,32],[-51,-17],[-51,-47],[-24,-46],[-30,-20],[2,-15],[2,-40],[69,-40],[61,24],[48,35]],
  [-35,30,17],[3,30,18],[43,26,23]
 ],
 horse:[
  [[-91,-61],[-76,-78],[-43,-80],[-30,-37],[-65,-15],[-84,-21]],
  [[-61,-63],[-40,-74],[-24,-54],[-9,-26],[46,-26],[56,-12],[43,16],[-41,6]],
  [[-40,-9],[-21,-1],[-56,50],[-72,41]],
  [[35,1],[55,-8],[80,42],[63,50]],
  [[52,-29],[64,-43],[78,-41],[89,-21],[85,5],[68,13],[57,-7]],
  [[-88,31],[-35,56],[-40,78],[-93,50]], [[-44,54],[44,54],[46,77],[0,85],[-46,77]],
  [[88,31],[93,50],[40,78],[35,56]], [-80,42,11],[80,42,11]
 ],
 truck:[
  [[-91,34],[-91,-5],[-82,-16],[-68,-18],[-58,-49],[-46,-55],[-12,-56],[-10,33]],
  [[-16,-33],[83,-33],[91,-27],[91,30],[82,34],[-16,34]],
  [-54,37,22],[52,37,22]],
 star:Array.from({length:5},(_,k)=>{
  let a=-Math.PI/2+k*TAU/5;
  return [[0,0],[36*Math.cos(a-.63),36*Math.sin(a-.63)],[64*Math.cos(a-.13),64*Math.sin(a-.13)],[69*Math.cos(a),69*Math.sin(a)],[64*Math.cos(a+.13),64*Math.sin(a+.13)],[36*Math.cos(a+.63),36*Math.sin(a+.63)]]
 }),
};

 const bounds={train:[-2.5812824,-.65,1.77,.68],worm:[-1.985,-.38,1.4275,.7195],cow:[-.9883543,-1.162914,.9883543,1.3418238],truck:[-.965574,-.579344,.928197,.604262],star:[-.75,-.734305,.743697,.731092],horse:[-.977276,-.873417,.99643,.873506],crab:[-1.355235,-1.344932,1.443438,1.185323]};
 // Video-led angle envelope; not decoded original tuning. Preserve strict
 // fixtures for controls and don't alter turns for rigid toy families.
 const linkMotion={
   train:{turnDamping:.52,returnRate:1.18,torque:.38,limit:.78},
   worm:{turnDamping:.50,returnRate:.95,torque:.13,limit:.79},
 };
 const normalizedToy=n=>n==='caterpillar'?'worm':n;
 function poseBounds(asset,w,h){
   const f=bounds[asset];return {pivot:[(f[0]+f[2])*.5,(f[1]+f[3])*.5],sx:w/(f[2]-f[0]),sy:h/(f[3]-f[1])};
 }
 class Run {
   constructor(stage, notify=()=>{}, regrab=false){
     this.frog=stage===3;
     this.board=typeof stage==='object'?stage:null;
     this.stage=this.board?0:stage;
     this.visual=this.board?'video':stage?'sticky':'train';
     this.level=this.board?.level??(this.frog?'sticky11':regrab?'grip':stage?'sticky':'train');
     this.hookLab=!!this.board?.snag;this.hookContacts=new Map();this.hookWitness=[];
     this.lip=this.board?.floor??(this.frog?2480:LIP);this.captures=[];this.targets=[];
     this.regrab=this.frog||(!this.board&&!!stage&&regrab);this.gripState=[null,null];this.grabQueue=[];this.grabAfter=[0,0];this.notify=notify;this.time=0;this.moves=0;this.mode='live';this.tray=[];this.pins=[];this.parts=[];this.links=[];this.seq=0;this.matches=0;this.seventh=0;this.grips=[null,null];this.rigDrops=[];this.free=true;this.log=[];this.contact=0;this.fault=false;this.caught=0;
     const w=this.w=new P.World(P.Vec2(0,this.board?40:33));
     const env=w.createBody();
     function wall(x,y,hw,hh,a=0){env.createFixture(P.Box(hw/S,hh/S,vec(x,y),a),{friction:.1,restitution:.05})}
     if(this.frog){
       const f=this.lip;
       for(const [a,b,c,d] of [[30,195,510,195],[30,195,30,f-74],[510,195,510,f-74],[30,f-74,79,f],[510,f-74,461,f],[79,f,79,f+410],[461,f,461,f+410],[63,f+329,477,f+329]]){
         env.createFixture(P.Edge(vec(a,b),vec(c,d)),{friction:.23,restitution:.10});
       }
       this.scale=85;this.origin=[250,408];this.rotation=-.84;
       this.targets.push({index:0,name:'sticky',radius:181});
       this.sticky();
       for(const [x,y,c] of frogPins)this.pin(x,y,c);
     }else if(this.board){
       const f=this.lip;
       for(const [a,b,c,d]of [[30,-410,30,f-74],[510,-410,510,f-74],[30,f-74,79,f],[510,f-74,461,f],[79,f,79,f+410],[461,f,461,f+410],[63,f+329,477,f+329]]){
         env.createFixture(P.Edge(vec(a,b),vec(c,d)),{friction:.23,restitution:.12});
       }
       this.scale=58;this.origin=[270,110];this.rotation=0;
       this.pinRadius=this.hookLab?clamp((this.board.toys[0]?.scale??56)*.246,13,18.2):22.4;
       for(const row of this.board.pins){
         const [x,y,c,...rest]=row,stack=(Array.isArray(c)?c:[c,...rest]).map(n=>names.indexOf(n));
         if(stack.some(n=>n<0)||!stack.length)throw Error('Unexpected pin colour path');
         this.pin(x,y,stack[0],-1,stack);
       }
       for(const spec of this.board.toys)this.videoToy(spec);
     }else{
     wall(12,H/2,12,H);wall(W-12,H/2,12,H);wall(270,112,300,60);wall(270,1255,300,35);
     wall(34,876,65,9,.87);wall(506,876,65,9,-.87);
     wall(63,1070,12,155);wall(477,1070,12,155);
     this.scale=stage?85:68;this.rotation=0;this.targets.push({index:0,radius:stage?235:190});
     if(stage){
       this.origin=this.regrab?[246,358]:[270,347];
       (this.regrab?[]:[0,0,1,1,2,3]).forEach((c,i)=>this.tray.push({id:++this.seq,c,x:slot(i),y:138,t:1,fly:false,idx:i}));
       this.sticky();
     }else{this.origin=[297,266];this.train()}
     for(const [y,items] of rows[this.regrab?2:stage])for(const [x,c] of items)this.pin(x,y,c);
     }
     // Resting supports can produce substantial normal impulse. Preserve raw
     // telemetry but only trigger sound/particles on a fresh, closing contact.
     this.contacts=[];const entering=new WeakMap();
     w.on('begin-contact',c=>{
       const m=c.getWorldManifold(null);if(!m||!m.pointCount)return;
       const a=c.getFixtureA().getBody(),b=c.getFixtureB().getBody();
       const u=a.getLinearVelocityFromWorldPoint(m.points[0]),v=b.getLinearVelocityFromWorldPoint(m.points[0]);
       const vClose=Math.max(0,(u.x-v.x)*m.normal.x+(u.y-v.y)*m.normal.y);
       entering.set(c,vClose);
       if(this.regrab&&this.moves&&vClose>.37&&!this.grips.some(Boolean)&&this.time>=this.grabOpen){
         const ca=c.getFixtureA().getUserData(),cb=c.getFixtureB().getUserData();
         const limb=ca?.pad??cb?.pad,pin=ca?.pin??cb?.pin;
         if(limb!==undefined&&pin!==undefined&&this.time>=this.grabAfter[limb]&&this.pins[pin]?.heldBy<0){
           this.grabQueue.push({limb,pin,vClose});
         }
       }
     });
     w.on('end-contact',c=>{
       entering.delete(c);
       const h=this.hookContacts.get(c);if(h&&h.qualified&&!h.released){
         h.released=true;
         this.emit('hook-slip',{pin:h.pin,part:h.part,duration:+(this.time-h.start).toFixed(3)});
       }
       this.hookContacts.delete(c);
     });
     w.on('post-solve',(c,j)=>{
       const n=j.normalImpulses[0],v=entering.get(c)||0;entering.delete(c);
       if(this.hookLab&&n>0.001&&!this.hookContacts.has(c)){
         const a=c.getFixtureA().getUserData(), b=c.getFixtureB().getUserData();
         const part=a?.hookPart??b?.hookPart,pin=a?.pin??b?.pin;
         if(part&&pin!==undefined)this.hookContacts.set(c,{pin,part,start:this.time,qualified:false});
       }
       if(n<1.8)return;
       const objects=[c.getFixtureA(),c.getFixtureB()].map(f=>f.getBody().getUserData()||'boundary');
       if(v>.86||this.time>=(this.logAt||0)){
         this.logAt=this.time+.14;this.contacts.push({t:+this.time.toFixed(3),impulse:+n.toFixed(3),approach:+v.toFixed(2),objects});
         if(this.contacts.length>36)this.contacts.shift();
       }
       if(v>.86&&n>this.contact){this.contact=n;this.contactName=objects;this.approach=v}
     });
   }
   emit(type,data={}){const e={type,t:+this.time.toFixed(3),...data};this.log.push(e);if(this.log.length>150)this.log.shift();this.notify(e)}
   world(x,y){
     const a=this.rotation||0,c=Math.cos(a),s=Math.sin(a),v=x*(this.sx||this.scale),w=-y*(this.sy||this.scale);
     return vec(this.origin[0]+c*v-s*w,this.origin[1]+s*v+c*w);
   }
   part(name,x,y,groups=[name]){
     const aMotion=this.board&&linkMotion[this.unitAsset];
     const b=this.w.createDynamicBody({position:this.world(x,y),angle:this.rotation||0,linearDamping:.16,angularDamping:aMotion?.turnDamping??.75,bullet:true});
     b.setUserData(name);const d={b,name,pivot:[x,y],groups,asset:this.unitAsset||null,owner:this.unitIndex??0,scale:[this.sx||this.scale,this.sy||this.scale,this.sx||this.scale]};this.parts.push(d);let k=d.scale[0]/S,l=d.scale[1]/S;
     const f=(shape,density)=>b.createFixture(shape,{density,filterGroupIndex:-2-d.owner,friction:.35,restitution:.19});
     d.circle=(X,Y,r,m=1)=>f(P.Circle(P.Vec2((X-x)*k,(y-Y)*l),r*Math.min(k,l)),m);
     d.box=(X,Y,width,height,a=0,m=1)=>f(P.Box(width*k*.5,height*l*.5,P.Vec2((X-x)*k,(y-Y)*l),a),m);
     d.polygon=(coords,m=1)=>f(P.Polygon(coords.map(([u,v])=>P.Vec2((u-x)*k,(y-v)*l))),m);
     return d;
   }
   pin(x,y,c,side=-1,stack=[c]){
     let b=this.w.createBody({position:vec(x,y)});b.createFixture(P.Circle((this.board?this.pinRadius:R)/S),{isSensor:side>=0,friction:.31,restitution:.1});
     b.setUserData('button_'+this.pins.length);const p={b,c,stack,id:this.pins.length,x,y,side,heldBy:-1,live:true};b.getFixtureList().setUserData({pin:p.id});this.pins.push(p);return p;
   }
   videoToy(spec){
     const n=normalizedToy(spec.name), index=this.targets.length;
     this.targets.push({index,name:n,radius:spec.radius,caughtAt:0});
     this.unitAsset=n;this.unitIndex=index;
     if(this.hookLab&&(this.board.atelier?atelierRigs[n]:SnagArts.rigs[n])){this.snagActor(n,spec);return}
     const d=poseBounds(n,spec.w,spec.h);
     const twoCow=n==='cow'&&this.board.level===8&&this.board.sourceGridId==null;
     // L3 leans 10° less on entry so its new left hoof meets the first
     // support before the body flips over. In L8 the video shows the worm
     // arriving first and the cow above/right, not intersecting at t=0.
     const a=this.rotation=((spec.angle||0)+(twoCow?-172:n==='cow'?10:0))*Math.PI/180,u=Math.cos(a),v=Math.sin(a);
     if(n==='train'||n==='worm')this.sx=this.sy=d.sx;
     else this.sx=d.sx,this.sy=d.sy;
     // Observed rest pose is a witness, not a valid initial solver transform.
     // Lift the train/head clear of the first row; let gravity establish rest.
     let lift=n==='train'?102:n==='worm'?82:twoCow?156:n==='cow'?17:0;
     const mx=d.pivot[0]*this.sx,my=-d.pivot[1]*this.sy;
     this.origin=[spec.x+(twoCow?106:0)-u*mx+v*my,spec.y-lift-v*mx-u*my];
     if(n==='train'){this.train();return}
     if(n==='cow'){
       const before=this.parts.length;
       this.cow(d.pivot);
       if(twoCow){
         const time=.42,parts=this.parts.slice(before);
         for(const p of parts){p.spawnAt=time;p.b.setActive(false);}
         this.rigDrops.push({time,parts});
       }
       return;
     }
     if(n==='crab'){this.crab();return}
     if(n==='worm'){
       const pts=[[-1.56,.11],[-.93,-.052],[-.49,-.061],[-.027,-.066],[.42,-.063],[.88,-.067],[1.26,-.078]];
       const parts=[];
       pts.forEach(([x,y],j)=>{
         const key=j===0?'head':'segment_'+String(j).padStart(2,'0');
         let p=this.part(key,x,y);
         p.circle(x,y+(j===0?-.026:0),j===0?.38:j===6?.16:.204,j===0?1.2:.72);
         if(!j){p.circle(x-.16,y+.315,.15,.43);p.circle(x+.12,y+.365,.13,.41)}
         parts.push(p);
         if(j){
           const t=pts[j-1],f=linkMotion.worm;
           const travel=f.limit+(.060*(j-1)/5);
           this.join(parts[j-1],p,(x+t[0])*.5,(y+t[1])*.5,travel,'worm_'+j,{...f,torque:f.torque*(1-(j-1)*.063)});
         }
       });return;
     }
     const part=this.part(n,d.pivot[0],d.pivot[1],['*']);
     const fs=shapes[n],aW={truck:190,star:150,horse:197,crab:190}[n],aH={truck:123,star:149,horse:172,crab:125}[n];
     const k=(bounds[n][2]-bounds[n][0])/aW,l=(bounds[n][3]-bounds[n][1])/aH;
     const center=part.pivot;
     for(const f of fs){
       if(typeof f[0]==='number')part.circle(center[0]+f[0]*k,center[1]-f[1]*l,f[2]*Math.min(k,l),.87);
       else part.polygon(f.map(([x,y])=>[center[0]+x*k,center[1]-y*l]),.87);
     }
   }
   snagActor(id,spec){
     this.origin=[spec.x,spec.y];
     this.rotation=(spec.angle||0)*Math.PI/180;
     this.sx=this.sy=spec.scale;
     const refs=new Map();
     for(const x of (this.board.atelier?atelierRigs[id]:SnagArts.rigs[id])){
       const p=this.part(x.id,...x.pivot,[x.id]);p.appendage=!!x.parent;p.hookZone=x.hookZone;
       refs.set(x.id,p);
       p.b.setAngularDamping(x.parent?.83:1.06);
       for(const shape of x.colliders){
         let fix;
         const density=x.density??(x.parent?.76:1.20);
         if(typeof shape[0]==='number')fix=p.circle(x.pivot[0]+shape[0],x.pivot[1]+shape[1],shape[2],density);
         else fix=p.polygon(shape.map(([a,b])=>[a+x.pivot[0],b+x.pivot[1]]),density);
         if(x.parent)fix.setUserData({hookPart:x.id});
         fix.setRestitution(x.restitution??(x.parent?.10:.18));fix.setFriction(x.friction??.43);
       }
       if(x.parent){
         const parent=refs.get(x.parent);
         if(!parent)throw Error('Missing parent '+x.parent);
         this.join(parent,p,...x.pivot,x.limit??.73,'snag_'+x.id,{torque:x.torque??.29,returnRate:x.spring??2.25});
       }
     }
   }
   scaleHook(){return this.board?.toys[0]?.scale??58;}
   recognizeHooks(){
     if(!this.hookLab)return;
     for(const [c,h] of this.hookContacts){
       if(h.qualified||!c.isTouching()||this.time-h.start<.20)continue;
       const pin=this.pins[h.pin],body=this.parts[0].b.getPosition(),limb=this.parts.find(x=>x.name===h.part);
       if(!pin?.live||!limb||body.y*S<=pin.y+13||Math.abs(body.x*S-pin.x)>159)continue;
       if(limb.hookZone){
         const [x,y,r]=limb.hookZone,c=limb.b.getWorldPoint(vec(x*this.scaleHook(),-y*this.scaleHook()));
         if(Math.hypot(c.x*S-pin.x,c.y*S-pin.y)>r*this.scaleHook()+this.pinRadius)continue;
       }
       h.qualified=true;
       const old=this.hookWitness.at(-1);
       if(old?.pin===h.pin&&this.time-old.t<.28)continue;
       const data={pin:h.pin,part:h.part,x:pin.x,y:pin.y,t:this.time};
       this.hookWitness.push(data);this.emit('hook',data);
     }
   }
   join(a,b,X,Y,limit,name,feel=null){
     let j=this.w.createJoint(P.RevoluteJoint({enableMotor:true,maxMotorTorque:feel?.torque??1.75,enableLimit:true,lowerAngle:-limit,upperAngle:limit,collideConnected:false},a.b,b.b,this.world(X,Y)));
     this.links.push({j,name,pivot:[X,Y],a,b,owner:a.owner,returnRate:feel?.returnRate??3.8});return j;
   }
   crab(){
     // Rest-frame mesh and contact shapes share the same authoring plane.
     // Source contours are stored in (u,v) from the 343×314 reference crop.
     const xy=(x,y)=>[(x-171.5)/100,(157-y)/100];
     const shell=this.part('crab',...xy(187,196),['shell','eye_L','eye_R']);
     shell.b.setAngularDamping(.59);
     const circle=(b,x,y,r,d=1)=>b.circle(...xy(x,y),r/100,d);
     const tube=(b,x,y,u,v,width,d)=>{
       const A=xy(x,y),B=xy(u,v);
       b.box((A[0]+B[0])/2,(A[1]+B[1])/2,(Math.hypot(u-x,v-y)+9)/100,width/100,Math.atan2(v-y,u-x),d);
     };
     circle(shell,165,207,30,1.1);circle(shell,192,193,35,1.36);circle(shell,223,188,26,1);
     circle(shell,136,143,14,.52);circle(shell,182,123,14,.51);
     const flex=(a,b,x,y,lim,torque,k,name)=>this.join(a,b,...xy(x,y),lim,name,{torque,returnRate:k});
     for(const [side,x,y,cx,cy] of [['L',143,196,83,168],['R',221,165,273,130]]){
       const arm=this.part('arm_'+side,...xy(x,y),['arm_'+side]),claw=this.part('claw_'+side,...xy(cx,cy),['claw_'+side]);
       arm.appendage=claw.appendage=true;
       tube(arm,x,y,cx,cy,23,.82);circle(arm,cx,cy,14,.70);
       if(side==='L'){circle(claw,57,128,19,.85);circle(claw,75,151,24,.86);circle(claw,109,151,17,.78);}
       else{circle(claw,291,80,19,.89);circle(claw,280,110,23,.83);circle(claw,248,112,17,.75);}
       flex(shell,arm,x,y,.52,.42,3.15,'crab_arm_'+side);
       flex(arm,claw,cx,cy,.39,.25,3.35,'crab_claw_'+side);
     }
     for(const [name,x,y,u,v] of [
       ['leg_L1',139,218,105,255],['leg_L2',154,229,130,275],['leg_L3',173,236,178,273],
       ['leg_R1',229,217,221,255],['leg_R2',239,204,271,251],['leg_R3',229,173,274,145],
     ]){
       const b=this.part(name,...xy(x,y),[name]);b.appendage=true;
       tube(b,x,y,u,v,13,.70);circle(b,u,v,8,.66);
       flex(shell,b,x,y,.60,.15,4.1,'crab_'+name);
     }
   }
   cow(pivot){
     // GLB shoulder/hip coordinates match Art/build_art.py, XY +Y up. Use
     // separate physical bodies, not an animation clip or a tween after a tap.
     const trunk=this.part('cow',pivot[0],pivot[1],['body','head']);
     trunk.b.setAngularDamping(1.10);
     const hull=(part,pts,density)=>part.polygon(pts,density);
     hull(trunk,[[-.26,-.33],[.26,-.33],[.338,-.17],[.277,.259],[.17,.389],[-.17,.389],[-.277,.259],[-.338,-.17]],1.74);
     hull(trunk,[[-.18,.404],[.18,.404],[.322,.56],[.363,.838],[.281,1.054],[.105,1.175],[-.225,1.108],[-.349,.865]],1.21);
     // Rounded ear tips and horns follow the solid head.
     for(const sign of [-1,1]){
       hull(trunk,[[.31,.907],[.55,.90],[.599,.959],[.538,1.052],[.39,1.089],[.31,1.028]].map(([x,y])=>[x*sign,y]),.50);
       trunk.circle(sign*.23,1.205,.086,.48);
     }
     for(const [side,s] of [['L',-1],['R',1]]){
       for(const [pose,px,py,rest,low,high,initial,maxTorque]of[
         ['arm',s*.209,.282,s*.26,s>0?-1.27:-1.04,s>0?1.04:1.27,s*.24,.34],
         ['leg',s*.190,-.266,-s*.13,s>0?-1.15:-.39,s>0?.39:1.15,-s*.105,.29]
       ]){
         const key=pose+'_'+side,limb=this.part('cow_'+key,px,py,[key]);
         // Outline approximates the actual toy padded capsule and hoof. A small
         // inset inside the shell avoids clicking before visible contact.
         const outline=pose==='arm'?
            [[.20,.21],[.25,.173],[.941,.160],[.977,.199],[.978,.360],[.946,.407],[.25,.392],[.20,.350]].map(([x,y])=>[x*s,y]):
            [[.083,-.28],[.063,-.350],[.068,-1.084],[.114,-1.155],[.300,-1.155],[.347,-1.103],[.335,-.36],[.282,-.280]].map(([x,y])=>[x*s,y]);
         const fixture=hull(limb,outline,pose==='arm'?.82:.90);
         fixture.setRestitution(.085);fixture.setFriction(.31);
         limb.b.setAngularDamping(1.65);limb.b.setLinearDamping(.22);
         limb.b.setAngle(trunk.b.getAngle()+initial);
         // Independent collision with pegs, worm and walls; filterGroupIndex
         // on part() excludes only the other components of the SAME cow.
         const j=this.w.createJoint(P.RevoluteJoint({
           referenceAngle:0,enableLimit:true,lowerAngle:low,upperAngle:high,
           collideConnected:false,enableMotor:true,maxMotorTorque:maxTorque
         },trunk.b,limb.b,this.world(px,py)));
         this.links.push({j,a:trunk,b:limb,pivot:[px,py],name:'cow_'+key,owner:trunk.owner,cowRest:rest});
         // Peg reach and camera stay centered on the core, as with the rigid v4
         // cow, instead of growing the legal area when a hoof swings outward.
         limb.appendage=true;
       }
     }
   }
   train(){
     let a=this.part('engine',-1.85,0),b=this.part('middle',-.34,0),c=this.part('rear',1.12,0);
     a.box(-1.84,.016,1.23,.55);a.box(-1.61,.39,.82,.53);a.box(-2.22,.41,.27,.45);
     for(const [x,r] of [[-2.19,.2],[-1.83,.22],[-1.39,.28]])a.circle(x,-.37,r,.65);
     b.box(-.34,-.09,1.09,.57);for(const x of [-.64,-.04])b.circle(x,-.37,.19,.75);
     c.box(1.12,.042,1.22,.69);for(const x of [.76,1.50])c.circle(x,-.37,.205,.75);
     const f=this.board?linkMotion.train:null;
     this.join(a,b,-.98,-.153,f?.limit??.58,'coupler_1',f);
     this.join(b,c,.30,-.16,f?.limit??.58,'coupler_2',f);
   }
   // Two segments per limb. Body X/Z pivots are the authored GLB coordinates;
   // lower body uses the real pad collider centre, not a marker snapped to a pin.
   sticky(){
     const torso=this.part('body',0,0,['body','head']);
     torso.circle(0,-.10,.58,1.35);torso.circle(0,.40,.476,.93);
     this.gripLimbs=[];this.gripJoints=[];
     this.grips=[null,null,null,null];this.gripState=this.grips.slice();this.grabAfter=[0,0,0,0];this.grabOpen=0;
     const revolute=(a,b,at,low,high,torque,k,damping)=>{
       const j=this.w.createJoint(P.RevoluteJoint({enableMotor:true,maxMotorTorque:torque,enableLimit:true,lowerAngle:low,upperAngle:high,collideConnected:false},a.b,b.b,this.world(...at)));
       this.gripJoints.push({j,k,damping,a,b});return j;
     }
     for(let i=0;i<4;i++){
       const s=i%2?1:-1,side=s>0?'R':'L',foot=i>=2,pad=foot?'foot_'+side:'palm_'+side;
       const root=foot?[s*.325,-.438]:[s*.442,.174],hinge=foot?[s*.587,-.656]:[s*.834,.382],end=foot?[s*.76,-.90]:[s*1.15,.76];
       const upper=this.part((foot?'thigh_':'upper_arm_')+side,...root,[]),lower=this.part((foot?'shin_':'forearm_')+side,...hinge,[]);
       const sleeve=(b,a,c,width,density)=>{
         const dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy);
         b.box((a[0]+c[0])*.5,(a[1]+c[1])*.5,l+.05,width,-Math.atan2(dy,dx),density);
       };
       sleeve(upper,root,hinge,foot?.255:.244,1.17);
       upper.circle(hinge[0],hinge[1],foot?.126:.115,.65);
       sleeve(lower,hinge,end,foot?.239:.225,1.07);
       const radius=.215;
       lower.circle(end[0],end[1],radius,.95).setUserData({pad:i});
       const local=vec((end[0]-hinge[0])*this.scale,(hinge[1]-end[1])*this.scale);
       revolute(torso,upper,root,foot?-.93:-1.24,foot?.93:1.24,foot?13:12,foot?7.2:6.6,.35);
       revolute(upper,lower,hinge,s<0?-.92:-1.19,s<0?1.19:.92,foot?8:7,foot?8.1:7.5,.30);
       this.gripLimbs.push({i,side,foot,pad,root,hinge,end,radius,upper,lower,local});
       if(!foot&&(!this.regrab||i===1)){
         const pad=this.world(...end),distance=(R+radius*this.scale-.5)/S;
         const dx=this.frog?0:this.regrab?-.58:.34*s,dy=Math.sqrt(1-dx*dx);
         const x=(pad.x+dx*distance)*S,y=(pad.y-dy*distance)*S;
         const peg=this.pin(x,y,this.frog?1:(i?3:0),i);this.attach(i,peg,'initial');
       }
     }
   }
   attach(side,p,kind){
     const part=this.gripLimbs[side],pad=part.lower.b.getWorldPoint(part.local),center=p.b.getPosition();
     // A pivot at centre fixes a point *outside the orange pad*. The pad itself
     // stays eccentric at rim radius. The whole limb may rotate around the peg.
     this.grips[side]=this.w.createJoint(P.RevoluteJoint({collideConnected:false},p.b,part.lower.b,center));
     p.heldBy=side;
     const dx=pad.x-center.x,dy=pad.y-center.y,d=Math.hypot(dx,dy)||1;
     this.gripState[side]={pin:p.id,kind,x:p.x+R*dx/d,y:p.y+R*dy/d,offset:S*d,limb:part.pad};
   }
   settleGrabs(){
     if(!this.grabQueue.length)return;
     this.grabQueue.sort((a,b)=>b.vClose-a.vClose||a.pin-b.pin||a.limb-b.limb);
     // This reference lab exercises a single transfer. Never attach two pads in
     // one step, or pin the animal with two transient contacts on the same peg.
     if(!this.grips.some(Boolean)&&this.time>=this.grabOpen){
       for(const {limb,pin,vClose} of this.grabQueue){
         const p=this.pins[pin];if(!p?.live||p.heldBy>=0||this.time<this.grabAfter[limb])continue;
         const part=this.gripLimbs[limb],pad=part.lower.b.getWorldPoint(part.local),dist=Math.hypot(pad.x*S-p.x,pad.y*S-p.y);
         const nominal=R+part.radius*this.scale;
         if(dist<nominal-4.2||dist>nominal+3.0)continue;
         this.attach(limb,p,'rim');
         const g=this.gripState[limb];this.emit('latch',{side:limb,limb:part.pad,pin,x:g.x,y:g.y,offset:+g.offset.toFixed(2),v:+vClose.toFixed(2)});
         break;
       }
     }
     this.grabQueue.length=0;
   }
   active(p){
     if(!p.live||this.mode!=='live'||this.tray.length>=7||this.erase)return false;
     if(p.heldBy>=0)return true;
     if(this.frog){
       if(!this.moves)return false;
       const q=this.parts[0].b.getPosition();
       return Math.hypot(q.x*S-p.x,q.y*S-p.y)<242;
     }
     if(!this.regrab&&this.grips.some(Boolean))return false;
     if(this.board){
       const reach=(pin)=>this.parts.some(a=>{
         const g=this.targets[a.owner];if(g.caughtAt||a.appendage||(a.spawnAt&&this.time<a.spawnAt))return false;
         const q=a.b.getPosition(),lim=g.radius;
         return Math.hypot(q.x*S-pin.x,q.y*S-pin.y)<lim;
       });
       return reach(p);
     }
     let nearest=1e10;
     for(const a of this.parts){const q=a.b.getPosition();nearest=Math.min(nearest,Math.hypot(q.x*S-p.x,q.y*S-p.y))}
     if(nearest<(this.stage?235:190))return true;
     // An awkward resting pose must not leave only unreachable pins.
     return !this.pins.some(z=>z.live&&this.parts.some(a=>{const q=a.b.getPosition();return Math.hypot(q.x*S-z.x,q.y*S-z.y)<(this.stage?235:190)}));
   }
   remove(id,screenY=null){
     const p=this.pins[id];if(!p||!this.active(p))return false;
     if(this.hookLab){
       const holds=[...this.hookContacts.values()].filter(h=>h.pin===id&&h.qualified&&!h.released);
       if(holds.length&&!p.stack.slice(1).length)for(const h of holds){
         h.released=true;
         this.emit('hook-release',{pin:id,part:h.part,duration:+(this.time-h.start).toFixed(3)});
       }
     }
     const hand=p.heldBy;
     if(hand>=0){this.w.destroyJoint(this.grips[hand]);this.grips[hand]=null;this.gripState[hand]=null;p.heldBy=-1;this.grabAfter[hand]=this.time+.115;this.grabOpen=this.time+(this.frog?.020:.040);this.emit('release',{side:hand,limb:this.gripLimbs[hand].pad,pin:id})}
     const top=p.y-(p.stack.length-1)*9,c=p.stack.shift();
     if(!p.stack.length){this.w.destroyBody(p.b);p.b=null;p.live=false}else p.c=p.stack[0];
     this.moves++;
     for(const a of this.parts)a.b.setAwake(true);
     let idx=this.tray.map(t=>t.c).lastIndexOf(c)+1;if(!idx)idx=this.tray.length;
     const sy=screenY??top;
     this.tray.splice(idx,0,{id:++this.seq,c,x:p.x,y:sy,fromX:p.x,fromY:sy,t:0,dur:clamp(.28+(sy-240)*.00029,.28,.47),fly:true});
     this.emit('tap',{id,c,x:p.x,y:top,screenY:sy,left:p.stack.length,support:p.live,n:this.tray.length});
     return true;
   }
   rescue(){
     if(this.mode!=='full'||!this.free)return false;
     this.free=false;this.mode='live';this.tray.splice(-3);this.emit('free',{n:this.tray.length});return true;
   }
   advance(dt){
     if(this.mode!=='live')return;
     this.time+=dt;this.contact=0;
     if(this.frog&&!this.moves)return; // exact authored initial pose stays still under the tutorial
     while(this.rigDrops.length&&this.time>=this.rigDrops[0].time){
       for(const p of this.rigDrops.shift().parts){p.b.setActive(true);p.b.setAwake(true);}
     }
     for(const {j,cowRest,returnRate=3.8} of this.links){
       // Very weak, damped return at hips/shoulders. Contact and gravity lead.
       if(cowRest!==undefined)j.setMotorSpeed(clamp((cowRest-j.getJointAngle())*2.6-.23*j.getJointSpeed(),-3.6,3.6));
       else j.setMotorSpeed(-j.getJointAngle()*returnRate);
     }
     if(this.gripJoints)for(const {j,k,damping} of this.gripJoints)j.setMotorSpeed(clamp(-j.getJointAngle()*k-j.getJointSpeed()*damping,-10,10));
     this.w.step(dt,12,6);this.recognizeHooks();
     if(this.frog&&!this.grips.some(Boolean)&&this.time>=this.grabOpen){
       // The stepped contact can be slow, and a body may be touching already
       // when the release window opens. Inspect active touching contacts too.
       for(const part of this.gripLimbs)for(let e=part.lower.b.getContactList();e;e=e.next){
         const c=e.contact;if(!c.isTouching()||!c.isEnabled())continue;
         const fa=c.getFixtureA(),fb=c.getFixtureB();
         const a=fa.getUserData(),b=fb.getUserData();
         const pin=a?.pin??b?.pin, pad=a?.pad??b?.pad;
         if(pad===part.i&&pin!==undefined&&this.time>=this.grabAfter[pad]&&this.pins[pin]?.heldBy<0){
           this.grabQueue.push({limb:pad,pin,vClose:0});
         }
       }
     }
     if(this.regrab)this.settleGrabs();
     if(this.contact>1.8&&this.time>(this.bumpAt||0)){this.bumpAt=this.time+.15;this.emit('bump',{v:Math.min(10,this.contact),objects:this.contactName,approach:+this.approach.toFixed(2)})}
     for(let i=0;i<this.tray.length;i++){
       let t=this.tray[i],goal=slot(i);
       if(t.fly){
         t.t=Math.min(1,t.t+dt/t.dur);let u=1-(1-t.t)**2,k=Math.sin(t.t*Math.PI);
         t.x=t.fromX+(goal-t.fromX)*u+k*(t.fromX<270?45:-45);t.y=t.fromY+(138-t.fromY)*u-k*38;
         if(t.t>=1){t.fly=false;t.arrived=this.time;this.emit('land',{c:t.c,x:goal,i})}
       }else t.x+=(goal-t.x)*(1-Math.exp(-22*dt));
     }
     if(this.erase&&this.time>=this.erase){this.erase=0;this.tray=this.tray.filter(t=>!t.burst)}
     const unsettled=this.tray.some(t=>t.fly);
     if(!unsettled&&!this.erase){
       let match=false;
       for(let c=0;c<names.length;c++){
         const triple=this.tray.filter(t=>t.c===c);
         if(triple.length>=3){
           match=true;for(const t of triple.slice(0,3))t.burst=this.time;
           if(this.tray.length===7)this.seventh++;
           this.matches++;this.emit('triple',{c,x:triple[1].x,seventh:this.tray.length===7});
         }
       }
       if(match)this.erase=this.time+.225;
       else if(this.tray.length===7){this.mode='full';this.emit('full');return}
     }
     // Consume each toy exactly once. All its linked bodies must clear
     // the physical mouth; neither a pin match nor a front wheel wins.
     if(this.board){
       for(const target of this.targets){
         if(target.caughtAt)continue;
         const inside=this.parts.filter(a=>a.owner===target.index).every(a=>{
           const p=a.b.getPosition();
           if(!(p.y*S>this.lip+16&&p.x*S>65&&p.x*S<475))return false;
           if(a.asset==='cow'||a.asset==='crab'||this.hookLab){
             // A hoof still above the mouth cannot count as captured. Use
             // exact transformed polygon vertices here, not a fat broadphase AABB.
             for(let f=a.b.getFixtureList();f;f=f.getNext()){
               const shape=f.getShape();
               if(shape.getType()==='polygon'){
                 for(const v of shape.m_vertices)if(a.b.getWorldPoint(v).y*S<=this.lip+8)return false;
               }else if(shape.getType()==='circle'&&(a.b.getWorldPoint(shape.m_p).y-shape.m_radius)*S<=this.lip+8)return false;
             }
           }
           return true;
         });
         if(inside){
           target.caughtAt=this.time;this.captures.push(target.index);this.emit('toy-catch',{owner:target.index,name:target.name,y:this.lip});
         }
       }
       if(this.captures.length===this.targets.length){
         if(!this.caught){this.caught=this.time;this.emit('catch',{count:this.captures.length,y:this.lip})}
         if(this.time-this.caught>.48&&!unsettled&&!this.erase){this.mode='won';this.emit('win')}
       }
     }else{
     // All linked bodies must clear the lip; no win from a first wheel or pending token.
     // A held rubber pad cannot be collected even if the limb pivots
     // already passed the mouth. Wait for release and all four pad edges.
     const padsClear=!this.gripLimbs||(!this.grips.some(Boolean)&&this.gripLimbs.every(l=>l.lower.b.getWorldPoint(l.local).y*S>this.lip+.19*this.scale));
     const inside=padsClear&&this.parts.every(a=>{let p=a.b.getPosition();return p.y*S>this.lip&&p.x*S>62&&p.x*S<478});
     if(inside){
       if(!this.caught){this.caught=this.time;this.emit('catch')}
       if(this.time-this.caught>.48&&!unsettled&&!this.erase){this.mode='won';this.emit('win')}
     }else this.caught=0;
     }
   }
   snap(){
     const round=n=>+n.toFixed(3);
     return {stage:this.stage,level:this.level,hookLab:this.hookLab,hookWitness:this.hookWitness.slice(),lip:this.lip,visual:this.visual,caught:this.captures.length,targets:this.targets.map(t=>({...t})),regrab:this.regrab,heldPins:this.gripState.map(g=>g?.pin??null),mode:this.mode,time:round(this.time),moves:this.moves,grips:this.grips.map(Boolean),matches:this.matches,seventh:this.seventh,free:this.free,
       tray:this.tray.map(t=>names[t.c]),flying:this.tray.filter(t=>t.fly).length,clearing:!!this.erase,
       pins:this.pins.filter(p=>p.live).map(p=>({id:p.id,x:p.x,y:p.y,topY:p.y-(p.stack.length-1)*9,layers:p.stack.length,stack:p.stack.map(c=>names[c]),c:names[p.c],active:this.active(p),hand:p.heldBy})),
       bodies:this.parts.map(a=>({name:a.name,owner:a.owner,x:round(a.b.getPosition().x*S),y:round(a.b.getPosition().y*S),a:round(a.b.getAngle())})),
       hinge:this.links.map(a=>round(a.j.getJointAngle())),
       ...(this.links.some(a=>a.cowRest!==undefined)?{cowMotion:this.links.filter(a=>a.cowRest!==undefined).map(({j,name})=>{
         const a=j.getAnchorA(),b=j.getAnchorB();
         return {name,angle:round(j.getJointAngle()),speed:round(j.getJointSpeed()),gapPx:round(Math.hypot(a.x-b.x,a.y-b.y)*S),limits:[j.getLowerLimit(),j.getUpperLimit()]};
       })}:{}),
       ...(this.gripJoints?{stickyJoints:this.gripJoints.map(({j,a,b})=>({a:a.name,b:b.name,angle:round(j.getJointAngle()),residual:round(S*Math.hypot(j.getAnchorA().x-j.getAnchorB().x,j.getAnchorA().y-j.getAnchorB().y))}))}:{}),log:this.log.slice(-32),contacts:this.contacts.slice(-18)};
   }
 }
 function slot(i){return 78+64*i}
 return {Run,slot,W,H,S,LIP,HZ,clamp,names,bounds};
})(typeof planck!=='undefined'?planck:require('../orig/01_Ban_Choi/vendor/planck.min.js'));
if(typeof module!=='undefined'&&module.exports)module.exports=ToyMechanics;

/* --- BasketSettle --- */
/* Local basket simulation: small post-capture presentation world.
   Main Planck gameplay owns the win. This receives the caught rig pose once
   and solves a rounded compound proxy on a real floor with damped restitution. */
const BasketSettle=(()=>{
 const tick=1/120,unit=54,C=(x,a,b)=>Math.max(a,Math.min(b,x));
 function make(P,o){
   const v=(x,y)=>P.Vec2(x/unit,y/unit),world=new P.World(P.Vec2(0,29)),env=world.createBody();
   const radius=Math.max(8,Math.min(o.width,o.height)*.22), w=Math.max(12,o.width/2-radius), h=Math.max(12,o.height/2-radius);
   const floor=o.floor, bottom=h+radius;
   const startY=Math.min(o.rawY,floor-bottom-3);
   const left=o.left??110,right=o.right??430;
   const box=(x,y,a,b)=>env.createFixture(P.Box(a/unit,b/unit,v(x,y)),{friction:.64,restitution:.25});
   box((left+right)/2,floor+12,(right-left)/2+6,12);
   box(left-8,floor-72,8,81);box(right+8,floor-72,8,81);
   const shape=world.createDynamicBody({position:v(o.destX,startY),bullet:true,linearDamping:1.7,angularDamping:3.2,allowSleep:true});
   const style={density:1.03,friction:.51,restitution:.27};
   shape.createFixture(P.Box(w/unit,h/unit),style);
   for(const x of [-w,w])for(const y of [-h,h])shape.createFixture(P.Circle(v(x,y),radius/unit),style);
   shape.setLinearVelocity(P.Vec2(C(o.vx*.30,-1.95,1.95),C(o.vy*.47,3.8,6.35)));
   shape.setAngularVelocity(C(o.spin*.34,-1.8,1.8));
   let seconds=0,contacts=0,first=null,up=0,phase='fall';
   world.on('begin-contact',c=>{
     if(c.getFixtureA().getBody()!==shape&&c.getFixtureB().getBody()!==shape)return;
     contacts++;if(first===null)first=seconds;
   });
   function at(time){
     while(seconds+tick<Math.min(time,1.35)+1e-7){
       // Keep the toy in the basket lane; this is a damped force, never a
       // position reset. Multiple caught toys each have their own lane.
       const shift=o.destX/unit-shape.getPosition().x;
       if(Math.abs(shift)>.013)shape.applyForceToCenter(P.Vec2(shift*shape.getMass()*7,0),false);
       world.step(tick,8,4);seconds+=tick;
       if(first!==null)up=Math.max(up,-shape.getLinearVelocity().y);
     }
     const p=shape.getPosition(),wheel=shape.getLinearVelocity();
     phase=first===null?'fall':seconds-first<.17?'contact':Math.hypot(wheel.x,wheel.y)<.35?'rest':'settle';
     return {x:p.x*unit,y:p.y*unit,a:shape.getAngle(),floor,contacts,first,up:Math.round(up*unit*100)/100,phase};
   }
   return {at};
 }
 return {make};
})();;

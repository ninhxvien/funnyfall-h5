/* Procedural Toy Room — Canvas 2D, 540 design units, no images or network.
 * drawRoom: screen space. drawBoard: world space (cache at board load).
 * drawBinBack/Front: lip in the current context coordinate space.
 */
const ToyRoomArt=(()=>{
 'use strict';
 const W=540,TAU=Math.PI*2,TOP=185;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 let fabricTex,woodTex,floorTex;
 const round=(g,x,y,w,h,r,fill)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill()};
 const ell=(g,x,y,rx,ry,color)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fillStyle=color;g.fill()};
 const rect=(g,x,y,w,h,color)=>{if(w<=0||h<=0)return;g.fillStyle=color;g.fillRect(x,y,w,h)};
 const path=(g,build,col,stroke,sw=1)=>{
   g.beginPath();build(g);
   if(col){g.fillStyle=col;g.fill()}
   if(stroke){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke()}
 };
 const linear=(g,x1,y1,x2,y2,stops)=>{
   const a=g.createLinearGradient(x1,y1,x2,y2);for(const [t,c]of stops)a.addColorStop(t,c);return a;
 };
 const radial=(g,x,y,r,stops)=>{
   const a=g.createRadialGradient(x,y,0,x,y,r);for(const [t,c]of stops)a.addColorStop(t,c);return a;
 };
 const rand=(n)=>()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
 function tile(w,h,paint){
   const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');paint(g,w,h);return c;
 }
 function fabric(){
   if(fabricTex)return fabricTex;
   fabricTex=tile(168,168,(g,w,h)=>{
     const R=rand(802719),pic=g.createImageData(w,h),a=pic.data;
     const thread=Array.from({length:w},()=>R()*.80-.40),density=Array.from({length:h},()=>R()*.58-.29);
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       // Alternating tiny basket weave, mixed fibres and coarse tuft variations.
       const fx=TAU*x/w,fy=TAU*y/h,broad=Math.sin(fx*2+fy*3)*.16+Math.cos(fy*5-fx*4)*.10;
       const yarn=((x%3===0?1.1:x%3===1?.20:-1.02)+.18*Math.sin(y*.15+x))*(1+.25*Math.sin(y*.83+x));
       const under=(y%4===((x>>1)&1)?1.18:y%4===2?-.65:.20);
       const n=thread[x]+density[y]+broad+(R()-.5)*2.3+yarn*.43+under*.4;
       const k=(y*w+x)*4;
       // A quieter weave keeps the saturated buttons readable when scrolling.
       a[k]=clamp(Math.round(71+n*5.3),0,255);a[k+1]=clamp(Math.round(21+n*4.3),0,255);
       a[k+2]=clamp(Math.round(132+n*6.2),0,255);a[k+3]=255;
     }
     g.putImageData(pic,0,0);
   });
   return fabricTex;
 }
 function grain(){
   if(woodTex)return woodTex;
   woodTex=tile(149,117,(g,w,h)=>{
     const R=rand(9356);
     for(let j=0;j<99;j++){
       const v=R()*h,a=(R()-.5)*3.3,len=24+R()*178,off=R()*w;
       const c=R()>.48?'rgba(255,220,155,0.09)':'rgba(107,49,23,0.08)';
       for(const x of [off,off-w])path(g,p=>{p.moveTo(x,v);p.bezierCurveTo(x+len*.34,v+a,x+len*.72,v+a*.47,x+len,v+a*.1)},null,c,.42+R()*.47);
     }
   });
   return woodTex;
 }
 function parquet(){
   if(floorTex)return floorTex;
   // Tile a herringbone fan. Equal diagonals alternate into the other row;
   // each slat has its own matte grain and tiny lip highlight.
   floorTex=tile(512,256,(g,w,h)=>{
     const R=rand(234912);
     rect(g,0,0,w,h,'#ce8543');
     const cols=['#d78a48','#e69b56','#cf813e','#e7a365','#d78a48','#c9793b','#e0904a','#e3a05d','#de934f'];
     for(let row=-2;row<=9;row++)for(let ix=-2;ix<=8;ix++)for(let side=0;side<2;side++){
       const X=ix*128+side*64,Y=row*32+side*29.44;
       const up=side?-1:1,c=cols[(R()*cols.length)|0];
       g.save();g.translate(X,Y);g.transform(1,.46*up,0,1,0,0);
       rect(g,0,0,64,31.5,c);
       rect(g,0,0,64,1.1,'#ffeac430');rect(g,0,30.6,64,1.25,'#84503833');
       rect(g,0,.8,1,30,'#8a422c25');
       for(let j=0;j<20;j++){
         const yy=3+R()*25,x=R()*34,ln=7+R()*26,dy=(R()-.51)*2;
         path(g,p=>{p.moveTo(x,yy);p.bezierCurveTo(x+ln*.38,yy+dy,x+ln*.74,yy-.13,x+ln,yy+dy*.18)},null,j%4===0?'#ffdca74d':'#91502b24',.37+R()*.7);
       }
       g.restore();
     }
   });
   return floorTex;
 }
 function drawRoom(g,width,hv,floor,cam){
   const lip=floor-cam,bs=lip+69,ground=lip+104;
   g.save();
   rect(g,0,0,width,hv,linear(g,0,0,width*.65,hv,[[0,'#72aedb'],[.42,'#70a6d6'],[.72,'#548ac2'],[1,'#437db8']]));
   // Pale window light in the upper left of the toy room, slightly desaturated at the skirting.
   rect(g,0,0,width,hv,radial(g,width*.15,hv*.10,width*1.09,[[0,'#c3e3f53b'],[.49,'#a9d6f218'],[1,'#9cbbe100']]));
   if(ground<hv+8){
     const gy=Math.max(0,ground),h=hv-gy;
     rect(g,0,gy,width,h,g.createPattern(parquet(),'repeat'));
     rect(g,0,gy,width,h,linear(g,0,ground,0,ground+134,[[0,'#6e392755'],[.18,'#a65d2530'],[.52,'#ffb95f06'],[1,'#ffc77a39']]));
     // Diffuse shadow painted under the box and against the skirting board.
     g.save();g.beginPath();g.rect(0,gy,width,Math.max(0,h));g.clip();
     g.translate(width/2,lip+159);g.scale(1,.162);
     rect(g,-205,-205,410,410,radial(g,0,0,190,[[0,'#4c273a9d'],[.56,'#583b4280'],[.77,'#59372b3d'],[1,'#63423300']]));
     g.restore();
   }
   if(bs<hv&&ground>=0){
     rect(g,0,bs-6,width,10,linear(g,0,bs-6,0,bs+4,[[0,'#57447200'],[1,'#56394f45']]));
     rect(g,0,bs,width,35,linear(g,0,bs,0,ground,[[0,'#fff5ea'],[.11,'#e8dbd4'],[.52,'#d1c0bf'],[.86,'#c1aba7'],[1,'#9a7a72']]));
     rect(g,0,bs+1,width,2,'#fff6e5a0');
     rect(g,0,ground-1.1,width,2.2,'#8551458f');
     // Small amber knob/catch of a furniture leg in the far edge of the shot.
     if(width>=480&&lip+8<hv){
       g.save();g.translate(width+3,lip+11);
       path(g,p=>{p.moveTo(-11,-9);p.bezierCurveTo(-6,-19,8,-25,16,-27);p.lineTo(29,108);p.lineTo(2,111);p.closePath()},
         linear(g,-14,0,23,7,[[0,'#a35f3e'],[.44,'#e6a06c'],[.71,'#ffc48d'],[1,'#996044']]));
       path(g,p=>{p.moveTo(-28,39);p.quadraticCurveTo(-38,44,-30,76);p.quadraticCurveTo(-24,110,-5,123);p.quadraticCurveTo(10,130,28,117);p.lineTo(27,39);p.closePath()},
         linear(g,-29,58,24,68,[[0,'#b86e4d'],[.34,'#eeaa77'],[.55,'#f9bf8b'],[1,'#ac6c52']]));
       round(g,-35,37,65,21,9,linear(g,-32,37,-32,60,[[0,'#fbc593'],[.32,'#f9b483'],[1,'#ba7959']]));
       g.restore();
     }
   }
   g.restore();
 }
 function drawBoard(g,width,floor){
   const k=width/W,b=floor-11,c=floor-34;
   const fpath=(p,inset=0)=>{
     const L=4+inset,R=W-4-inset,T=TOP+inset*.55,B=b-inset,side=Math.min(46,42-inset*.24),xa=L+55,xb=R-55;
     p.moveTo(xa,T+6);p.bezierCurveTo(143,T-5,392,T-5,xb,T+6);
     p.bezierCurveTo(R-12,T+12,R,T+27,R,T+67);
     p.lineTo(R-1,B-side);
     p.bezierCurveTo(R-2,B-9,R-22,B,R-53,B);
     p.quadraticCurveTo(269,B+2,L+53,B);
     p.bezierCurveTo(L+22,B,L+2,B-9,L+1,B-side);
     p.lineTo(L,T+67);p.bezierCurveTo(L,T+27,L+12,T+12,xa,T+6);p.closePath();
   };
   const cloth=(p,sh=0)=>{
     p.moveTo(50+sh,TOP+29+sh);p.quadraticCurveTo(268,TOP+17+sh,490-sh,TOP+29+sh);
     p.bezierCurveTo(506-sh,TOP+31+sh,510-sh,TOP+41+sh,511-sh,TOP+57+sh);
     p.lineTo(511-sh,c-80);p.lineTo(426-sh,c-sh);
     p.lineTo(114+sh,c-sh);p.lineTo(29+sh,c-80);
     p.lineTo(29+sh,TOP+57+sh);p.bezierCurveTo(30+sh,TOP+41+sh,34+sh,TOP+31+sh,50+sh,TOP+29+sh);p.closePath();
   };
   g.save();g.scale(k,1);
   // Behind the board: soft blue contact and a denser thin amber underside.
   g.shadowColor='#152c5b9a';g.shadowOffsetY=10;g.shadowBlur=19;
   path(g,p=>fpath(p), '#ae5d2a');
   g.shadowColor='transparent';g.shadowOffsetY=0;g.shadowBlur=0;
   path(g,p=>fpath(p),linear(g,0,TOP,0,b,[[0,'#8f4c2a'],[.055,'#bf713e'],[.30,'#a25a2c'],[.84,'#b96a37'],[1,'#934824']]));
   path(g,p=>fpath(p,2.3),linear(g,0,TOP,0,b,[[0,'#ad602f'],[.028,'#e39b56'],[.12,'#da8b44'],[.55,'#cb743a'],[.92,'#dda365'],[.986,'#bc6c34'],[1,'#9b552d']]),'#6337195c',1.1);
   g.save();g.beginPath();fpath(g,3.6);g.clip();
   rect(g,4,TOP-8,49,b-TOP+21,linear(g,3,0,51,0,[[0,'#7a401e73'],[.20,'#d78b4c'],[.40,'#e6a367'],[.64,'#eeb276'],[.84,'#b5673a'],[1,'#6f397c18']]));
   rect(g,487,TOP-5,49,b-TOP+21,linear(g,487,0,536,0,[[0,'#77447909'],[.18,'#bc773f'],[.37,'#e5a364'],[.59,'#e6a163'],[.78,'#cf8049'],[1,'#874a23a1']]));
   rect(g,13,TOP-2,514,69,linear(g,0,TOP-6,0,TOP+62,[[0,'#7e391aa0'],[.30,'#c58752'],[.56,'#e7a363c7'],[.81,'#e7a3631c'],[1,'#c0956700']]));
   rect(g,10,c-62,520,97,linear(g,0,c-61,0,b+6,[[0,'#d7975600'],[.22,'#dc9e6435'],[.48,'#e2a468ad'],[.67,'#e4a66a'],[.827,'#d58f56'],[.945,'#b16b37'],[1,'#935127']]));
   rect(g,0,TOP-4,W,55,g.createPattern(grain(),'repeat'));
   rect(g,0,c-4,W,b-c+8,g.createPattern(grain(),'repeat'));
   const R=rand(55192);
   for(let i=0;i<84;i++){
      const x=5+R()*29,y=TOP+32+R()*(b-TOP-60),length=19+R()*145,d=1+R()*4,a=.027+R()*.088;
      for(let s of [-1,1]){
       const q=s===1?x:W-x;
       path(g,p=>{p.moveTo(q,y);p.bezierCurveTo(q+s*d,y+length*.32,q-s*d*.7,y+length*.73,q+s*d*.25,y+length)},null,i%3===0?`rgba(100,39,20,${a})`:`rgba(255,216,167,${a})`,.4+R()*.9);
      }
   }
   path(g,p=>{p.moveTo(15,TOP+20);p.quadraticCurveTo(31,TOP+36,35,TOP+48);p.moveTo(525,TOP+20);p.quadraticCurveTo(509,TOP+36,505,TOP+48)},null,'#99512a64',2.2);
   path(g,p=>{p.moveTo(37,TOP+14);p.quadraticCurveTo(275,TOP-6,505,TOP+14)},null,'#ffcc9556',2.3);
   path(g,p=>{p.moveTo(19,c-63);p.quadraticCurveTo(23,b-9,64,b-7);p.quadraticCurveTo(270,b+1,484,b-7);p.quadraticCurveTo(518,b-11,522,c-54)},null,'#f3ad713d',3.8);
   g.restore();
   path(g,p=>cloth(p,-2.8),'#9f5b35','#a76038',1.3);
   path(g,p=>cloth(p,-.65),'#351536');
   path(g,p=>cloth(p,.45),g.createPattern(fabric(),'repeat'));
   g.save();g.beginPath();cloth(g,.55);g.clip();
   rect(g,29,TOP+20,482,c-TOP,linear(g,29,0,511,0,[[0,'#14082e55'],[.027,'#1e0a3233'],[.20,'#32194f00'],[.57,'#7d48b819'],[.83,'#56308118'],[1,'#160a2a52']]));
   rect(g,29,TOP+20,482,195,linear(g,0,TOP+20,0,TOP+192,[[0,'#150c3c61'],[.08,'#1d0d3635'],[.23,'#1d0d3614'],[1,'#1d0d3600']]));
   rect(g,29,c-103,482,104,linear(g,0,c-104,0,c,[[0,'#1f0c3200'],[.68,'#1f0c3215'],[1,'#1f0c3250']]));
   g.restore();
   // Deep bearing plane at the fabric/wood seam. No screws or raised paths
   // where players tap. The bevel must not read as a second board.
   path(g,p=>{p.moveTo(34,c-80);p.lineTo(115,c-3);p.lineTo(425,c-3);p.lineTo(505,c-80)},null,'#28133545',2);
   path(g,p=>{p.moveTo(25,c-78);p.lineTo(109,c+3);p.quadraticCurveTo(112,c+6,126,c+6);p.lineTo(416,c+6);p.quadraticCurveTo(429,c+6,435,c);p.lineTo(516,c-80)},null,'#ffc99074',2.5);
   g.restore();
 }
 function drawHandles(g){
   for(const x of [105,435]){
    const c=radial(g,x+1,46,23,[[0,'#fff895'],[.48,'#ffde41'],[.75,'#f4b800'],[1,'#c38607']]);
    path(g,p=>{p.moveTo(x-18,59);p.bezierCurveTo(x-21,42,x-12,33,x-1,34);p.bezierCurveTo(x+13,34,x+24,46,x+20,60);p.quadraticCurveTo(x+19,65,x+13,65);p.lineTo(x-13,65);p.quadraticCurveTo(x-19,63,x-18,59);p.closePath()},c);
    path(g,p=>{p.moveTo(x-12,52);p.quadraticCurveTo(x-13,40,x-5,39)},null,'#fff6a96e',2.9);
   }
 }
 function drawBinBack(g,lip){
   g.save();g.translate(0,lip);
   drawHandles(g);
   // Rear edge falls away from the viewer. The open well extends BELOW it
   // into the foreground track, so the character can pass behind the mask.
   path(g,p=>{p.moveTo(109,44);p.bezierCurveTo(112,34,122,18,125,14);p.quadraticCurveTo(134,7,147,7);
     p.lineTo(393,7);p.quadraticCurveTo(406,7,414,14);p.bezierCurveTo(418,18,428,34,431,44);
     p.quadraticCurveTo(426,57,412,58);p.lineTo(128,58);p.quadraticCurveTo(114,57,109,44);p.closePath()},
     linear(g,0,7,0,59,[[0,'#368ad8'],[.14,'#3288da'],[.38,'#287bc9'],[.69,'#2566b2'],[1,'#3285da']]),'#174e9348',1.1);
   path(g,p=>{p.moveTo(148,13);p.quadraticCurveTo(270,9,392,13);p.quadraticCurveTo(398,14,399,18);
     p.lineTo(422,43);p.quadraticCurveTo(418,46,409,46);p.lineTo(131,46);p.quadraticCurveTo(122,46,118,43);
     p.lineTo(141,18);p.quadraticCurveTo(142,14,148,13);p.closePath()},
     linear(g,0,12,0,51,[[0,'#174ea4'],[.17,'#174c9c'],[.35,'#123f8e'],[.60,'#0d307a'],[1,'#0a245e']]));
   path(g,p=>{p.moveTo(126,44);p.lineTo(148,14);p.lineTo(152,15);p.lineTo(143,42);p.closePath()},linear(g,119,0,154,0,[[0,'#135caa55'],[.65,'#227cca90'],[1,'#2476c400']]));
   path(g,p=>{p.moveTo(414,44);p.lineTo(392,14);p.lineTo(388,15);p.lineTo(397,42);p.closePath()},linear(g,390,0,423,0,[[0,'#287ecd00'],[.38,'#1e69c385'],[1,'#4386d21d']]));
   path(g,p=>{p.moveTo(143,16);p.quadraticCurveTo(270,12,397,16)},null,'#87cbff8f',2.6);
   g.restore();
 }
 function star(p,x,y,r){
   // Rounded sheet-plastic badge; use a proper quadratic at each tip.
   const v=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5;return [x+Math.cos(a)*r*(i%2?.535:1),y+Math.sin(a)*r*(i%2?.535:1)]});
   const f=.225;
   for(let i=0;i<10;i++){
     const a=v[i],z=v[(i+9)%10],b=v[(i+1)%10];
     const sx=a[0]+(z[0]-a[0])*f,sy=a[1]+(z[1]-a[1])*f;
     i?p.lineTo(sx,sy):p.moveTo(sx,sy);
     p.quadraticCurveTo(a[0],a[1],a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f);
   }
   p.closePath();
 }
 function drawBinFront(g,lip,impactShift=0){
   g.save();g.translate(0,lip+impactShift);
   const shape=p=>{p.moveTo(106,43);p.bezierCurveTo(107,37,115,36,123,37);
     p.quadraticCurveTo(270,42,417,37);p.bezierCurveTo(425,36,433,37,434,43);
     p.bezierCurveTo(433,83,434,115,431,143);p.quadraticCurveTo(430,160,410,161);
     p.quadraticCurveTo(270,164,130,161);p.quadraticCurveTo(110,160,109,143);p.bezierCurveTo(106,117,108,83,106,43);p.closePath()};
   g.shadowColor='#18306474';g.shadowBlur=13;g.shadowOffsetY=5;
   path(g,shape,'#2264be','#1b56a63a',1);
   g.shadowColor='transparent';g.shadowBlur=0;g.shadowOffsetY=0;
   path(g,shape,linear(g,0,37,0,162,[[0,'#5da6e6'],[.042,'#4a97de'],[.12,'#3587d9'],[.42,'#2379cc'],[.77,'#2876cb'],[.927,'#256fbe'],[1,'#1158ad']]));
   g.save();g.beginPath();shape(g);g.clip();
   rect(g,106,39,329,122,linear(g,106,0,434,0,[[0,'#0b5aa887'],[.026,'#51a1e782'],[.065,'#8dceff56'],[.125,'#8dceff19'],[.32,'#81c7ff05'],[.715,'#1772ca04'],[.90,'#5babf031'],[.96,'#377dde56'],[1,'#09398496']]));
   rect(g,106,39,329,18,linear(g,0,39,0,57,[[0,'#bde9ff8c'],[.24,'#7ec9f857'],[.65,'#73bbef10'],[1,'#73bbef00']]));
   path(g,p=>{p.moveTo(110,46);p.bezierCurveTo(134,56,404,56,430,45)},null,'#7fbceb5f',2.0);
   path(g,p=>{p.moveTo(115,41);p.quadraticCurveTo(270,46,425,41)},null,'#aee0ff98',2.2);
   path(g,p=>{p.moveTo(122,143);p.quadraticCurveTo(123,154,146,155);p.lineTo(394,155);p.quadraticCurveTo(418,154,420,143)},null,'#4d99e147',4.6);
   g.restore();
   // Opaque inset logo overlays the bucket face, not the open mouth.
   g.shadowColor='#0e347eaf';g.shadowBlur=5;g.shadowOffsetY=5;
   path(g,p=>star(p,270,105,57),linear(g,247,56,290,151,[[0,'#ffe55c'],[.34,'#ffcd29'],[1,'#e8a800']]),'#bd8c10',1.2);
   g.shadowColor='transparent';g.shadowBlur=0;g.shadowOffsetY=0;
   path(g,p=>star(p,270,104.5,53.9),linear(g,0,53,0,153,[[0,'#ffe86a'],[.36,'#ffdb3a'],[.81,'#fbc31b'],[1,'#f2ba15']]),'#fff18d',1.6);
   path(g,p=>{p.moveTo(222,87);p.quadraticCurveTo(246,86,253,80);p.quadraticCurveTo(259,68,265,59)},null,'#fff8b7b0',2.4);
   g.restore();
 }
 return Object.freeze({drawRoom,drawBoard,drawBinBack,drawBinFront,metrics:Object.freeze({clothFloorOffset:-34,woodFloorOffset:-11,mouthRearY:7,mouthFrontY:40,maskMinX:106,maskMaxX:434,maskEndY:161})});
})();

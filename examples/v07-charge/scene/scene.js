// Artwork coordinates use the primary reference's 480 × 852 measurement grid.
const screenCanvas = document.querySelector("#screen");
const ctx = screenCanvas.getContext("2d", {alpha:false});
const still = url => new Promise((resolve,reject) => {
  const img = new Image(); img.onload=()=>resolve(img); img.onerror=()=>reject(Error(url)); img.src=url;
});
let motion, rows, footer, poster, grain, staffDetail;
let currentFrame = 0;
const outputFps = Number(document.querySelector("main").dataset.fps);
const referenceFps = 30;
const referenceFrames = 446;
const outputFrames = referenceFrames * outputFps / referenceFps;
const referenceTime = frame => clamp(frame,0,outputFrames-1)*referenceFps/outputFps;
const rise = (i,start,length) => 1-Math.pow(1-clamp((i-start)/length),3);
const art = {x:-58,y:134,size:692};
const closeupSize = 481;
const UV = {face:[.512,.162],boot:[.419,.932],orb:window.staffOrb||[.121,.490]};
const anchors = {
  "boot-title":    {part:"boot", x:208,y:501,k:1.12},
  "face-rise-whip":{part:"face", x:331,y:253,k:1.13},
  "extended-boot": {part:"orb",  x:50, y:322,k:1.14},
  "prop-to-face":  {part:"face", x:331,y:253,k:1.20},
  "extreme-close-up":{part:"face",x:331,y:253,k:1.00}
};
function baseRect(a) {
  if (!a) return art;
  const size=closeupSize*a.k, [u,v]=UV[a.part];
  return {x:a.x-u*size,y:a.y-v*size,size};
}
function font(c, text, x, y, w, h, color, family="Condensed, Impact, Arial Black, sans-serif", weight="normal") {
  c.save();c.font=weight+" 100px "+family;c.textAlign="left";c.textBaseline="alphabetic";
  const m=c.measureText(text),height=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  c.translate(x,y);c.scale(w/Math.max(1,m.width),h/Math.max(1,height));
  c.fillStyle=color;c.fillText(text,0,m.actualBoundingBoxAscent);c.restore();
}
function sampleRow(keys,frame) {
  const right=keys.findIndex(k=>k[0]>=frame);
  if(right===0)return keys[0];
  if(right===-1)return keys.at(-1);
  const a=keys[right-1],b=keys[right];
  if(b[0]===frame)return b;
  const t=(frame-a[0])/(b[0]-a[0]);
  return a.map((v,i)=>v+t*(b[i]-v));
}
// The 30 fps samples define the timing. New geometry is drawn at each 60 fps exposure.
// A missing element, newly visible element or new shot is always stepped at its original boundary.
function betweenValues(a,b,t) {
  if(typeof a==="number" && typeof b==="number")return a+(b-a)*t;
  if(Array.isArray(a) && Array.isArray(b))return a.map((v,i)=>betweenValues(v,b[i],t));
  if(a && b && typeof a==="object" && typeof b==="object"){
    return Object.fromEntries(Object.keys(a).map(key=>[key,betweenValues(a[key],b[key],t)]));
  }
  return a;
}
function sampleMotion(f) {
  const index=Math.floor(f), a=motion.frames[index], b=motion.frames[index+1];
  const t=f-index;
  if(!t || !b || a.shot!==b.shot)return a;
  const data={...a};
  for(const k of ["x","y","scale","rotationDeg","ui","prop"])data[k]=betweenValues(a[k],b[k],t);
  return data;
}
function wordfield(c,f) {
  const type=window.typeMotion;
  const step=Math.floor(f);
  if(f<28) {
    const ref=type.vertical, row=sampleRow(ref.glyphKeys,f);
    const [left,right]=ref.crossAxisInkX;
    const color=ref.alternateInkFrames.includes(step)?ref.alternateInk:ref.ink;
    for(const [j,source,offset] of [[0,0,0],[1,2,-65],[2,3,4],[3,5,-55]]){
      const top=row[1+2*source],bottom=row[2+2*source];
      if(!Number.isFinite(bottom))continue;
      c.save();c.translate(right,top+offset);c.rotate(Math.PI/2);
      font(c,"RHEA"[j],0,0,(bottom-top)*(1+.47*rise(f,0,7)),right-left,color);c.restore();
    }
  } else if(f<151) {
    const ref=type.horizontal;
    const visible=ref.inkVisibleIntervals.find(([a,b])=>a<=step&&step<=b);
    if(!visible)return;
    const withinShot=motion.frames[step].shot===motion.frames[step+1]?.shot;
    const layoutFrame=withinShot?Math.min(f,visible[1]):step;
    const [,x,y,cx,cy,cb]=sampleRow(ref.layoutKeys,layoutFrame);
    c.save();
    if(step>=86&&step<=99){
      const [,l,t,r,b]=sampleRow(ref.visibleInkBounds,layoutFrame);
      c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
    }
    if(window.rheaCardBrand&&!window.rheaCardBrandLines){
      // The single word follows the outer edges of the two moving type rows.
      const width=cx+ref.circleWidthEstimate-x;
      const height=.8*(cy-y)+.35*(cb-cy);
      font(c,window.rheaCardBrand,x,y+.12*(cb-cy),width,Math.max(1,height),"#fff");
    }else{
      const [upper,lower]=window.rheaCardBrandLines??["VIRTUAL","CIRCLE"];
      font(c,upper,x,y,cx+ref.virtualRightFromCircleLeft-x,Math.max(1,cy-y),"#fff");
      font(c,lower,cx,cy,ref.circleWidthEstimate,Math.max(1,cb-cy),"#fff");
    }
    c.restore();
  }
}
function camera(c, d) {
  c.translate(d.x,d.y);c.rotate(d.rotationDeg*Math.PI/180);
  c.scale(d.scale,d.scale);c.translate(-240,-426);
}
function cardBackdrop(c,f) {
  const a=rise(f,181,13); if(!a) return;
  c.save();c.globalAlpha=a;
  font(c,"RHEA",28,21,173,120,"rgba(255,255,255,.28)");
  c.fillStyle="rgba(255,255,255,.77)";c.fillRect(6,132,15,29);
  c.save();c.beginPath();c.rect(6,132,15,29);c.clip();
  for(let k=-19;k<25;k+=3){c.beginPath();c.moveTo(k,162);c.lineTo(k+15,131);stroke(c,"rgba(219,145,227,.55)",.7)}c.restore();
  for(let k=0;k<7;k++){c.beginPath();c.moveTo(28+k*6,15);c.lineTo(33+k*6,8);stroke(c,"rgba(255,255,255,.39)",2)}
  c.restore();
}
function spark(c,x,y,r,angle,fill) {
  c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=fill;
  c.beginPath();c.moveTo(0,-r);c.quadraticCurveTo(2,-2,r*.67,0);
  c.quadraticCurveTo(2,2,0,r);c.quadraticCurveTo(-2,2,-r*.67,0);
  c.quadraticCurveTo(-2,-2,0,-r);c.fill();c.restore();
}
function cardDial(c,f) {
  const progress=.74+.26*phase(f,181,210),t=f/30;
  astrolabe(c,238,445,232,t,progress,.84);
  for(const [x,y,s,o] of [[62,265,12,.4],[401,305,8,.8],[40,552,7,1.4],[447,577,11,2],[132,683,8,3],[367,673,14,4]]) {
    const k=.85+.15*Math.cos(t*2+o);spark(c,x+2*Math.sin(t+o),y+3*Math.cos(t+o),s*k,o*.19,"#eac26d");
    spark(c,x+15,y-9,3.1,0,"#b16cce");
  }
}
function propWipe(c,f,prop) {
  const u=clamp((f-151)/29), t=f/30;
  if(Math.floor(f)===151){c.fillStyle="rgba(19,34,155,.35)";c.fillRect(0,386,480,55);
    font(c,"VIRTUAL CIRCLE",179,403,122,19,"#cad7ff");return;}
  const enter=rise(f,152,10),sweep=Math.pow(clamp((f-167)/14),2.7);
  const orbAt=frame=>{
    const measured=motion.frames[frame].prop?.primaryOrb;
    if(measured)return measured;
    const fall=clamp((frame-174)/6);
    return frame<154?{x:311,y:74,scale:.39}:{x:234-302*fall,y:534+420*fall,scale:2.04+4.2*fall};
  };
  const step=Math.floor(f);
  const orb=betweenValues(orbAt(step),orbAt(Math.min(step+1,180)),f-step);
  c.save();c.translate(orb.x,orb.y);c.scale(orb.scale,orb.scale);
  c.rotate(-.24+.57*u);
  const wash=c.createRadialGradient(0,0,0,0,0,122);
  wash.addColorStop(0,"rgba(255,249,224,.98)");wash.addColorStop(.62,"rgba(240,201,255,.64)");wash.addColorStop(1,"rgba(255,255,255,0)");
  c.fillStyle=wash;c.fillRect(-130,-130,260,260);
  astrolabe(c,0,0,79,t*1.4,u*.83+.22,.96);
  const gem=c.createRadialGradient(-7,-9,2,2,5,27);
  gem.addColorStop(0,"#fffaff");gem.addColorStop(.25,"#e5bdff");gem.addColorStop(.56,"#997ce8");gem.addColorStop(.78,"#504181");gem.addColorStop(1,"#261c52");
  c.fillStyle=gem;c.beginPath();c.arc(0,0,22,0,TAU);c.fill();stroke(c,"#b98441",2);
  c.save();c.rotate(-.46);c.beginPath();c.ellipse(0,0,12,34,0,0,TAU);stroke(c,"#ffdc94",2.7);c.restore();
  spark(c,-10,-11,7,.2,"#fff7e6");
  spark(c,-107,63,21,.2,"#f4c25e");spark(c,100,-58,13,.3,"#fae1a9");
  c.restore();
  for(const [x,y,q] of [[62,244,.66],[390,180,.49],[350,574,.72],[92,616,.42]]) {
    c.save();c.translate(240+(x-240)*(1+3*sweep),411+(y-411)*(1+3*sweep)+24*(1-enter));
    c.rotate(u*q+.14);const z=(.48+.52*enter)*(1+2*sweep);
    c.scale(z,z);astrolabe(c,0,0,45*q,t,enter,.48);spark(c,0,0,13*q,.2,"#d09bdc");c.restore();
  }
  if(prop.lowerLeftStar) {
    const [l,top,r,b]=prop.lowerLeftStar.visibleBox;
    spark(c,(l+r)/2,(top+b)/2,(b-top)*.43,-.26,"#edbb71");
  }
  if(prop.rightForeground) {
    const [l,top,r,b]=prop.rightForeground.visibleBox;
    c.save();c.translate(r+24,(top+b)*.32);c.rotate(t*.11);
    astrolabe(c,0,0,r-l+22,t,1,.83);c.restore();
  }
  if(prop.wipeSilhouetteAreaFraction){
    const a=prop.wipeSilhouetteAreaFraction;
    const size=250+1510*a;
    c.save();c.translate(552-385*a,155+381*a);c.rotate(-.38+u*.22);
    c.save();c.globalAlpha=.19;c.drawImage(staffDetail,-size*.44+23,-size*.45-19,size,size);c.restore();
    c.drawImage(staffDetail,-size*.44,-size*.45,size,size);
    c.restore();
  }
}
function paintActor(c,img,d,alpha=1) {
  const r=baseRect(anchors[d.shot]);c.save();c.globalAlpha*=alpha;
  const width=img.videoWidth||img.naturalWidth||img.width;
  const pad=(width-1600)/2;
  const offset=r.size*pad/1600,side=r.size*width/1600;
  camera(c,d);c.drawImage(img,r.x-offset,r.y-offset,side,side);c.restore();
}
function shot(c,img,f) {
  const d=sampleMotion(f);
  const prev=sampleMotion(Math.max(0,f-1));
  if (f<28) {
    const vis=rise(f,3,6); if(!vis) return;
    c.save();c.translate(0,225*(1-vis));paintActor(c,img,d,vis);c.restore();return;
  }
  if(d.shot==="prop-wipe"){propWipe(c,f,d.prop||{});return}
  if(d.shot==="card-pullback"){c.save();camera(c,d);cardDial(c,f);c.restore()}
  // Exposure trail is limited to the fast part of the sampled whip.
  if(prev.shot===d.shot && Math.hypot(d.x-prev.x,d.y-prev.y)>45 && f<200){
    const ghost={...d,x:d.x+clamp((prev.x-d.x)*.33,-36,36),y:d.y+clamp((prev.y-d.y)*.33,-48,48)};
    paintActor(c,img,ghost,.25);
  }
  paintActor(c,img,d);
}
const ink="#101332",accent="#ec13d1";
const lowerCardCopy=window.rheaLowerCardCopy??{
  title:"终刻王女",titleWidth:130,
  quotes:[{text:"钟声响了！",width:93},{text:"抓紧，起飞！",width:81}]
};
function card(c,f) {
  if(f<181) return;
  const ui=sampleMotion(f).ui||{};
  c.save();
  if(ui.nameAccentRect){
    const [l,t,r,b]=ui.nameAccentRect;c.fillStyle=accent;
    c.fillRect(l,t,r-l,b-t);
  }
  if(ui.namePlateRect){
    const [l,t,r,b]=ui.namePlateRect;
    c.fillStyle=accent;c.fillRect(l-3,t-4,8,7);
    c.fillStyle=ink;c.fillRect(l,t,r-l,b-t);
    c.fillStyle="white";c.fillRect(l-4,t+12,10,2);c.fillRect(r,t+10,8,1.6);
    c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
    if(f>=207)font(c,"[ 终刻王女 ]",l+23-57*(1-rise(f,207,22)),t+8,69,11,"#ede7ff","Cjk","500");
    if(f>=206)font(c,"瑞娅 Rhea",l+20,t+24+32*(1-rise(f,206,24)),178,29,"white","Cjk","900");
    if(f>=213){
      if(window.rheaCardBrand&&!window.rheaCardBrandLines)font(c,window.rheaCardBrand,r-42,t+6,36,7,"#a5e7fb");
      else{
        const [upper,lower]=window.rheaCardBrandLines??["VIRTUAL","CIRCLE"];
        font(c,upper,r-28,t+6,22,3.7,"#a5e7fb");
        font(c,lower,r-26,t+9.7,18,3.7,"#a5e7fb");
      }
    }
    c.restore();
  }
  if(ui.typePlateRect) {
    const x=ui.typePlateX,y=ui.typePlateRect[1];
    c.fillStyle=ink;c.fillRect(x,y,67,22);
    font(c,"– VTYPE",x+6,y+7,54,8.8,"#fff","Arial","900");
    if(f>=186){
      c.save();const tx=x+26-41*(1-rise(f,186,17));
      const halo=c.createRadialGradient(tx+57,y+39,6,tx+57,y+39,80);
      halo.addColorStop(0,"rgba(151,84,152,.61)");halo.addColorStop(1,"rgba(159,92,167,0)");
      c.save();c.translate(0,y+39);c.scale(1,.30);c.translate(0,-y-39);
      c.fillStyle=halo;c.fillRect(tx-24,y-45,170,170);c.restore();
      c.shadowColor="#8f4e99";c.shadowBlur=8;
      font(c,"[ "+lowerCardCopy.title+" ]",tx,y+26,lowerCardCopy.titleWidth,23,"white","Cjk","800");c.restore();
    }
  }
  for(const [index,quote] of lowerCardCopy.quotes.entries()){
    const start=187+6*index,w=quote.width;
    // A third line follows the second line's measured entrance, one beat later.
    const extra=Math.max(0,index-1),key=index===0?"quote1":"quote2";
    const row=extra?(sampleMotion(f-6*extra).ui||{}):ui;
    const box=row[key+"PlateRect"];if(!box)continue;
    let x=row[key+"PlateX"];
    const settledUi=motion.frames[250].ui;
    const y=box[1]+extra*(settledUi.quote2PlateRect[1]-settledUi.quote1PlateRect[1]);
    if(window.rheaLowerCardCopy){
      const sourceWidth=index===0?93:81, settled=settledUi[key+"PlateX"];
      // Keep the original reveal progress and landing point with a different line length.
      x=(x+sourceWidth)/(settled+sourceWidth)*(settled+w)-w;
    }
    c.fillStyle=ink;c.fillRect(x,y,w,21);
    if(f<start)continue;
    c.save();c.beginPath();c.rect(x,y,w,21);c.clip();
    font(c,"// "+quote.text,x+6-41*(1-rise(f,start,16)),y+5,w-15,11,"white","Cjk","650");c.restore();
  }
  c.globalAlpha*=rise(f,181,12);
  c.drawImage(footer,367,821,113,28);c.restore();
}
function transmission(c,f) {
  // Row displacement is applied after composition so background, type and art tear together.
  const burst = [16,17,18,19,20,24,25,56,60,84,85,86,127,149,150,178,179,270,271,274,275,276].includes(f);
  if(!burst) return;
  const heavy=f>=274, strength=heavy?1:.48;
  for(let i=0;i<(heavy?14:6);i++) {
    const y=((i*193+f*67)%850), h=(i%3===0?12:3),dx=((i*71+f*29)%63-31)*strength;
    c.drawImage(screenCanvas,0,y*1920/852,1080,h*1920/852,dx,y,480,h);
    if(i%3===0){c.fillStyle=i%2?"rgba(243,159,245,.19)":"rgba(121,215,255,.19)";c.fillRect(0,y,480,h*.55)}
  }
  if(heavy){c.fillStyle="rgba(10,4,28,"+([.14,.25,.35][f-274])+")";c.fillRect(0,0,480,852)}
}
function paint(frame,img) {
  currentFrame=clamp(frame,0,outputFrames-1);
  const f=referenceTime(currentFrame),step=Math.floor(f);
  ctx.setTransform(1080/480,0,0,1920/852,0,0);
  if(window.drawCharacterEdition){
    window.drawCharacterEdition(ctx,{frame:currentFrame,t:currentFrame/outputFps,img,rows,grain,footer});
    return;
  }
  ctx.imageSmoothingEnabled=false;ctx.drawImage(rows,step,0,1,852,0,0,480,852);
  ctx.globalAlpha=f<151?.52:.26;ctx.drawImage(grain,0,0,480,852);ctx.globalAlpha=1;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  if(f>=181)cardBackdrop(ctx,f);else wordfield(ctx,f);
  shot(ctx,img,f);if(f>=181)card(ctx,f);
  transmission(ctx,step);
}
const loaded=Promise.all([
  Promise.resolve(window.referenceMotion),still("assets/background-rows.png"),
  still("assets/card-footer.png"),still("assets/poster.png"),still("assets/background-grain.png"),still("assets/staff-detail.png"),
  document.fonts.load("80px Condensed").catch(()=>[]),document.fonts.load("900 60px Cjk"),...(window.luluReady||[])
]).then(([m,b,ft,p,g,staff])=>{motion=m;rows=b;footer=ft;poster=p;grain=g;staffDetail=staff;paint(0,p)});
window.renderFrame=async function(outputFrame,url){
  await loaded;
  paint(outputFrame,url?await still(url):poster);
};

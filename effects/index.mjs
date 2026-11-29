import {createTrails,motionWeights,selected} from "./trails.mjs";
import {createTypography} from "./typography.mjs";

const W=480,H=852,clamp=x=>Math.max(0,Math.min(1,x));
const defaultEffects=["typography","glitch","flash","trail"].map(type=>({type,preset:"v07"}));
function makeSurface(w,h){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;return canvas.getContext("2d");
}
function introBands(ctx,src,outFrame,p){
  const source=p.sourceFrame,blue=source>=4.5&&source<8||source>=14.5&&source<17.5,pink=source>=17.5&&source<19.5;
  const {width:w,height:h}=ctx.canvas;
  ctx.setTransform(w/W,0,0,h/H,0,0);ctx.clearRect(0,0,W,H);
  ctx.save();
  if(blue||pink)ctx.filter="grayscale(.86) contrast(1.15) brightness(1.13)";
  src(ctx,outFrame);ctx.restore();
  if(blue||pink){
    ctx.save();ctx.globalCompositeOperation="source-atop";
    ctx.globalAlpha=blue?.64:.61;ctx.fillStyle=blue?"#53b6ee":"#ed56c8";ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=.45;ctx.globalCompositeOperation="screen";
    ctx.fillStyle=blue?"#9cd9f3":"#f5b0df";ctx.fillRect(0,0,W,H);
    ctx.globalCompositeOperation="destination-in";ctx.globalAlpha=1;src(ctx,outFrame);ctx.restore();
  }
}
function fog(c){
  const wash=c.createLinearGradient(0,704,0,852);
  wash.addColorStop(0,"rgba(255,253,255,0)");wash.addColorStop(.55,"rgba(255,253,255,.14)");wash.addColorStop(1,"rgba(255,253,255,.87)");
  c.fillStyle=wash;c.fillRect(0,704,480,148);
}
function tear(c,snap,bands,amount){
  if(!bands?.some(([a,x])=>a>.002||Math.abs(x)>.05))return;
  const {width,height}=c.canvas;
  if(snap.canvas.width!==width||snap.canvas.height!==height){snap.canvas.width=width;snap.canvas.height=height;}
  snap.drawImage(c.canvas,0,0);
  c.save();c.setTransform(1,0,0,1,0,0);
  for(const [i,[a,shift]] of bands.entries()){
    const y=Math.round(i*height/bands.length),h=Math.round((i+1)*height/bands.length)-y;
    if(Math.abs(shift)>.05)c.drawImage(snap.canvas,0,y,width,h,Math.round(shift*amount*width/W),y,width,h);
    if(a>.002){c.fillStyle="rgba(0,0,0,"+clamp(a*amount)+")";c.fillRect(0,y,width,h);}
  }
  c.restore();
}
async function loadFooter(){
  const image=new Image();image.src="/local/card-footer.png";
  try{await image.decode();return image;}catch{return null;}
}
async function cleanEndPlates(){
  return Promise.all([64,152].map(async n=>{
    const im=new Image();im.src="/local/ending/"+String(n).padStart(3,"0")+".png";
    await im.decode();return im;
  }));
}
export async function makeEffects(options=defaultEffects,camera,paintActor,config={},paintMask=paintActor){
  options=options??defaultEffects;
  for(const o of options){
    if(!["typography","trail","glitch","flash"].includes(o.type))throw Error("Unknown screen effect: "+o.type);
  }
  const active=options.filter(o=>o.enabled!==false);
  const textTrack=active.find(o=>o.type==="typography");
  const typography=textTrack?createTypography(config,await loadFooter()):null;
  const gates=new Map(active.filter(o=>o.type!=="trail"&&o.motion).map(o=>[o,motionWeights(o,camera)]));
  const strength=(o,f)=>(selected(o,f)?1:0)*(gates.get(o)?.[f]??1)*(o.opacity??1);
  const trails=createTrails(active.filter(o=>o.type==="trail"),camera,paintMask);
  const glitch=active.find(o=>o.type==="glitch"&&o.preset==="v07");
  const nativeEnding=config.ending!=="titles";
  const cleanEnding=typography&&nativeEnding&&(!glitch||(glitch.opacity??1)<1||glitch.frames||glitch.ranges||glitch.motion)
    ?await cleanEndPlates():null;
  const intro=makeSurface(960,1704),snapshot=makeSurface(1,1);
  function behind(c,f){
    if(!typography)return;const k=strength(textTrack,f);if(!k)return;
    c.save();c.globalAlpha*=k;typography.behind(c,camera(f));c.restore();
  }
  function actor(c,f){
    const p=camera(f);
    if(p.phase==="intro"||p.visible===false)return;
    const k=glitch?strength(glitch,f):0;
    if(!k||p.phase!=="negative"){paintActor(c,f);return;}
    introBands(intro,paintActor,f,p);
    const t=p.sourceFrame,levels=p.introBands??Array(12).fill(1);
    const blue=t>=4.5&&t<8||t>=14.5&&t<17.5,pink=t>=17.5&&t<19.5;
    const offset=blue||pink?7:t>=19.5&&t<23?2.2:0;
    if(k<1){c.save();c.globalAlpha*=1-k;paintActor(c,f);c.restore();}
    for(let n=0;n<12;n++){
      if(levels[n]<=.005)continue;
      const y=n*71,slip=offset*Math.sin(Math.floor(t*1.5)*2.4+n*5.1);
      c.save();c.globalAlpha*=clamp(levels[n])*k;
      c.drawImage(intro.canvas,0,2*y,960,142,slip,y,480,71);
      if((blue||pink)&&n%3===1){
        c.globalAlpha*=.45;c.drawImage(intro.canvas,0,2*y+32,960,5,-slip*2,y+16,480,2.5);
      }
      c.restore();
    }
  }
  function front(c,f){
    const p=camera(f);
    if(p.phase==="detail"||p.phase==="reveal"){c.save();fog(c);c.restore();}
    if(!typography)return;const k=strength(textTrack,f);if(!k)return;
    c.save();c.globalAlpha*=k;typography.front(c,p);c.restore();
  }
  function finish(c,f){
    const p=camera(f);
    if(f>=554&&typography){
      const nativeGlitch=glitch?strength(glitch,f):0;
      if(cleanEnding&&nativeGlitch<1){
        // The source itself contains row tearing. The clean option uses its
        // settled emblem and title, preserving the cut but removing baked glitches.
        const first=f<712;
        c.save();c.globalAlpha*=1-clamp(nativeGlitch);
        c.fillStyle="#000";c.fillRect(0,0,W,H);
        if(first){
          const k=clamp((f-566)/80);
          c.globalAlpha*=k*k*(3-2*k);
        }
        c.drawImage(cleanEnding[first?0:1],0,0,W,H);c.restore();
      }
      const textOpacity=strength(textTrack,f);
      if(textOpacity<1){c.save();c.globalAlpha*=1-clamp(textOpacity);c.fillStyle=nativeEnding?"#000":(config.ink??"#101332");c.fillRect(0,0,W,H);c.restore();}
    }
    for(const o of active.filter(o=>o.type==="flash")){
      const a=strength(o,f)*(o.preset==="v07"?(p.whiteout??0):1);
      if(a<=.002)continue;
      c.save();c.globalAlpha*=clamp(a);c.fillStyle=o.color??"white";c.fillRect(0,0,W,H);c.restore();
    }
    for(const o of active.filter(o=>o.type==="glitch")){
      const a=strength(o,f);if(a<=0)continue;
      if(o.preset==="v07"){tear(c,snapshot,p.exitBands,a);continue;}
      c.save();c.globalAlpha*=a;
      const sx=c.canvas.width/W,sy=c.canvas.height/H;
      for(let i=0;i<(o.rows??9);i++){
        const y=(i*193+f*67)%850,h=i%3===0?12:3,dx=((i*71+f*29)%63-31)*(o.strength??.5);
        c.drawImage(c.canvas,0,y*sy,W*sx,h*sy,dx,y,W,h);
        if(i%3===0){c.fillStyle="rgba(121,215,255,.18)";c.fillRect(0,y,W,h*.55);}
      }
      c.restore();
    }
  }
  function ending(c,f){
    if(typography&&selected(textTrack,f)&&(textTrack.opacity??1)>0)return false;
    c.fillStyle=config.ending==="reference"?"#060509":(config.ink??"#101332");c.fillRect(0,0,W,H);
    return true;
  }
  return {behind,trails,actor,front,finish,ending};
}

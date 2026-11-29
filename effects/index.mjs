// All triggers come from project.json. A project with effects: [] invokes no passes.
import {ease} from "../tools/motion.mjs";
const W=480,H=480*16/9;
const probes=[[240,426],[120,426],[360,426],[240,246],[240,606]];
function distance(a,b){
  const k=b.k/a.k;
  const travel=probes.map(([x,y])=>Math.hypot((x-a.x)*k+b.x-x,(y-a.y)*k+b.y-y));
  return travel.sort((x,y)=>x-y)[2];
}
function ramp(n,p){return ease((n-p[0])/Math.max(.001,p[1]-p[0]));}
function enabled(o,f){return (!o.frames||o.frames.includes(f))&&
  (!o.ranges||o.ranges.some(([a,b])=>f>=a&&f<b));}
function weight(o,f,camera){
  if(!enabled(o,f))return 0;
  if(!o.motion)return 1;
  const a=camera(f),n=o.motion.windowFrames??6;
  if(f<2||f<n||camera(f-n).group!==a.group)return 0;
  return ramp(distance(camera(f-2),a)/2,o.motion.speed??[5,12])*
    ramp(distance(camera(f-n),a),o.motion.travel??[32,65]);
}
function surface(w,h){
  const c=document.createElement("canvas");c.width=w;c.height=h;return c.getContext("2d");
}
export function makeEffects(options,camera,paintActor){
  for(const o of options){
    if(!["trail","glitch","flash"].includes(o.type))throw Error("Unknown effect: "+o.type);
  }
  const mask=surface(320,568), plate=surface(320,568),history=new Map();
  function silhouette(f){
    if(history.has(f))return history.get(f);
    const s=surface(mask.canvas.width,mask.canvas.height);
    s.scale(s.canvas.width/W,s.canvas.height/H);paintActor(s,f);
    history.set(f,s.canvas);
    if(history.size>24)history.delete(history.keys().next().value);
    return s.canvas;
  }
  function trails(c,f){
    for(const o of options.filter(e=>e.type==="trail")){
      const amount=weight(o,f,camera)*(o.opacity??1);
      if(amount<=0||camera(f).shot.graphic)continue;
      const layers=o.layers??[[8,"#46a8f7",.28],[6,"#54c2ff",.39],[4,"#75d6ff",.51],[2,"#a5e8ff",.63]];
      const w=plate.canvas.width,h=plate.canvas.height;
      plate.clearRect(0,0,w,h);
      for(const [age,color,alpha] of layers){
        const t=f-age;
        if(!Number.isInteger(age)||age<1||t<0||camera(t).group!==camera(f).group)continue;
        mask.clearRect(0,0,w,h);mask.drawImage(silhouette(t),0,0);
        mask.globalCompositeOperation="source-in";mask.fillStyle=color;mask.fillRect(0,0,w,h);
        mask.globalCompositeOperation="source-over";plate.globalAlpha=alpha;
        plate.drawImage(mask.canvas,0,0);
      }
      plate.globalAlpha=1;
      if(o.reach>0){
        mask.clearRect(0,0,w,h);mask.filter="blur("+o.reach+"px)";
        mask.drawImage(silhouette(f),0,0);mask.filter="none";
        plate.globalCompositeOperation="destination-in";plate.drawImage(mask.canvas,0,0);
      }
      plate.globalCompositeOperation="destination-out";plate.drawImage(silhouette(f),0,0);
      plate.globalCompositeOperation="source-over";c.save();c.globalAlpha*=amount;
      c.drawImage(plate.canvas,0,0,W,H);c.restore();
    }
  }
  function finish(c,f){
    for(const o of options.filter(e=>e.type!=="trail")){
      const a=weight(o,f,camera)*(o.opacity??1);
      if(a<=0)continue;
      c.save();c.globalAlpha*=a;
      if(o.type==="flash"){
        c.fillStyle=o.color??"white";c.fillRect(0,0,W,H);
      }else{
        // The same deterministic row offsets as the V-Type transmission pass.
        const k=c.canvas.width/W,strength=o.strength??.5;
        for(let i=0;i<(o.rows??9);i++){
          const y=(i*193+f*67)%850,h=i%3===0?12:3,dx=((i*71+f*29)%63-31)*strength;
          c.drawImage(c.canvas,0,y*k,c.canvas.width,h*k,dx,y,W,h);
          if(i%3===0){c.fillStyle="rgba(121,215,255,.18)";c.fillRect(0,y,W,h*.55);}
        }
      }
      c.restore();
    }
  }
  return {trails,finish};
}

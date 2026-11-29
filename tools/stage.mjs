import {applyBreath, bindLayer, ease} from "./motion.mjs";
import {makeCamera, makeCameraPainter} from "./camera.mjs";
import {makeEffects} from "../effects/index.mjs";
import {makeMidground} from "./midground.mjs";
import {makeMaterialStudy} from "./material-study.mjs";

const canvas=document.querySelector("#scene"),ctx=canvas.getContext("2d",{alpha:false});
const W=480,H=852,limit=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
async function json(url){
  const response=await fetch(url);
  if(!response.ok)throw Error("Missing "+url+" — run the project initialization and rig preparation.");
  return response.json();
}
async function picture(url){
  const image=new Image();image.src=url;await image.decode();return image;
}
function makeRigPainter(atlas,base,underlay,layers,performance){
  const [width,height]=atlas.size;
  const pad=Math.ceil(.06*Math.max(width,height));
  const cache=new Map(),pool=[];
  const accessory=l=>l.role==="prop"||l.role==="detail";
  function render(frame,detailOnly){
    const key=frame+(detailOnly?":detail":":body");
    if(cache.has(key))return cache.get(key);
    if(cache.size>=12){
      const oldest=cache.keys().next().value;
      pool.push(cache.get(oldest));cache.delete(oldest);
    }
    const surface=pool.pop()??document.createElement("canvas");
    if(!surface.width || surface.width!==width+2*pad || surface.height!==height+2*pad){
      surface.width=width+2*pad;surface.height=height+2*pad;
    }
    const c=surface.getContext("2d");
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,surface.width,surface.height);
    c.save();c.translate(pad,pad);
    if(!detailOnly)applyBreath(c,frame,atlas,performance);
    function draw(layer){
      c.save();
      for(const parent of layer.parents)parent.binding.transform(c,frame);
      layer.binding.paint(c,layer.image,frame);c.restore();
    }
    if(detailOnly){
      const selected=layers.filter(l=>accessory(l)||l.parents.some(accessory));
      if(selected.length)selected.forEach(draw);
      else {
        // A legacy rig may lack an isolated accessory. Crop at its detail anchor.
        const a=atlas.anchors.detail,r=Math.min(width,height)*.14;
        c.beginPath();c.ellipse(a[0]*width,a[1]*height,r,r,0,0,2*Math.PI);c.clip();
        c.drawImage(base,0,0);layers.forEach(draw);
      }
    }else{
      if(underlay)c.drawImage(underlay,0,0);
      layers.filter(l=>l.behind).forEach(draw);
      c.drawImage(base,0,0);
      layers.filter(l=>!l.behind).forEach(draw);
    }
    c.restore();cache.set(key,surface);
    return surface;
  }
  return (c,pose,f)=>c.drawImage(render(Math.round(limit(f,0,553)),pose.phase==="insert"),-pad,-pad);
}
async function create(){
  const [cfg,atlas,board,track,base,mid]=await Promise.all([
    json("/project/project.json"),json("/project/generated/atlas.json"),json("/storyboard/vtype.json"),
    json("/local/camera.json"),picture("/project/generated/base.png"),picture("/project/inputs/midground.png")]);
  const scale=limit(Number(new URLSearchParams(location.search).get("scale")||1),.1,1);
  canvas.width=2*Math.round(board.width*scale/2);canvas.height=2*Math.round(board.height*scale/2);
  const camera=makeCamera(board,atlas,track);
  const options={performance:cfg.performance??{},projectPoint:(f,uv,shot)=>camera.projectUv(f,uv,shot),cameraScale:(f,shot)=>camera(f,shot).k};
  const layers=await Promise.all(atlas.layers.map(async l=>{
    const binding=bindLayer(l,atlas,board,options);
    const [image]=await Promise.all([picture("/project/generated/"+l.src),binding.ready]);
    return {...l,binding,image};
  }));
  const byId=new Map(layers.map(l=>[l.id,l]));
  for(const l of layers){
    l.parents=[];let id=l.parent;
    while(id){const parent=byId.get(id);l.parents.unshift(parent);id=parent.parent;}
  }
  const underlay=atlas.underlay?await picture("/project/generated/"+atlas.underlay):null;
  const drawPose=makeRigPainter(atlas,base,underlay,layers,options.performance);
  const actor=makeCameraPainter(camera,drawPose);
  const fx=await makeEffects(cfg.effects,camera,actor,cfg);
  const paintPlate=makeMidground(mid,cfg,atlas,camera);
  const plates=cfg.background==="plain"?null:await Promise.all(
    ["rows","grain"].map(k=>picture("/local/background-"+k+".png")));
  const endingFrames=new Map();
  function background(c,sourceFrame){
    c.fillStyle=cfg.paper??"#fffaff";c.fillRect(0,0,W,H);
    if(plates){
      const col=limit(Math.floor(sourceFrame),0,plates[0].width-1);
      c.drawImage(plates[0],col,0,1,plates[0].height,0,0,W,H);
      c.save();c.globalAlpha=.3;c.drawImage(plates[1],0,0,W,H);c.restore();
    }
  }
  async function ending(c,f){
    if(cfg.ending!=="titles"){
      const id=Math.floor((f-554)/2);
      if(!endingFrames.has(id)){
        endingFrames.set(id,await picture("/local/ending/"+String(id).padStart(3,"0")+".png"));
        if(endingFrames.size>6)endingFrames.delete(endingFrames.keys().next().value);
      }
      c.drawImage(endingFrames.get(id),0,0,W,H);return;
    }
    c.fillStyle=cfg.ink??"#15121a";c.fillRect(0,0,W,H);
    const first=f<712,alpha=first?ease((f-562)/34):ease((f-712)/9);
    c.save();c.globalAlpha=alpha;c.textAlign="center";c.textBaseline="middle";
    c.fillStyle=cfg.paper??"white";c.font="900 43px system-ui,sans-serif";
    c.fillText(first?cfg.title:(cfg.quotes?.at(-1)||cfg.name),W/2,H*.48,W*.88);
    c.fillStyle=cfg.accent??"#f070c9";c.font="700 20px system-ui,sans-serif";
    c.fillText(first?cfg.name:cfg.title,W/2,H*.55,W*.72);c.restore();
  }
  async function draw(frame){
    const f=limit(Math.round(frame),0,board.frames-1),p=camera(f);
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    if(p.shot.graphic){
      if(!fx.ending(ctx,f))await ending(ctx,f);
    }else{
      background(ctx,p.sourceFrame);fx.behind(ctx,f);paintPlate(ctx,f);
      fx.trails(ctx,f);fx.actor(ctx,f);fx.front(ctx,f);
    }
    fx.finish(ctx,f);
  }
  await draw(0);
  return {board,draw,study:makeMaterialStudy(layers,atlas,board,options.performance)};
}

window.ready=create().then(api=>{
  window.drawFrame=api.draw;
  window.materialStudy=api.study;
  const play=document.querySelector("#play"),seek=document.querySelector("#seek"),time=document.querySelector("#time");
  const audio=new Audio("/local/music.m4a");
  let playing=false,clock=0,current=0,withAudio=false,sequence=0;
  async function show(f){
    current=limit(f,0,api.board.frames-1);
    await api.draw(current);seek.value=current;time.textContent=(current/60).toFixed(2)+" s";
  }
  function stop(){playing=false;sequence++;audio.pause();play.textContent="播放";}
  async function tick(id){
    if(!playing||id!==sequence)return;
    const t=withAudio?audio.currentTime:(performance.now()-clock)/1000;
    await show(Math.floor(t*60));
    if(id!==sequence)return;
    if(current>=api.board.frames-1||audio.ended&&withAudio)stop();
    else requestAnimationFrame(()=>tick(id));
  }
  play.disabled=false;
  play.onclick=async()=>{
    if(playing){stop();return}
    if(current>=api.board.frames-1)current=0;
    audio.currentTime=current/60;
    try{await audio.play();withAudio=true;}catch{withAudio=false;}
    clock=performance.now()-current/60*1000;playing=true;play.textContent="暂停";tick(++sequence);
  };
  seek.oninput=async()=>{stop();await show(Number(seek.value));};
  return true;
}).catch(e=>{document.querySelector("#error").textContent=e.message;throw e;});

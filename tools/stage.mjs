import {bindLayer,ease,makeCamera} from "./motion.mjs";
import {makeEffects} from "../effects/index.mjs";

const canvas=document.querySelector("#scene"),ctx=canvas.getContext("2d",{alpha:false});
const W=480,H=480*16/9, limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const reveal=(f,start,span)=>ease((f-start)/span);
async function json(url,optional=false){
  const r=await fetch(url);if(optional&&r.status===404)return null;
  if(!r.ok)throw Error("Missing "+url+" ("+r.status+")");return r.json();
}
async function picture(url){
  const im=new Image();im.src=url;await im.decode();return im;
}
function fittedText(c,txt,x,y,width,size,color,weight=800,align="left"){
  if(!txt)return;
  c.save();c.font=weight+" "+size+"px system-ui, sans-serif";
  c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;
  c.fillText(txt,x,y,width);c.restore();
}

async function create(){
  const [cfg,atlas,board,track,base,mid]=await Promise.all([json("/project/project.json"),
    json("/project/generated/atlas.json"),json("/storyboard/vtype.json"),json("/local/camera.json",true),
    picture("/project/generated/base.png"),picture("/project/inputs/midground.png")]);
  const scale=limit(Number(new URLSearchParams(location.search).get("scale")||1),.1,1);
  canvas.width=2*Math.round(board.width*scale/2);canvas.height=2*Math.round(board.height*scale/2);
  const [artW,artH]=atlas.size,camera=makeCamera(board,atlas,track);
  const layers=await Promise.all(atlas.layers.map(async l=>({...l,binding:bindLayer(l,atlas,board),
    image:await picture("/project/generated/"+l.src)})));
  const byId=new Map(layers.map(l=>[l.id,l]));
  for(const layer of layers){
    layer.parents=[];let id=layer.parent;
    while(id){const parent=byId.get(id);layer.parents.unshift(parent);id=parent.parent;}
  }
  function actor(c,f){
    const p=camera(f);if(p.shot.graphic)return;
    c.save();c.translate(p.x,p.y);c.scale(p.k,p.k);
    function draw(layer){
      c.save();for(const parent of layer.parents)parent.binding.transform(c,f);
      layer.binding.paint(c,layer.image,f);c.restore();
    }
    for(const l of layers)if(l.behind)draw(l);
    c.drawImage(base,0,0,artW,artH);
    for(const l of layers)if(!l.behind)draw(l);
    c.restore();
  }
  const fx=makeEffects(cfg.effects??[],camera,actor), endingFrames=new Map();
  const plates=cfg.background==="reference" ? await Promise.all(
    ["rows","grain"].map(k=>picture("/local/background-"+k+".png"))) : null;
  const paper=cfg.paper??"#eee9f1",accent=cfg.accent??"#da74d4",ink=cfg.ink??"#16162a";
  function background(c,p,f){
    c.fillStyle=paper;c.fillRect(0,0,W,H);
    if(plates){
      const col=Math.min(plates[0].width-1,Math.floor(f/2));
      c.drawImage(plates[0],col,0,1,plates[0].height,0,0,W,H);
      c.save();c.globalAlpha=.3;c.drawImage(plates[1],0,0,W,H);c.restore();
    }
    const fit=Math.max(W/mid.width,H/mid.height)*1.115,parallax=cfg.parallax??.038;
    const x=limit((p.x-W*.5)*parallax,-W*.05,W*.05),y=limit((p.y-H*.5)*parallax,-H*.05,H*.05);
    const entry=cfg.midgroundReveal;
    const open=entry?reveal(f,entry[0],Math.max(1,entry[1]-entry[0])):1;
    c.save();c.globalAlpha=(cfg.midgroundOpacity??.75)*open;
    c.drawImage(mid,(W-mid.width*fit)/2+x,(H-mid.height*fit)/2+y,mid.width*fit,mid.height*fit);c.restore();
    if(cfg.backgroundWord&&f<554){
      c.save();c.globalAlpha=.53;
      fittedText(c,cfg.backgroundWord,12,80+18*Math.sin(f/35),W-24,98,"#fff",950);c.restore();
    }
  }
  function titleCard(c,f){
    const left=22,right=W-15,top=34;
    const arrival=reveal(f,400,29);
    c.save();c.translate((1-arrival)*W*.8,0);
    c.fillStyle=accent;c.fillRect(right-235,top+8,236,56);
    c.fillStyle=ink;c.fillRect(right-240,top,238,57);
    fittedText(c,cfg.title,right-228,top+13,192,10,"#fff",650);
    fittedText(c,cfg.name,right-228,top+38,209,27,"#fff",900);c.restore();
    const cardY=H*.665;
    c.save();c.translate(-W*(1-reveal(f,380,23)),0);
    c.fillStyle=ink;c.fillRect(left,cardY,72,20);
    fittedText(c,cfg.tag??"V-TYPE",left+5,cardY+11,61,10,"#fff");
    fittedText(c,cfg.title,left+12,cardY+40,210,23,ink,900);c.restore();
    (cfg.quotes??[]).forEach((line,i)=>{
      c.save();c.font="700 12px system-ui,sans-serif";
      const width=limit(c.measureText("// "+line).width+17,55,W-50);
      const x=left-(width+left)*(1-reveal(f,388+8*i,21)),y=cardY+57+i*26;
      c.fillStyle=ink;c.fillRect(x,y,width,21);
      fittedText(c,"// "+line,x+6,y+10.5,width-12,12,"#fff",700);c.restore();
    });
  }
  async function ending(c,f){
    if(cfg.ending==="reference"){
      const id=Math.floor((f-554)/2);
      if(!endingFrames.has(id)){
        endingFrames.set(id,await picture("/local/ending/"+String(id).padStart(3,"0")+".png"));
        if(endingFrames.size>6)endingFrames.delete(endingFrames.keys().next().value);
      }
      c.drawImage(endingFrames.get(id),0,0,W,H);return;
    }
    c.fillStyle=ink;c.fillRect(0,0,W,H);
    if(f<712){
      c.globalAlpha=reveal(f,562,34);
      fittedText(c,cfg.title,W/2,H*.47,W*.83,43,paper,900,"center");
      fittedText(c,cfg.name,W/2,H*.54,W*.72,20,accent,700,"center");
    }else{
      c.globalAlpha=reveal(f,712,9);
      c.fillStyle=accent;c.fillRect(32,H*.44,W-64,27);
      fittedText(c,cfg.title,W/2,H*.44+14,W-82,12,ink,800,"center");
      fittedText(c,cfg.quotes?.at(-1)||cfg.name,W/2,H*.54,W-44,39,paper,900,"center");
    }
    c.globalAlpha=1;
  }
  async function draw(frame){
    const f=limit(Math.round(frame),0,board.frames-1),p=camera(f);
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    if(p.shot.graphic)await ending(ctx,f);
    else{
      background(ctx,p,f);fx.trails(ctx,f);actor(ctx,f);
      if(p.shot.name==="reveal")titleCard(ctx,f);
    }
    fx.finish(ctx,f);
  }
  await draw(0);
  return {board,draw};
}

window.ready=create().then(api=>{
  window.drawFrame=api.draw;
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

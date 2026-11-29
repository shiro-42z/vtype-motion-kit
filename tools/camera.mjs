// The score stores a semantic point on the screen, log figure height and optical roll.
// Coordinates in the score use the 480 × 852 design grid. Art stays in its own pixels.
const WIDTH=480, HEIGHT=852;
const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const mix=(a,b,t)=>a+(b-a)*t;
const probes=[[240,426],[120,426],[360,426],[240,246],[240,606]];

function hermite(rows,time,dimensions){
  const at=clamp(time,0,rows.length-1),frame=Math.floor(at),t=at-frame;
  const a=rows[frame],b=rows[Math.min(rows.length-1,frame+1)];
  const t2=t*t,t3=t2*t;
  return Array.from({length:dimensions},(_,j)=>
    (2*t3-3*t2+1)*a[j]+(t3-2*t2+t)*a[j+dimensions]+
    (3*t2-2*t3)*b[j]+(t3-t2)*b[j+dimensions]);
}
function linear(rows,time){
  const at=clamp(time,0,rows.length-1),frame=Math.floor(at),next=Math.min(frame+1,rows.length-1);
  return rows[frame].map((v,j)=>mix(v,rows[next][j],at-frame));
}
export function projectPoint(p,[x,y]){
  const c=p.k*Math.cos(p.angle),s=p.k*Math.sin(p.angle);
  return [p.x+c*x-s*y,p.y+s*x+c*y];
}
function displacement(a,b){
  const ratio=b.k/a.k,rot=b.angle-a.angle,c=ratio*Math.cos(rot),s=ratio*Math.sin(rot);
  return probes.map(([x,y])=>Math.hypot(b.x+c*(x-a.x)-s*(y-a.y)-x,
    b.y+s*(x-a.x)+c*(y-a.y)-y)).sort((x,y)=>x-y)[2];
}

function featureUnits(bodyHeight,feature,expectedFraction){
  if(!expectedFraction||!(feature>1))return bodyHeight;
  // Short marks such as pupils or the rims of an ornament have appreciable endpoint
  // uncertainty. A similar-looking subject uses the more repeatable full-figure gauge.
  const logRatio=Math.log(feature/(bodyHeight*expectedFraction));
  const t=clamp((Math.abs(logRatio)-Math.log(1.20))/(Math.log(1.55)-Math.log(1.20)));
  const influence=t*t*(3-2*t);
  return bodyHeight*Math.exp(logRatio*influence);
}
function costumeAnchor(atlas,pixels,figureHeight){
  const mark=atlas.anchors.waist, line=atlas.framing?.spans?.waist;
  const torso=atlas.layers?.find(l=>l.motion?.type==="recoil"&&l.role!=="prop"&&l.role!=="detail");
  if(!line){
    const measured=pixels(mark),regions=torso?.motion.volumes??[];
    if(regions.length!==2)return measured;
    // For a natural waist without a seam, reconcile a nearby single click with
    // the front midline halfway from the chest to the pelvic support. A distant
    // garment ornament is an intentionally different focal point and stays put.
    const a=pixels(regions[0].center),b=pixels(regions[1].center),hip=pixels(atlas.anchors.body);
    const middle=a.map((v,i)=>(v+b[i]+2*hip[i])/4);
    const distance=Math.hypot(middle[0]-measured[0],middle[1]-measured[1])/figureHeight;
    const t=clamp((.065-distance)/.03),influence=.8*t*t*(3-2*t);
    return measured.map((v,i)=>mix(v,middle[i],influence));
  }
  const upper=torso?.pivot??atlas.anchors.face;
  const axis=atlas.framing?.torsoAxis??[upper,atlas.anchors.body];
  const [a,b]=line.map(pixels),[c,d]=axis.map(pixels);
  const dx=b[0]-a[0],dy=b[1]-a[1],ux=d[0]-c[0],uy=d[1]-c[1],det=dx*uy-dy*ux;
  if(Math.abs(det)<1e-6)return pixels(mark);
  const along=((c[0]-a[0])*uy-(c[1]-a[1])*ux)/det;
  const down=((c[0]-a[0])*dy-(c[1]-a[1])*dx)/det;
  if(along<0||along>1||down<0||down>1)return pixels(mark);
  return [a[0]+along*dx,a[1]+along*dy];
}

export function makeCamera(board,atlas,score){
  if(score?.version!==2)throw Error("Initialize reference resources again to install camera score v2.");
  const {lenses,attitude}=score,[w,h]=atlas.size;
  const bounds=atlas.framing?.figureBounds??[0,0,1,1],figureHeight=h*(bounds[3]-bounds[1]);
  if(!(figureHeight>0))throw Error("framing.figureBounds must contain the visible figure.");
  const pixels=([u,v])=>[u*w,v*h];
  const extents=Object.fromEntries(Object.entries(atlas.framing?.spans??{}).map(([name,span])=>{
    if(!Array.isArray(span)||span.length!==2)throw Error("Expected two measurement endpoints for "+name);
    const [a,b]=span.map(pixels);
    return [name,Math.hypot(a[0]-b[0],a[1]-b[1])];
  }));
  const registrations=lenses.map((lens,i)=>{
    const anchor=lens.focus==="waist"?costumeAnchor(atlas,pixels,figureHeight):pixels(atlas.anchors[lens.focus]);
    const feature=extents[lens.focus];
    // The reveal is always calibrated against the body, even though it tracks the eyes.
    const featureRatio=lens.phase==="reveal"?0:score.featureRatios[lens.focus];
    const units=featureUnits(figureHeight,feature,featureRatio);
    return {lens,shot:board.shots[i],anchor,units,panX:0};
  });
  const indexForName=new Map(board.shots.map((shot,i)=>[shot.name,i]));
  const seams=score.crossings.map(s=>({...s,index:lenses.findIndex(l=>l.range[0]===s.cut)}));
  const group=board.shots.map((s,i)=>{
    while(seams.some(c=>c.index===i))i--;return i;
  });
  function sourceFrame(frame){
    const {lead,retimeAt,end}=score.clock;
    if(frame<=retimeAt)return Math.max(0,frame/2+lead);
    return mix(retimeAt/2+lead,end-1,(frame-retimeAt)/(score.frontFrames-1-retimeAt));
  }
  function shotIndex(f,src){
    if(f>=score.frontFrames)return f<board.shots.at(-1).from?board.shots.length-2:board.shots.length-1;
    return lenses.findIndex(l=>src<l.range[1]);
  }
  function poseAt(index,source,f){
    const registration=registrations[index];
    const phase=registration?.lens.phase??"graphic";
    const info={shot:board.shots[index],index,group:group[index],phase,sourceFrame:source};
    if(!registration?.lens.keys)return {...info,x:0,y:0,k:1,angle:0,visible:false};
    const {lens,units,anchor,panX}=registration;
    const [u,v,logHeight,lensAngle]=hermite(lens.keys,source-lens.start,4);
    const height=HEIGHT*Math.exp(logHeight),k=height/units;
    let angle=lensAngle,focusX=WIDTH*u+panX,focusY=HEIGHT*v;
    if(phase!=="insert"){
      // The optical shutter samples one held character exposure. Apply its separate
      // translation and banking once, at the same output frame for all shutter taps.
      const frame=clamp(Math.round(f),0,score.frontFrames-1),roll=attitude.roll[frame];
      const [dx,dy]=attitude.offsets[lens.focus][frame];
      const c=Math.cos(lensAngle)*height,s=Math.sin(lensAngle)*height;
      focusX+=c*dx-s*dy;focusY+=s*dx+c*dy;angle+=roll;
    }
    const c=k*Math.cos(angle),s=k*Math.sin(angle);
    return {...info,k,angle,x:focusX-c*anchor[0]+s*anchor[1],
      y:focusY-s*anchor[0]-c*anchor[1],visible:!score.heldBack.includes(Math.floor(source))};
  }
  // Keep the approved close crops and relative pullback. Only an unusually wide
  // figure receives a constant reveal-shot magnification/pan correction. A long
  // accessory outside figureBounds never contributes to this measurement.
  const revealIndex=lenses.findIndex(lens=>lens.phase==="reveal");
  const settledFrame=492,settledSource=sourceFrame(settledFrame);
  const extent=p=>{
    const corners=[[bounds[0],bounds[1]],[bounds[2],bounds[1]],[bounds[0],bounds[3]],[bounds[2],bounds[3]]];
    const xs=corners.map(uv=>projectPoint(p,pixels(uv))[0]);
    return [Math.min(...xs),Math.max(...xs)];
  };
  const settled=()=>extent(poseAt(revealIndex,settledSource,settledFrame));
  const [left,right]=settled();
  const reveal=registrations[revealIndex],widthBudget=1.12*WIDTH;
  if(right-left>widthBudget){
    reveal.units*=((right-left)/widthBudget);
    const [lo,hi]=settled(),margin=.08*WIDTH;
    reveal.panX=clamp(0,-margin-lo,WIDTH+margin-hi);
  }
  function crossing(source){
    const seam=seams.find(s=>source>=s.range[0]&&source<s.range[1]);
    if(!seam)return null;
    return {index:seam.index,normal:seam.n,
      progress:clamp(hermite(seam.progress,source-seam.range[0],1)[0])};
  }
  function camera(frame,name){
    const f=clamp(frame,0,board.frames-1),source=sourceFrame(Math.min(f,score.frontFrames-1));
    const index=name===undefined?shotIndex(f,source):indexForName.get(name);
    if(index===undefined||index<0)throw Error("Unrecognized camera shot "+name);
    const pose=poseAt(index,source,f);
    if(pose.phase==="graphic")return pose;
    const [blur,blurAngle,whiteout]=linear(score.exposure,source);
    return {...pose,blur,blurAngle,whiteout,cardFrame:clamp(181+source-score.cardStart,0,274),
      introBands:source<score.entryBands.length?linear(score.entryBands,source):null,
      exitBands:source>=score.clock.end-score.exitBands.length?
        score.exitBands[Math.floor(source)-(score.clock.end-score.exitBands.length)]:null};
  }
  camera.projectUv=(frame,uv,shot)=>projectPoint(camera(frame,shot),pixels(uv));
  camera.motion=(from,to,name)=>{
    const frame=clamp(to,0,score.frontFrames-1),src=sourceFrame(frame);
    const next=name===undefined?shotIndex(frame,src):indexForName.get(name);
    if(next===undefined)throw Error("Unrecognized camera shot "+name);
    const start=clamp(from,board.shots[group[next]].from,frame),prior=sourceFrame(start);
    const measure=i=>displacement(poseAt(i,prior,start),poseAt(i,src,frame));
    const seam=name===undefined?crossing(src):null;
    return seam ? mix(measure(seam.index-1),measure(seam.index),seam.progress):measure(next);
  };
  camera.poseAt=poseAt;
  camera.crossing=crossing;
  return camera;
}

function surface(w,h){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const c=canvas.getContext("2d");
  c.setTransform(w/WIDTH,0,0,h/HEIGHT,0,0);
  return c;
}
function clear(c){
  c.globalAlpha=1;c.globalCompositeOperation="source-over";c.filter="none";c.clearRect(0,0,WIDTH,HEIGHT);
}
function wipeMatte(c,normal,progress,arriving){
  const [nx,ny]=normal,feather=41,extent=WIDTH/2*Math.abs(nx)+HEIGHT/2*Math.abs(ny);
  const position=mix(-extent-feather,extent+feather,progress);
  const x=WIDTH/2+position*nx,y=HEIGHT/2+position*ny;
  const edge=c.createLinearGradient(x-nx*feather,y-ny*feather,x+nx*feather,y+ny*feather);
  edge.addColorStop(0,arriving?"white":"transparent");edge.addColorStop(1,arriving?"transparent":"white");
  c.save();c.globalCompositeOperation="destination-in";c.fillStyle=edge;c.fillRect(0,0,WIDTH,HEIGHT);c.restore();
}
function shutterSpeed(a,b){
  const ratio=b.k/a.k,rot=b.angle-a.angle,c=ratio*Math.cos(rot),s=ratio*Math.sin(rot);
  const x=WIDTH/2-a.x,y=HEIGHT/2-a.y;
  return Math.hypot(b.x+c*x-s*y-WIDTH/2,b.y+s*x+c*y-HEIGHT/2,215*Math.log(ratio),180*rot);
}

export function makeCameraPainter(camera,drawPose){
  // A thumbnail trail and a full-resolution film have independent shutter buffers.
  const buffers=new Map();
  function at(c,p,f){
    c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.scale(p.k,p.k);
    drawPose(c,p,f);c.restore();
  }
  function surfaceFor(target,name){
    const key=target.canvas.width+"x"+target.canvas.height+":"+name;
    if(!buffers.has(key))buffers.set(key,surface(target.canvas.width,target.canvas.height));
    const c=buffers.get(key);clear(c);return c;
  }
  function expose(c,i,src,f,blur){
    const sample=t=>camera.poseAt(i,t,f);
    const speed=shutterSpeed(sample(src-.5),sample(src+.5));
    if(speed<8){at(c,sample(src),f);return;}
    const span=clamp(.24+speed/200+blur*.022,.24,.78);
    const count=clamp(Math.ceil(speed*span/2.8),5,27);
    const shutter=surfaceFor(c,"shutter");shutter.globalCompositeOperation="lighter";
    let total=0;
    for(let n=0;n<count;n++)total+=1+.5*Math.sin(Math.PI*(n+.5)/count);
    for(let n=0;n<count;n++){
      shutter.globalAlpha=(1+.5*Math.sin(Math.PI*(n+.5)/count))/total;
      at(shutter,sample(src+span*((n+.5)/count-.5)),f);
    }
    c.save();
    if(speed*span>22)c.filter="blur("+Math.min(2.9,speed*span*.028)+"px)";
    c.drawImage(shutter.canvas,0,0,WIDTH,HEIGHT);c.restore();
  }
  return (c,f)=>{
    const p=camera(f);
    if(!p.visible)return;
    const draw=(out,i)=>expose(out,i,p.sourceFrame,f,p.blur);
    const seam=camera.crossing(p.sourceFrame);
    if(!seam){draw(c,p.index);return;}
    if(seam.progress<.001){draw(c,seam.index-1);return;}
    if(seam.progress>.999){draw(c,seam.index);return;}
    const a=surfaceFor(c,"outgoing"),b=surfaceFor(c,"incoming");
    draw(a,seam.index-1);draw(b,seam.index);
    wipeMatte(a,seam.normal,seam.progress,false);wipeMatte(b,seam.normal,seam.progress,true);
    a.globalCompositeOperation="lighter";a.drawImage(b.canvas,0,0,WIDTH,HEIGHT);
    c.drawImage(a.canvas,0,0,WIDTH,HEIGHT);
  };
}

const width=320,height=568,pixels=width*height;
const probes=[[240,426],[120,426],[360,426],[240,246],[240,606]];
const clamp=x=>Math.max(0,Math.min(1,x));
const curve=x=>{const v=clamp(x);return v*v*(3-2*v);};
const ramp=(value,[lo,hi])=>curve((value-lo)/Math.max(.001,hi-lo));
const sweepKeys=[[150,0],[158,1],[170,1],[185,0],[235,0],[242,.9],[246,.9],[251,0],[304,0],[308,1],[310,1],[314,.45],[317,.65],[324,0],[367,0],[373,.9],[375,1],[376,0]];
const defaults=[[8,"#45a8f7",.28],[6,"#54c2ff",.39],[4,"#75d6ff",.51],[2,"#a6e8ff",.63]];

export function selected(o,f){
  return o.enabled!==false&&(!o.frames||o.frames.includes(f))&&(!o.ranges||o.ranges.some(([a,b])=>f>=a&&f<b));
}
function projectDistance(a,b){
  const k=b.k/a.k,t=(b.angle||0)-(a.angle||0),cos=k*Math.cos(t),sin=k*Math.sin(t);
  return probes.map(([x,y])=>Math.hypot(b.x+cos*(x-a.x)-sin*(y-a.y)-x,b.y+sin*(x-a.x)+cos*(y-a.y)-y)).sort((x,y)=>x-y)[2];
}
export function motionWeights(o,camera){
  const preset=o.preset==="v07",m=o.motion===false?null:(o.motion??(preset?{}:null));
  const weights=new Float32Array(892);let group,start=0;
  for(let f=0;f<weights.length;f++){
    const now=camera(f);
    if(now.group!==group){start=f;group=now.group;}
    if(!selected(o,f)||(preset&&!o.ranges&&f>=376))continue;
    if(!m){weights[f]=1;continue;}
    if(now.shot?.graphic||now.phase==="intro"||f===start)continue;
    const recent=Math.max(start,f-2),older=Math.max(start,f-(m.windowFrames??6));
    const travel=at=>camera.motion?camera.motion(at,f):projectDistance(camera(at),now);
    weights[f]=ramp(travel(recent)/(f-recent),m.speed??[5,12])*ramp(travel(older),m.travel??[32,65]);
  }
  if(preset&&m){
    // Reject entire low-energy excursions; leave the shoulders of qualifying sweeps intact.
    for(let f=0;f<weights.length;){
      if(!weights[f]){f++;continue;}
      let end=f,max=0;while(end<weights.length&&weights[end]>0){max=Math.max(max,weights[end]);end++;}
      if(max<(m.minimumPeak??.2))weights.fill(0,f,end);
      f=end;
    }
  }
  return weights;
}
function sweepStrength(frame){
  for(let i=1;i<sweepKeys.length;i++){
    const [a,x]=sweepKeys[i-1],[b,y]=sweepKeys[i];
    if(a<=frame&&frame<=b)return x+(y-x)*curve((frame-a)/(b-a));
  }
  return 0;
}
function surface(){
  const c=document.createElement("canvas");c.width=width;c.height=height;
  return c.getContext("2d",{willReadFrequently:true});
}
function silhouette(ctx,draw,frame){
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);
  ctx.setTransform(width/480,0,0,height/852,0,0);draw(ctx,frame);
  const rgba=ctx.getImageData(0,0,width,height).data,alpha=new Uint8Array(pixels),rim=new Uint8Array(pixels);
  for(let i=0;i<pixels;i++)alpha[i]=rgba[i*4+3];
  const horizontal=new Uint8Array(pixels);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    horizontal[i]=Math.min(alpha[i],alpha[i-Math.min(x,1)],alpha[i-Math.min(x,2)],
      alpha[i+Math.min(width-1-x,1)],alpha[i+Math.min(width-1-x,2)]);
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    rim[i]=alpha[i]-Math.min(horizontal[i],horizontal[i-width*Math.min(y,1)],horizontal[i-width*Math.min(y,2)],
      horizontal[i+width*Math.min(height-1-y,1)],horizontal[i+width*Math.min(height-1-y,2)]);
  }
  return {alpha,rim};
}
// Exact squared Euclidean distance to the current silhouette, evaluated on the
// smaller exposure grid. Each pass computes the lower envelope of parabolas.
function distances(alpha){
  const dist=new Float64Array(pixels);
  const n=Math.max(width,height),v=new Int32Array(n),z=new Float64Array(n+1),line=new Float64Array(n);
  function pass(offset,step,count){
    let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
    for(let q=0;q<count;q++)line[q]=dist[offset+q*step];
    for(let q=1;q<count;q++){
      let intersect;
      while(true){
        const prev=v[k];intersect=((line[q]+q*q)-(line[prev]+prev*prev))/(2*(q-prev));
        if(intersect>z[k])break;
        k--;
      }
      v[++k]=q;z[k]=intersect;z[k+1]=Infinity;
    }
    k=0;
    for(let q=0;q<count;q++){
      while(z[k+1]<q)k++;
      const delta=q-v[k];dist[offset+q*step]=delta*delta+line[v[k]];
    }
  }
  for(let i=0;i<pixels;i++)dist[i]=alpha[i]>92?0:1e8;
  for(let y=0;y<height;y++)pass(y*width,1,width);
  for(let x=0;x<width;x++)pass(x,width,height);
  return dist;
}
export function createTrails(options,camera,draw){
  const mask=surface(),plate=surface(),history=new Map(),tint=surface();
  const passes=options.map(o=>{
    const layers=(o.layers??defaults).map(([age,color,opacity])=>{
      if(!Number.isInteger(age)||age<1)throw Error("trail.layers delay must be a positive frame count");
      tint.fillStyle=color;tint.fillRect(0,0,1,1);
      return {age,rgb:tint.getImageData(0,0,1,1).data.slice(0,3),opacity};
    });
    return {o,layers,weights:motionWeights(o,camera)};
  });
  function get(f){
    if(!history.has(f)){
      history.set(f,silhouette(mask,draw,f));
      if(history.size>32)history.delete(history.keys().next().value);
    }
    return history.get(f);
  }
  return function paint(c,f){
    for(const {o,layers,weights} of passes){
      const gain=weights[f]*(o.opacity??1);
      if(gain<=0||camera(f).shot?.graphic)continue;
      const group=camera(f).group;
      const exposures=layers.filter(l=>f>=l.age&&camera(f-l.age).group===group).map(l=>({...l,mask:get(f-l.age)}));
      if(!exposures.length)continue;
      const current=get(f).alpha,dist=distances(current),img=plate.createImageData(width,height),out=img.data;
      const preset=o.preset==="v07",sweep=preset?sweepStrength(f):0;
      for(let i=0;i<pixels;i++){
        if(current[i]===255)continue;
        let a=0,r=0,g=0,b=0;
        for(const layer of exposures){
          const edge=layer.mask.rim[i]/255,revealed=Math.max(0,(layer.mask.alpha[i]-current[i])/255-.038);
          const l=Math.min(.87,layer.opacity*revealed*(.74+.44*edge));
          r=r*(1-l)+l*layer.rgb[0];g=g*(1-l)+l*layer.rgb[1];b=b*(1-l)+l*layer.rgb[2];a=a*(1-l)+l;
        }
        if(a<=0)continue;
        const d=Math.sqrt(dist[i]),reach=o.reach??(preset?32:0);
        const fade=reach>0?Math.exp(-((Math.max(0,d-5)/reach)**1.45)):1;
        if(a*fade<=.035)continue;
        const local=1+sweep*(1.12*(1-curve((d-18)/24))-1);
        const j=i*4;out[j]=r/a;out[j+1]=g/a;out[j+2]=b/a;out[j+3]=255*a*fade*local*gain;
      }
      plate.putImageData(img,0,0);c.drawImage(plate.canvas,0,0,480,852);
    }
  };
}

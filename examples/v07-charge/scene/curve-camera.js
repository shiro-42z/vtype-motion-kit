// The source lens moves once. Different details of Rhea can have separate artwork registrations
// under that lens, so a sweep keeps its direction even where the two characters' poses differ.
(() => {
  const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const degrees=180/Math.PI;
  function cubic(row,next,t,n) {
    const t2=t*t,t3=t2*t;
    return Array.from({length:n},(_,i)=>(2*t3-3*t2+1)*row[i]+(t3-2*t2+t)*row[i+n]
      +(3*t2-2*t3)*next[i]+(t3-t2)*next[i+n]);
  }
  function evaluate(rows,at,n) {
    at=limit(at,0,rows.length-1);
    const i=Math.floor(at);
    return cubic(rows[i],rows[Math.min(i+1,rows.length-1)],at-i,n);
  }
  function linear(rows,at) {
    const t=limit(at,0,rows.length-1),i=Math.floor(t),b=rows[Math.min(i+1,rows.length-1)];
    return rows[i].map((x,j)=>lerp(x,b[j],t-i));
  }
  function pose(shot,f) {
    if(!shot.curve)return {x:240,y:426,size:640,angle:0};
    const [x,y,z,angle]=evaluate(shot.curve,f-shot.curveStart,4);
    const size=Math.exp(z)*shot.anchorSize, c=size*Math.cos(angle),s=size*Math.sin(angle);
    const [u,v]=shot.uv;
    return {x:x-c*(u-.5)+s*(v-.5),y:y-s*(u-.5)-c*(v-.5),size,angle:angle*degrees};
  }
  function velocity(a,b) {
    const k=b.size/a.size,t=(b.angle-a.angle)/degrees,c=k*Math.cos(t),s=k*Math.sin(t);
    const x=240-a.x,y=426-a.y;
    return [b.x+c*x-s*y-240,b.y+s*x+c*y-426,Math.log(k)*215,t*180];
  }
  function sourceTime(e,frame) {
    return frame<=480?Math.max(0,frame/2+e.audioLeadFrames):
      lerp(240+e.audioLeadFrames,e.sourceEnd-1,(frame-480)/73);
  }
  window.editionCamera=(id,t)=>{
    const data=window.editionCameraData,e=data.editions[id],frame=limit(t*data.fps,0,553),f=sourceTime(e,frame);
    const shot=e.shots.find(s=>f<s.range[1])||e.shots.at(-1);
    const cam=pose(shot,f),[blur,blurAngle,whiteout]=linear(e.fx,f);
    const landmarks={};
    const c=cam.size*Math.cos(cam.angle/degrees),s=cam.size*Math.sin(cam.angle/degrees);
    for(const [key,[u,v]] of Object.entries(data.landmarks)){
      landmarks[key]={x:cam.x+c*(u-.5)-s*(v-.5),y:cam.y+s*(u-.5)+c*(v-.5)};
    }
    return {...cam,landmarks,sourceFrame:f,phase:shot.phase,shot:shot.id,subject:shot.subject,
      shotProgress:(f-shot.range[0])/(shot.range[1]-shot.range[0]),revealFrame:(e.revealSourceFrame-e.audioLeadFrames)*2,
      cardFrame:limit(181+f-e.cardStart,0,274),clear:shot.phase==="reveal"&&f>=e.cardStart+20,
      introBands:f<29?linear(e.introBands,f):undefined,
      exitBands:f>=e.sourceEnd-14?e.exitBands[Math.min(13,Math.floor(f-(e.sourceEnd-14)))]:undefined,
      blur,blurAngle,whiteout,cutData:e,shotData:shot};
  };

  function surface() {
    const canvas=document.createElement("canvas");
    // Match the MP4 raster. The extra surfaces are used only during a seam or a shutter exposure.
    canvas.width=1080;canvas.height=1920;
    const ctx=canvas.getContext("2d");ctx.setTransform(1080/480,0,0,1920/852,0,0);
    return ctx;
  }
  let shutter,first,second;
  function clear(c) {
    c.globalCompositeOperation="source-over";c.globalAlpha=1;c.clearRect(0,0,480,852);
  }
  function expose(out,img,shot,f,artist,smear) {
    const a=pose(shot,f-.5),b=pose(shot,f+.5);
    const speed=Math.hypot(...velocity(a,b));
    if(speed<8){artist(out,img,pose(shot,f));return}
    const exposure=limit(.24+speed/200+smear*.022,.24,.78);
    const taps=limit(Math.ceil(speed*exposure/2.8),5,27);
    shutter??=surface();clear(shutter);
    shutter.globalCompositeOperation="lighter";
    // Premultiplied, centred shutter samples follow the curved path, including roll and zoom.
    let total=0;
    for(let i=0;i<taps;i++)total+=1+.5*Math.sin(Math.PI*(i+.5)/taps);
    for(let i=0;i<taps;i++){
      shutter.globalAlpha=(1+.5*Math.sin(Math.PI*(i+.5)/taps))/total;
      artist(shutter,img,pose(shot,f+exposure*((i+.5)/taps-.5)));
    }
    out.save();
    if(speed*exposure>22)out.filter="blur("+Math.min(2.9,speed*exposure*.028)+"px)";
    out.drawImage(shutter.canvas,0,0,480,852);out.restore();
  }
  function matte(c,normal,progress,arriving) {
    const [nx,ny]=normal;
    const extent=240*Math.abs(nx)+426*Math.abs(ny), feather=41;
    const position=lerp(-extent-feather,extent+feather,progress);
    const x=240+position*nx,y=426+position*ny;
    const edge=c.createLinearGradient(x-nx*feather,y-ny*feather,x+nx*feather,y+ny*feather);
    edge.addColorStop(0,arriving?"#fff":"transparent");
    edge.addColorStop(1,arriving?"transparent":"#fff");
    c.save();c.globalCompositeOperation="destination-in";c.fillStyle=edge;c.fillRect(0,0,480,852);c.restore();
  }
  window.drawCurveSingle=(c,img,cam,artist)=>expose(c,img,cam.shotData,cam.sourceFrame,artist,cam.blur);
  window.drawCurveExposure=(c,img,cam,artist,staff)=>{
    const e=cam.cutData,active=cam.shotData,f=cam.sourceFrame;
    const crossing=e.crossings.find(q=>f>=q.range[0]&&f<q.range[1]);
    const device=e.shots.find(s=>s.id==="v04-3");
    function draw(out,shot,weight=1){
      if(shot===device){
        expose(out,img,e.shots[4],f,artist,cam.blur);
        out.save();out.globalAlpha*=weight;expose(out,staff(),device,f,artist,cam.blur);out.restore();
      }else expose(out,img,shot,f,artist,cam.blur);
    }
    if(!crossing){
      const offset=Math.floor(f)-e.detailEntry.frame;
      if(offset>=0&&offset<e.detailEntry.bounds.length){
        const bounds=e.detailEntry.bounds[offset];
        if(!bounds)return;
      }
      draw(c,active);
      return;
    }
    const idx=e.shots.findIndex(s=>s.range[0]===crossing.cut);
    const progress=limit(evaluate(crossing.progress,f-crossing.range[0],1)[0],0,1);
    if(crossing.kind==="raisedDevice"){
      draw(c,device,1-limit((progress-.77)/.23,0,1));
      return;
    }
    if(progress<.001){draw(c,e.shots[idx-1]);return}
    if(progress>.999){draw(c,e.shots[idx]);return}
    first??=surface();second??=surface();clear(first);clear(second);
    draw(first,e.shots[idx-1]);draw(second,e.shots[idx]);
    matte(first,crossing.n,progress,false);matte(second,crossing.n,progress,true);
    first.globalCompositeOperation="lighter";first.drawImage(second.canvas,0,0,480,852);
    c.drawImage(first.canvas,0,0,480,852);
  };
})();

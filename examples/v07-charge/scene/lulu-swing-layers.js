// Independent cheek lock, fringe, rear fan, ear, and pendant in the princess's seated coordinate system.
(() => {
  const density=1600/1254, ox=window.luluWindHair?620:665, oy=117, width=window.luluWindHair?960:885, height=648;
  const atlas=new Image();
  atlas.src='assets/swing-hair-ear.png';
  (window.luluReady??=[]).push(atlas.decode());
  const followEar=window.luluFollowEar;
  if(followEar){
    followEar.image=new Image();
    followEar.image.src='assets/lulu-follow-ear.png';
    window.luluReady.push(followEar.image.decode());
  }
  const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
  function smooth(n){n=clamp(n);return n*n*(3-2*n)}
  function canvas(w,h){
    const element=document.createElement('canvas');
    element.width=w;element.height=h;
    return element.getContext('2d');
  }
  const eraser=canvas(width,height),paint=canvas(width,height),result=canvas(1,1);
  const skin=window.luluWindHair?canvas(width,height):null;
  const lastFan=[[177,-9],[186,-22],[198,-38.5],[207,-34],[216,-29],[222,-21],[228,-12],
    [234,-5],[243,0],[249,-2],[255,-6],[261,-14],[267,-25],[273,-40],[279,-54],[291,-51]];
  function sample(table,f){
    if(f<=table[0][0])return table[0][1];
    for(let i=1;i<table.length;i++){
      if(f>table[i][0])continue;
      const [x,a]=table[i-1],[y,b]=table[i],u=(f-x)/(y-x);
      // Hermite tangents keep the measured ends in motion as the fan changes direction.
      const old=table[Math.max(0,i-2)],next=table[Math.min(table.length-1,i+1)];
      const m=(b-old[1])/(y-old[0])*(y-x),n=(next[1]-a)/(next[0]-x)*(y-x);
      return (2*u-3)*u*u*(a-b)+a+(u-1)*u*((u-1)*m+u*n);
    }
    return table[table.length-1][1];
  }
  function impulse(f,at,amp,decay,frequency){
    const d=f-at;
    return d<0?0:amp*Math.exp(-d/decay)*Math.sin(d*frequency);
  }
  function wind(f){
    const running=10*Math.sin((f-17)*.061)+6*Math.sin((f+4)*.101)
      +impulse(f,26,20,17,.16)+impulse(f,57,-23,19,.16)
      +impulse(f,95,20,22,.14)+impulse(f,119,-23,18,.19)+impulse(f,151,20,20,.18);
    const shown=smooth((f-176)/16);
    return running*(1-shown)+(sample(lastFan,f)+17)*shown;
  }
  function twitch(f){
    return impulse(f,125.15,-35,3.04,.93)+impulse(f,132.18,-28,3.03,.92)
      +impulse(f,138.68,-21,3,.93)+impulse(f,184.4,-12,3.9,.65)
      +impulse(f,196.1,-7,3.5,.76)+impulse(f,44.8,-9,3.4,.71);
  }
  // Baseline V05 mesh correspondences. The stored actor already contains the coarse
  // head and fan animation. The independent pieces follow that same original pose.
  function register(x,y,v){
    if(!v)return [x,y];
    const [breath,head,wind]=v;
    const upper=smooth((.285*x+558-y-29)/155)*smooth((x-347)/86);
    const skull=upper*smooth((446-y)/165)*smooth((x-445)/83);
    const back=upper*smooth((x-755)/307)*smooth((579-y)/90);
    return [x+upper*1.95*breath-skull*(y-446)*.0069*head+back*(7.9*wind+.45*(x-906)/46*breath),
      y-upper*4.15*breath+skull*(x-660)*.0069*head+back*11.8*wind];
  }
  // Draw adjacent integer-boundary strips on an upright plate. The single seated
  // affine is applied to that plate after rasterisation, avoiding fine triangular seams.
  function draw(name,target,vertical,v,deform,material){
    const slot=(material?.slots??window.luluHairEar.slots)[name], [x,y,r,b]=slot.box,[sx,sy,w,h]=slot.tile;
    const source=material?.image??atlas;
    const range=vertical?w:h,step=vertical?4:(window.luluRootwave&&deform?2:3);
    const map=(x,y)=>{const d=deform?deform(x,y):[0,0],p=register(x,y,v);return [p[0]+d[0],p[1]+d[1]]};
    const px=n=>n*density-ox,py=n=>n*density-oy;
    if(vertical){
      // Use the visible central axis of the fan or the diagonal axis of the ear.
      const spine=xx=>name==='ear'?clamp(208-.31*(xx-737),186,210):.5*(y+b);
      let edge=Math.round(px(map(x,spine(x))[0]));
      for(let i=0;i<w;i+=step){
        const sw=Math.min(step,w-i),xa=x+(r-x)*(i+sw*.5)/w,xb=x+(r-x)*(i+sw)/w;
        const next=Math.round(px(map(xb,spine(xb))[0])),top=py(map(xa,y)[1]),bottom=py(map(xa,b)[1]);
        if(next>edge)target.drawImage(source,sx+i,sy,sw,h,edge,top,next-edge,bottom-top);
        edge=next;
      }
    }else{
      let edge=Math.round(py(map(.5*(r+x),y)[1]));
      for(let i=0;i<range;i+=step){
        const sh=Math.min(step,h-i),ya=y+(b-y)*(i+sh*.5)/h,yb=y+(b-y)*(i+sh)/h;
        const next=Math.round(py(map(.5*(r+x),yb)[1]));
        const left=px(map(x,ya)[0]),right=px(map(r,ya)[0]);
        if(next>edge)target.drawImage(source,sx,sy+i,w,sh,left,edge,right-left,next-edge);
        edge=next;
      }
    }
  }
  function restore(name,vertical,v){
    draw(name+'Erase',eraser,vertical,v);
    draw(name+'Under',paint,vertical,v);
  }
  function fan(f,v){
    const shoulder=wind(f+2),middle=wind(f-1.5),tip=wind(f-5.4);
    restore('rear',true,v);
    draw('rear',paint,true,v,(x,y)=>{
      const s=smooth((x-844)/265),belly=smooth((x-917)/153);
      const delayed=shoulder+(middle-shoulder)*s+(tip-middle)*belly;
      // The low hooked curl hangs farther from the follicle and catches the brake last.
      const curl=smooth((y-355)/115);
      return [s*(1.9+.19*delayed+curl*2.8),s*(delayed*(.74+.26*curl)
        +curl*4.7*Math.sin((f-x*.017)*.104))];
    });
  }
  function forelock(f,v){
    const a=wind(f+3),b=wind(f-.5);
    const quick=impulse(f,120,6.3,9,.33)+impulse(f,184,7.8,10,.29);
    restore('fringe',false,v);
    draw('fringe',paint,false,v,(x,y)=>{
      const g=smooth((y-153)/30);
      return [g*(.115*a+1.8*Math.sin((f+3)*.108)+quick*.34),g*(-.041*a+.63*Math.sin(f*.12))];
    });
    restore('lock',false,v);
    draw('lock',paint,false,v,(x,y)=>{
      const g=smooth((y-157)/81),windAt=a+(b-a)*g;
      return [g*(.23*windAt+2.35*Math.sin((f-3)*.106)+quick),g*(-.068*windAt+.98*Math.sin(f*.116))];
    });
  }
  function auricle(f,v,underpainted=false,frame){
    if(!underpainted)restore('ear',true,v);
    const [ring,lift]=followEar ? (followEar.jewelry[frame-followEar.first]??[0,0])
      : [.32*twitch(f-1.9)+.18*twitch(f-3.8),.055*twitch(f-.3)];
    draw('jewel',paint,false,v,(x,y)=>{
      const s=smooth((y-219)/51);
      return [s*ring*.42,(y-223)*(Math.cos(ring*Math.PI/180)-1)*s+lift];
    });
    const pose='e'+Math.round(f*2);
    if(followEar){
      draw(followEar.slots[frame]?String(frame):'rest',paint,true,v,null,followEar);
      draw('rootCover',paint,true,v,null,followEar);
    }else{
      draw(window.luluHairEar.slots[pose]?pose:'ear',paint,true,v);
      draw('earCover',paint,true,v);
    }
  }
  let priorImg,priorF,priorOutput;
  window.drawLuluLayers=(img,f,frame,originalRig)=>{
    if(!img||!window.luluHairEar||!atlas.complete||!atlas.naturalWidth)return img;
    if(priorImg===img&&priorF===f&&priorOutput===frame)return result.canvas;
    const hem=window.drawLuluHem?.(img,f,frame,originalRig)??img;
    const face=window.drawLuluFace?.(hem,f,frame)??hem;
    const w=face.naturalWidth||face.videoWidth||face.width,h=face.naturalHeight||face.videoHeight||face.height;
    const live=w===1728,k=clamp(Math.round(frame),0,553);
    const [dx,dy,roll]=live?(window.editionFlight?.[k]??[0,0,0]):[0,0,0];
    const v=live?window.luluHairEar.controls[k]:null;
    eraser.clearRect(0,0,width,height);paint.clearRect(0,0,width,height);
    if(window.luluWindHair){
      skin.clearRect(0,0,width,height);
      const brushes={draw,restore,register,eraser,paint,skin,ox,oy,density};
      if(window.luluRootwave)restore('ear',true,v);
      // The lens retimes the reference recording on the last reveal. Measured
      // music beats stay on the delivery clock (the hair renderer takes 30 fps ticks).
      const hairFrame=window.luluPulseBeat?frame/2:f;
      window.luluWindHair.rear(hairFrame,v,brushes);
      auricle(f,v,Boolean(window.luluRootwave),k);
      window.luluWindHair.front(hairFrame,v,brushes);
    }else{
      fan(f,v);auricle(f,v);forelock(f,v);
    }
    if(result.canvas.width!==w||result.canvas.height!==h){result.canvas.width=w;result.canvas.height=h}
    result.globalCompositeOperation='copy';result.drawImage(face,0,0,w,h);
    result.save();
    const scale=live?1:w/1600,theta=roll*Math.PI/180;
    result.scale(scale,scale);result.translate(826+dx+(live?64:0),916+dy+(live?64:0));
    result.rotate(theta);result.translate(-826,-916);
    if(skin){result.globalCompositeOperation='source-atop';result.drawImage(skin.canvas,ox,oy)}
    result.globalCompositeOperation='destination-out';result.drawImage(eraser.canvas,ox,oy);
    result.globalCompositeOperation='source-over';result.drawImage(paint.canvas,ox,oy);
    result.restore();result.globalCompositeOperation='source-over';
    priorImg=img;priorF=f;priorOutput=frame;
    return result.canvas;
  };
})();

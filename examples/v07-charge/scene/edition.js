// Five V-Type cuts on the reference's 480 × 852 design grid.
(() => {
  const rad=Math.PI/180;
  const limit=n=>Math.min(1,Math.max(0,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=n=>{n=limit(n);return n*n*(3-2*n)};
  const ramp=(f,a,b)=>ease((f-a)/(b-a));
  function envelope(f,keys) {
    for(let i=1;i<keys.length;i++) {
      if(f<=keys[i][0])return mix(keys[i-1][1],keys[i][1],ramp(f,keys[i-1][0],keys[i][0]));
    }
    return keys.at(-1)[1];
  }
  function pulse(f,hits,decay) {
    let e=0;
    for(const h of hits)if(f>=h)e=Math.max(e,Math.exp((h-f)/decay));
    return e;
  }
  function point(cam,uv,flight) {
    const [dx,dy,tilt]=flight, a=tilt*rad, b=cam.angle*rad;
    const u=uv[0]*1600-826,v=uv[1]*1600-916;
    const x=(826+dx+u*Math.cos(a)-v*Math.sin(a)-800)*cam.size/1600;
    const y=(916+dy+u*Math.sin(a)+v*Math.cos(a)-800)*cam.size/1600;
    return {x:cam.x+x*Math.cos(b)-y*Math.sin(b),y:cam.y+x*Math.sin(b)+y*Math.cos(b)};
  }
  function actor(c,img,cam,ox=0,oy=0) {
    c.save();c.translate(cam.x+ox,cam.y+oy);c.rotate(cam.angle*rad);
    const width=img.naturalWidth||img.videoWidth||img.width;
    const side=width===1728?cam.size*1.08:cam.size;
    c.drawImage(img,-side/2,-side/2,side,side);c.restore();
  }
  function line(c,points,color,w=1) {
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function field(c,id,f,cam,style,rows,grain,cardFrame) {
    c.imageSmoothingEnabled=false;
    c.drawImage(rows,Math.floor(f/2),0,1,852,0,0,480,852);
    c.globalAlpha=.21;c.drawImage(grain,0,0,480,852);c.globalAlpha=1;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
    if(f>=style.card){cardBackdrop(c,cardFrame);return}
    const t=f/60,light="#ffffff",violet="#7446b2";
    c.save();c.globalAlpha=.86*(1-ramp(f,style.card-26,style.card));
    if(id==="v02"){
      if(f<88){
        c.translate(39,702-72*ramp(f,0,88));c.rotate(-Math.PI/2);
        font(c,"RHEA",0,0,576,148,violet);
      }else{
        font(c,"VIRTUAL",-50+32*Math.sin(t),151,565,158,light);
        font(c,"CIRCLE",49-20*Math.sin(t),311,505,161,light);
      }
    }else if(id==="v03"){
      c.translate(240,412);c.rotate(-.107);c.transform(1,0,-.13,1,0,0);
      const x=46*Math.sin(t*1.4);
      font(c,"VIRTUAL",-311+x,-217,604,174,light);
      font(c,"CIRCLE",-233-x,-39,565,180,light);
      line(c,[[-320,148],[308,148]],"#e7c8f2",4);
    }else if(id==="v04"){
      const flip=f>=138&&f<298;
      font(c,flip?"CIRCLE":"VIRTUAL",-59,86+24*Math.cos(t*1.7),588,210,light);
      c.save();c.translate(480,0);c.scale(-1,1);c.globalAlpha*=.32;
      font(c,flip?"VIRTUAL":"CIRCLE",-34,514,562,161,violet);c.restore();
    }else if(id==="v05"){
      font(c,"VIRTUAL",-47,129,570,180,light);
      font(c,"CIRCLE",28,313,528,178,light);
      c.beginPath();c.moveTo(0,295);c.lineTo(365,122);c.lineTo(79,442);c.lineTo(0,488);c.closePath();c.clip();
      font(c,"VIRTUAL",-56,134,570,180,"#f0d4fa");
      font(c,"CIRCLE",20,317,528,178,"#c7b8ed");
    }else{
      c.save();c.translate(405,21+22*Math.sin(t));c.rotate(Math.PI/2);
      font(c,"VIRTUAL CIRCLE",0,0,834,113,light);c.restore();
      font(c,"RHEA",-44,343-28*t,405,269,"rgba(255,255,255,.69)");
      for(let n=0;n<62;n++){const y=n*15+((f*.38)%15);
        line(c,[[11,y],[n%5===0?27:17,y]],"rgba(97,64,139,.35)",n%5===0?1.25:.65)}
    }c.restore();
  }
  const resetDialRadius={v02:1.17,v03:1.14,v04:1.16,v05:1.20,v06:1.12};
  // Source 30 fps. Pairs are [source frame, visible width in pixels] of the late
  // lower quote strip and the upper name plate. The latter holds its right edge.
  const cardEdges={
    v02:{lower:[[186,0],[187,83],[189,111],[191,126],[194,135],[197,140],[203,143]],
      upper:[[200,0],[201,21],[203,50],[206,79],[210,101],[215,116],[222,126],[228,129],[240,132]]},
    v03:{lower:[[188,0],[189,58],[190,92],[192,124],[195,145],[199,156],[205,163],[209,166]],
      upper:[[202,0],[203,39],[205,96],[208,155],[212,202],[217,232],[223,250],[231,260],[242,264]]},
    v04:{lower:[[184,0],[185,41],[186,80],[187,104],[189,124],[191,132],[193,136]],
      upper:[[202,0],[203,34],[205,84],[208,135],[211,168],[216,198],[222,216],[229,225],[239,229]]},
    v05:{lower:[[190,0],[191,55],[192,81],[193,93],[194,101],[196,109],[198,113]],
      upper:[[207,0],[208,78],[209,95],[211,111],[215,125],[219,132],[225,139],[232,141],[242,144]]},
    v06:{lower:[[198,0],[199,51],[200,77],[201,85],[204,97],[207,109],[210,114],[215,118]],
      upper:[[214,0],[215,148],[216,179],[218,212],[220,230],[224,250],[229,264],[235,273],[247,281]]}
  };
  function plateResponse(keys,f,tau){
    if(f<=keys[0][0])return 0;
    if(f>=keys.at(-1)[0]+10*tau)return 1;
    // Exact critically damped response to a polygonal target. Unlike restarting
    // an ease at every measurement this preserves velocity and acceleration at the knots.
    let position=0,previousSlope=0;
    for(let k=0;k<keys.length;k++){
      const [start,value]=keys[k],age=f-start;
      if(age<=0)break;
      const next=keys[k+1],slope=next?(next[1]-value)/(next[0]-start):0;
      position+=(slope-previousSlope)*(age-2*tau+(age+2*tau)*Math.exp(-age/tau));
      previousSlope=slope;
    }
    return limit(position/keys.at(-1)[1]);
  }
  let ornamentPlate;
  function drawCurveDial(c,id,t,stage,inner){
    if(inner>.998){window.drawEditionDial(c,id,t,stage);return}
    ornamentPlate??=document.createElement("canvas");
    const canvas=c.canvas;
    if(ornamentPlate.width!==canvas.width||ornamentPlate.height!==canvas.height){
      ornamentPlate.width=canvas.width;ornamentPlate.height=canvas.height;
    }
    const cc=ornamentPlate.getContext("2d");
    cc.resetTransform();cc.clearRect(0,0,canvas.width,canvas.height);cc.save();cc.setTransform(c.getTransform());
    window.drawEditionDial(cc,id,t,stage);
    // One metalwork drawing keeps gear contacts, including the fractional speed on the escapement.
    // The feather follows the engraving, uncovering the inner mechanics on the second arrival.
    const light=cc.createRadialGradient(stage.x,stage.y,0,stage.x,stage.y,stage.r);
    const core=.14+.86*inner;
    light.addColorStop(0,"rgba(0,0,0,"+core+")");light.addColorStop(.47,"rgba(0,0,0,"+core+")");
    light.addColorStop(.82,"#000");light.addColorStop(1,"#000");
    cc.globalCompositeOperation="destination-in";cc.fillStyle=light;cc.fillRect(0,0,480,852);cc.restore();
    c.drawImage(ornamentPlate,0,0,480,852);
  }
  let cardTimes;
  function curveCard(c,base,f,edges,lower,upper){
    if(!cardTimes){
      const final=motion.frames[250].ui,quoteWidth=81;
      const width=final.namePlateRect[2]-final.namePlateRect[0];
      cardTimes={lower:[],upper:[],width,right:final.namePlateRect[2]};
      for(let k=181;k<=245;k++){
        const ui=motion.frames[k].ui||{},header=ui.namePlateRect;
        const progress={lower:typeof ui.quote2PlateX==="number"?(ui.quote2PlateX+quoteWidth)/(final.quote2PlateX+quoteWidth):0,
          upper:header?(header[2]-header[0])/width:0};
        for(const key of ["lower","upper"]){
          const keys=cardTimes[key];
          if(!keys.length||progress[key]>keys.at(-1)[0]+.00001)keys.push([progress[key],k]);
        }
      }
    }
    function referenceTime(keys,progress,first,lead){
      const delta=f-first;
      if(progress<.00001)return Math.max(181,keys[1][1]-1+Math.min(0,delta)*lead);
      for(let k=1;k<keys.length;k++){
        if(progress<=keys[k][0]){
          const [a,u]=keys[k-1],[b,v]=keys[k];
          if(k===1&&keys===cardTimes.upper)return v;
          return mix(u,v,(progress-a)/(b-a));
        }
      }
      return Math.max(keys.at(-1)[1],base);
    }
    const lo=referenceTime(cardTimes.lower,lower,edges.lower[0][0],1);
    const hi=referenceTime(cardTimes.upper,upper,edges.upper[0][0],1);
    c.save();c.beginPath();c.rect(0,180,480,672);c.clip();card(c,lo);c.restore();
    if(f>=edges.upper[0][0]-5){
      c.save();c.beginPath();
      const x=upper>.998?0:cardTimes.right-upper*cardTimes.width-5;
      c.rect(x,0,480-x,180);c.clip();card(c,hi);c.restore();
    }
  }
  function dialPlacement(id,f,cam,open,hit) {
    if(window.editionCameraRevision==="reference-reset"||window.editionCameraRevision==="reference-curves"){
      // The card ornament is pinned to the page while the camera releases the actor.
      return {x:231,y:450,r:196*resetDialRadius[id],open,energy:.47+.48*hit,beat:hit,
        depth:{v02:.39,v03:.46,v04:-.46,v05:.56,v06:.36}[id]};
    }
    const slide=ramp(f,cam.revealFrame-75,cam.revealFrame+16), t=f/60;
    let x,y,r,depth;
    if(id==="v02"){
      x=151+42*Math.sin(t*.53);y=375+51*Math.cos(t*.67);r=292;depth=.39;
    }else if(id==="v03"){
      x=253+131*Math.cos(t*1.02);y=474+144*Math.sin(t*1.1);r=258;depth=.72*Math.sin(t*1.2);
    }else if(id==="v04"){
      x=224+54*Math.sin(t*1.1);y=400-74*Math.sin(t*.95);r=cam.clear?207:270;depth=-.46;
    }else if(id==="v05"){
      x=281+40*Math.sin(t*1.3);y=299+38*Math.cos(t*.83);r=244;depth=.56;
    }else{
      x=225+13*Math.sin(t*.59);y=273+125*ramp(f,0,328);r=315-57*ramp(f,0,340);depth=.36;
    }
    return {x:mix(x,231,slide),y:mix(y,450,slide),r:mix(r,196,slide)*(1+.014*hit),
      open,energy:.47+.48*hit,beat:hit,depth};
  }
  function slipstream(c,f,alpha) {
    const t=f/60;
    c.save();c.globalAlpha=alpha;
    for(let i=0;i<5;i++) {
      const drift=(t*62+i*29)%182;
      const y=546+i*45-drift;
      c.beginPath();c.moveTo(504,y-37);c.bezierCurveTo(411,y-16,335,y+109,228,y+136+i*6);
      c.bezierCurveTo(354,y+106,432,y-21,504,y-47-i*.7);c.closePath();
      c.fillStyle=i%2?"#fffafc":"#b5ddf2";c.fill();
    }c.restore();
  }
  function glass(c,f,hit) {
    const t=f/60;
    c.save();c.lineWidth=.9;
    for(let i=0;i<5;i++){
      const x=i%2===0?-33+i*4:512-i*6,y=(i*151+t*(i%2?13:-17)+940)%895;
      const w=(i%2?-1:1)*(43+10*i+25*hit);
      c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y-40);c.lineTo(x+w*.62,y+28);c.closePath();
      c.fillStyle=i%2?"rgba(229,213,253,.45)":"rgba(187,230,244,.44)";c.fill();
      c.strokeStyle="rgba(255,255,255,.91)";c.stroke();
    }c.restore();
  }
  function accents(c,id,f,cam,p,style,hit) {
    if(id==="v03")slipstream(c,f,(.14+.55*hit)*(1-.65*ramp(f,375,440)));
    if(id==="v05")glass(c,f,hit);
    if(id==="v06"){
      const bell=pulse(f,[88,168,328,408,518],16);
      if(bell>.07){
        c.save();c.globalAlpha=bell*.74;
        for(const d of [0,8]){c.beginPath();c.ellipse(231,425,169+(1-bell)*95+d,181+(1-bell)*120+d,0,3.37,5.66);
          c.strokeStyle=d?"#fff5da":"#a776a9";c.lineWidth=d?.9:1.8;c.stroke()}c.restore();
      }
    }
    const glint=pulse(f,style.hits,id==="v05"?9:6);
    if(glint>.055 && p.x>-26 && p.x<506 && p.y>-28 && p.y<880){
      const radius=(id==="v05"?22:14)*glint;
      spark(c,p.x,p.y,radius,-.25+glint*.16,"#fff9e5");
      if(id==="v02"||id==="v05")spark(c,p.x+radius*.87,p.y-radius*.73,radius*.35,.22,"#bcf3fc");
    }
  }
  const snapshot=document.createElement("canvas");
  snapshot.width=480;snapshot.height=852;
  const sc=snapshot.getContext("2d",{willReadFrequently:true});
  const strip=document.createElement("canvas");
  strip.width=480;strip.height=48;
  const stripCtx=strip.getContext("2d");
  // Local-file previews can draw media but Chrome restricts reading their pixel buffers.
  function localSplit(c,y,h,dx) {
    const delta=Math.round(Math.abs(dx)*.64);
    c.save();c.drawImage(snapshot,0,y,480,h,dx,y,480,h);
    for(const [offset,channel] of [[0,"#00ff00"],[delta,"#ff0000"],[-delta,"#0000ff"]]){
      stripCtx.globalCompositeOperation="source-over";stripCtx.drawImage(snapshot,0,y,480,h,0,0,480,h);
      stripCtx.globalCompositeOperation="multiply";stripCtx.fillStyle=channel;stripCtx.fillRect(0,0,480,h);
      c.globalCompositeOperation=offset===0?"source-over":"lighter";
      c.drawImage(strip,0,0,480,h,dx+offset,y,480,h);
    }stripCtx.globalCompositeOperation="source-over";c.restore();
  }
  function interference(c,id,f,keys){
    const key=keys.findLast(k=>k<=f);
    if(key===undefined)return;
    const age=f-key,tail=key>=548,strength=tail?1.18:id==="v04"?1:.78;
    if(age>(tail?5:id==="v04"?4:2))return;
    sc.drawImage(c.canvas,0,0,480,852);
    for(let i=0;i<(tail?7:4);i++){
      const y=(key*17+i*177+age*41)%825;
      const h=i===1?18:i%2?6:3, dx=(i%2?1:-1)*(5+i*3+age*2)*strength;
      if(i===1&&location.protocol==="file:")localSplit(c,y,h,dx);
      else if(i===1){
        const a=sc.getImageData(0,y,480,h),src=new Uint8ClampedArray(a.data),delta=Math.round(Math.abs(dx)*.64);
        for(let row=0;row<h;row++)for(let x=0;x<480;x++){
          const n=(row*480+x)*4;
          a.data[n]=src[(row*480+Math.max(0,x-delta))*4];
          a.data[n+2]=src[(row*480+Math.min(479,x+delta))*4+2];
        }
        stripCtx.putImageData(a,0,0);c.drawImage(strip,0,0,480,h,dx,y,480,h);
      }else c.drawImage(snapshot,0,y,480,h,dx,y,480,h);
      if(i===2){
        c.fillStyle=id==="v03"?"#b8f4fb":"#e897e8";c.fillRect((key*19)%389,y,61,1.3);
      }
    }
    if(tail){c.fillStyle="rgba(11,9,36,"+(.055*age)+")";c.fillRect(0,0,480,852)}
  }
  function resetVertical(c,id,f){
    if(f<1.5||f>=28)return;
    const right=id==="v05"||id==="v06"?469:231;
    const ink=f>=4.5&&f<8?"#94a9e8":"#650158";
    const start=[0,.7,1.8,3.3],settled=[33,237,422,621];
    const exit=95*ramp(f,24,27.5);
    for(let n=0;n<4;n++){
      const u=Math.max(0,f-start[n]);
      const y=settled[n]+830*Math.exp(-u*.70)-exit;
      c.save();c.translate(right,y);c.rotate(Math.PI/2);
      font(c,"RHEA"[n],0,0,177,202,ink);c.restore();
    }
  }
  function resetExposure(c,img,cam){
    if(window.editionCameraRevision==="reference-curves"){window.drawCurveSingle(c,img,cam,actor);return}
    const blur=Math.max(0,Math.min(12,cam.blur||0));
    if(blur<.65){actor(c,img,cam);return}
    const a=cam.blurAngle||0,dx=Math.cos(a)*blur,dy=Math.sin(a)*blur;
    c.save();
    const sharpness=c.globalAlpha;
    for(const [offset,opacity] of [[-1,.22],[1,.30],[-.42,.42],[.42,.57],[0,.72]]){
      c.globalAlpha=sharpness*opacity;actor(c,img,cam,offset*dx,offset*dy);
    }
    c.restore();
  }
  const introPlate=document.createElement("canvas");
  introPlate.width=960;introPlate.height=1704;
  const introCtx=introPlate.getContext("2d");
  function resetIntroActor(c,img,cam,f){
    const blue=(f>=4.5&&f<8)||(f>=14.5&&f<17.5), pink=f>=17.5&&f<19.5;
    const levels=cam.introBands;
    if(!blue&&!pink&&f>=24&&!levels){resetExposure(c,img,cam);return}
    const cc=introCtx;
    cc.setTransform(2,0,0,2,0,0);cc.clearRect(0,0,480,852);
    cc.save();
    if(blue||pink)cc.filter="grayscale(.86) contrast(1.15) brightness(1.13)";
    resetExposure(cc,img,cam);cc.restore();
    if(blue||pink){
      cc.save();cc.globalCompositeOperation="source-atop";
      cc.globalAlpha=blue?.64:.61;cc.fillStyle=blue?"#53b6ee":"#ed56c8";cc.fillRect(0,0,480,852);
      cc.globalAlpha=.45;cc.globalCompositeOperation="screen";
      cc.fillStyle=blue?"#9cd9f3":"#f5b0df";cc.fillRect(0,0,480,852);
      cc.globalCompositeOperation="destination-in";cc.globalAlpha=1;cc.filter="none";actor(cc,img,cam);
      cc.restore();
    }
    c.save();
    const offset=(blue||pink)?7:(f>=19.5&&f<23?2.2:0);
    // Use the measured first reveal as a travelling matte; each band keeps its own exposure.
    for(let n=0;n<12;n++){
      const alpha=levels?.[n]??1;
      if(alpha<=.005)continue;
      c.globalAlpha=limit(alpha);
      const y=n*71,slip=offset*Math.sin(Math.floor(f*1.5)*2.4+n*5.1);
      c.drawImage(introPlate,0,y*2,960,142,slip,y,480,71);
      if((blue||pink)&&n%3===1){
        c.globalAlpha*=.45;c.drawImage(introPlate,0,y*2+32,960,5,-slip*2,y+16,480,2.5);
      }
    }
    c.restore();
  }
  let resetStaffPlate;
  function isolatedStaff(){
    if(resetStaffPlate)return resetStaffPlate;
    // Register the clean weapon crop to its position in the full 800-unit illustration.
    // Complete the straight section hidden by the hands using its own sampled cross-section.
    const plate=document.createElement("canvas");plate.width=plate.height=1600;
    const cc=plate.getContext("2d");cc.scale(2,2);
    const headX=800*2/430,headY=800*151/430,headSize=800*114/430;
    const angle=Math.atan2(110,481);
    const source=document.createElement("canvas");source.width=source.height=64;
    const sample=source.getContext("2d");
    sample.translate(32,32);sample.scale(2,2);sample.rotate(-angle);sample.translate(-204,-414.8);
    sample.drawImage(staffDetail,headX,headY,headSize,headSize);
    cc.save();cc.translate(204,414.8);cc.rotate(angle);
    cc.drawImage(source,30,8,4,48,-2,-12,501,24);cc.restore();
    // The finial is already unobstructed in the approved illustration.
    cc.save();cc.beginPath();
    const tail=[[671,518],[682,514],[688,509],[702,510],[716,514],[744,522],[787,540],
      [787,560],[733,554],[710,549],[684,541],[675,538],[667,529]];
    tail.forEach(([x,y],i)=>i?cc.lineTo(x,y):cc.moveTo(x,y));cc.closePath();cc.clip();
    cc.drawImage(poster,0,0,800,800);cc.restore();
    cc.drawImage(staffDetail,headX,headY,headSize,headSize);
    resetStaffPlate=plate;return plate;
  }
  function resetFog(c){
    const w=c.createLinearGradient(0,704,0,852);
    w.addColorStop(0,"rgba(255,253,255,0)");w.addColorStop(.55,"rgba(255,253,255,.14)");
    w.addColorStop(1,"rgba(255,253,255,.87)");c.fillStyle=w;c.fillRect(0,704,480,148);
  }
  let exitPlate;
  function resetExit(c,bands){
    if(!bands?.some(([opacity,dx])=>opacity>.002||Math.abs(dx)>.05))return;
    if(!exitPlate)exitPlate=document.createElement("canvas");
    const width=c.canvas.width,height=c.canvas.height;
    if(exitPlate.width!==width||exitPlate.height!==height){
      exitPlate.width=width;exitPlate.height=height;
    }
    exitPlate.getContext("2d").drawImage(c.canvas,0,0);
    c.save();c.setTransform(1,0,0,1,0,0);
    for(const [n,[opacity,dx]] of bands.entries()){
      const y=Math.round(n*height/bands.length),bottom=Math.round((n+1)*height/bands.length);
      if(Math.abs(dx)>.05)c.drawImage(exitPlate,0,y,width,bottom-y,Math.round(dx*width/480),y,width,bottom-y);
      if(opacity>.002){c.fillStyle="rgba(0,0,0,"+limit(opacity)+")";c.fillRect(0,y,width,bottom-y);}
    }
    c.restore();
  }
  function drawResetEdition(c,id,f,t,img,cam,rows,grain,style){
    const phase=cam.phase,ref=cam.sourceFrame??f/2;
    const lulu=Boolean(window.luluSeal);
    if(lulu&&phase!=="intro"&&phase!=="insert"){
      const artwork=img;
      img=window.drawLuluBody(img,ref,f);
      img=window.luluSwing?window.drawLuluLayers(img,ref,f,artwork):window.drawLuluFace(img,ref,f);
      img=window.drawLuluStaff(img,ref,f);
    }
    if(lulu&&window.luluMaskPass){
      const mask=window.luluMaskContext;
      mask.save();mask.setTransform(320/480,0,0,568/852,0,0);mask.clearRect(0,0,480,852);
      if(phase==="negative")resetIntroActor(mask,img,cam,ref);
      if(phase==="detail")window.drawCurveExposure(mask,img,cam,actor,isolatedStaff);
      if(phase==="insert")resetExposure(mask,window.drawLuluStaffInsert(isolatedStaff(),ref,f),cam);
      if(phase==="reveal")resetExposure(mask,img,cam);
      mask.restore();return;
    }
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(rows,Math.min(rows.width-1,Math.max(0,Math.floor(ref))),0,1,852,0,0,480,852);
    c.globalAlpha=.30;c.drawImage(grain,0,0,480,852);c.globalAlpha=1;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
    if(phase==="intro"||phase==="negative"){
      resetVertical(c,id,ref);
      if(lulu)window.drawLuluTrail(c,f);
      if(phase==="negative")resetIntroActor(c,img,cam,ref);
    }else if(phase==="detail"){
      if(window.editionCameraRevision!=="reference-curves"||ref<58||ref>=65){
        c.save();
        if(window.editionCameraRevision==="reference-curves"&&id==="v06"&&ref>98&&ref<118)
          c.globalAlpha*=1-ramp(ref,98,104)+ramp(ref,111,118);
        wordfield(c,Math.max(28,Math.min(150,ref)));
        c.restore();
      }
      if(lulu)window.drawLuluTrail(c,f);
      if(window.editionCameraRevision==="reference-curves")window.drawCurveExposure(c,img,cam,actor,isolatedStaff);
      else resetExposure(c,img,cam);
      resetFog(c);
    }else if(phase==="insert"){
      const staff=isolatedStaff();
      if(lulu)window.drawLuluTrail(c,f);
      resetExposure(c,lulu?window.drawLuluStaffInsert(staff,ref,f):staff,cam);
    }else if(phase==="reveal"){
      const cf=cam.cardFrame??181,hit=pulse(f,style.hits,9);
      const edges=window.editionCameraRevision==="reference-curves"?cardEdges[id]:null;
      const lower=edges?plateResponse(edges.lower,ref,.70):0,upper=edges?plateResponse(edges.upper,ref,.68):0;
      cardBackdrop(c,cf);
      const open=edges?plateResponse(edges.lower,ref,1.25):ramp(cf,181,202);
      if(lulu){
        window.drawLuluBloom(c,ref);
      }else if(open>0){
        const placement=dialPlacement(id,f,cam,open,hit);
        if(edges)drawCurveDial(c,id,t,placement,plateResponse(edges.upper,ref,1.55));
        else window.drawEditionDial(c,id,t,placement);
      }
      if(lulu)window.drawLuluTrail(c,f);
      resetExposure(c,img,cam);
      const glint=pulse(f,style.hits,5),uv=window.editionCameraData.landmarks.gem;
      const flight=window.editionFlight[Math.round(f)];
      if(glint>.1&&flight&&uv){
        const p=point(cam,uv,flight);
        if(p.x>-10&&p.x<490&&p.y>-10&&p.y<862)spark(c,p.x,p.y,9*glint,-.12,"#fff9e7");
      }
      resetFog(c);
      if(edges)curveCard(c,cf,ref,edges,lower,upper);else card(c,cf);
    }
    if(cam.whiteout>.002){
      c.globalAlpha=limit(cam.whiteout);c.fillStyle="#fff";c.fillRect(0,0,480,852);
    }
    c.globalAlpha=1;resetExit(c,cam.exitBands);c.restore();
  }
  window.drawCharacterEdition=(c,{frame:f,t,img,rows,grain})=>{
    const id=window.editionId,style=window.editionStyles[id],cam=window.editionCamera(id,t);
    if(window.editionCameraRevision==="reference-reset"||window.editionCameraRevision==="reference-curves"){
      drawResetEdition(c,id,f,t,img,cam,rows,grain,style);return;
    }
    const flight=window.editionFlight[Math.round(f)];
    const gem=point(cam,window.editionCameraData.landmarks.gem,flight);
    const hit=pulse(f,style.hits,9), cardFrame=181+Math.min(88,Math.max(0,f-style.card)*.82);
    c.save();field(c,id,f,cam,style,rows,grain,cardFrame);
    const stage=dialPlacement(id,f,cam,envelope(f,style.open),hit);
    window.drawEditionDial(c,id,t,stage);
    if(id==="v04"){
      const rewind=pulse(f,[88,218,298,358,438],6);
      if(rewind>.10){
        c.save();c.globalAlpha=.21*rewind;actor(c,img,cam,29*rewind,-9*rewind);c.restore();
      }
    }
    actor(c,img,cam);
    accents(c,id,f,cam,gem,style,hit);
    if(f>=style.card)card(c,cardFrame);
    interference(c,id,Math.round(f),style.glitches);
    c.restore();
  };
})();

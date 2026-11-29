// Two linked joints per leg. Angles are measured in the seated illustration's coordinates.
(() => {
  const pending=[];
  function image(file) {
    const item=new Image();item.src="assets/"+file+".png";
    const promise=item.decode();pending.push(promise);(window.luluReady??=[]).push(promise);
    return item;
  }
  const material=image("lulu-swing-body-materials"), upperBase=image("lulu-interlock-leg-base");
  const near={hip:[710,811],knee:[838,979],ankle:[665,1351],cap:[590,925],
    kneeAtlas:image("lulu-swing-body-knee-near"),thigh:image("lulu-interlock-thigh-near"),
    source:[0,698,346,447],left:552};
  const far={hip:[821,831],knee:[925,1006],ankle:[709,1407],cap:[680,925],
    kneeAtlas:image("lulu-swing-body-knee-far"),thigh:image("lulu-interlock-thigh-far"),
    source:[352,698,370,478],left:618};
  window.luluBodyReady=Promise.all(pending);
  const radians=Math.PI/180;
  const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
  const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
  const level=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
  const arc=p=>(Math.cos(p)-.055*Math.cos(3*p))/.945;
  function angles(sourceFrame,outputFrame) {
    if(window.luluDampedLegAngles)return window.luluDampedLegAngles(sourceFrame,outputFrame);
    const amp=9+21*level(sourceFrame,39,53,88,108)+12*level(sourceFrame,177,198,254,285);
    const phase=(sourceFrame-65.7)*2*Math.PI/42;
    // The lightly driven thigh leads its shin by .15 rad; the two chains share the
    // exact same oscillator, with opposite signed displacements on every exposure.
    return [amp*arc(phase),.24*amp*arc(phase+.15)];
  }
  function standingRadius(angle) {
    return 1-(angle<0?.09:.035)*Math.sin(Math.abs(angle)*3*radians)**2;
  }
  function rotate(point,pivot,angle,scale=1){
    const a=angle*radians,c=Math.cos(a)*scale,s=Math.sin(a)*scale;
    const x=point[0]-pivot[0],y=point[1]-pivot[1];
    return [pivot[0]+c*x-s*y,pivot[1]+s*x+c*y];
  }
  function pose(leg,shin,thigh) {
    const knee=rotate(leg.knee,leg.hip,thigh);
    const local=shin-thigh;
    const relative=rotate(leg.ankle,leg.knee,local,standingRadius(local));
    return {hip:leg.hip,knee,ankle:rotate(relative,leg.hip,thigh),shin,thigh,local};
  }
  window.luluInterlockLegState=(sf,f)=>{
    const [shin,thigh]=angles(sf,f);
    return {near:pose(near,shin,thigh),far:pose(far,-shin,-thigh)};
  };
  function canvas(w,h){
    const el=document.createElement("canvas");el.width=w;el.height=h;return el.getContext("2d");
  }
  const out=canvas(1,1),clearSkirt=canvas(624,690),bend=canvas(420,300),upper=canvas(390,260);
  let ready=false;
  window.luluBodyReady.then(()=>{
    clearSkirt.drawImage(material,0,0,624,690,0,0,624,690);
    clearSkirt.globalCompositeOperation="destination-in";
    clearSkirt.drawImage(material,626,0,624,690,0,0,624,690);
    ready=true;
  });
  function sampledTile(ctx,atlas,index,columns,maximum) {
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const position=clamp(index,0,maximum),lo=Math.floor(position),part=position-lo;
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation="source-over";
    ctx.globalAlpha=1-part;ctx.drawImage(atlas,(lo%columns)*w,Math.floor(lo/columns)*h,w,h,0,0,w,h);
    if(part>0){
      const high=Math.min(lo+1,maximum);
      ctx.globalCompositeOperation="lighter";ctx.globalAlpha=part;
      ctx.drawImage(atlas,(high%columns)*w,Math.floor(high/columns)*h,w,h,0,0,w,h);
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    return ctx.canvas;
  }
  function drawLeg(c,leg,shin,thigh) {
    const local=shin-thigh;
    c.save();c.translate(...leg.hip);c.rotate(thigh*radians);c.translate(-leg.hip[0],-leg.hip[1]);
    c.save();c.translate(...leg.knee);c.rotate(local*radians);
    const shorten=standingRadius(local);c.scale(shorten,shorten);
    c.translate(-leg.knee[0],-leg.knee[1]);
    c.drawImage(material,...leg.source,leg.left,1114,leg.source[2],leg.source[3]);c.restore();
    c.drawImage(sampledTile(bend,leg.kneeAtlas,local+31,8,62),...leg.cap);c.restore();
    c.drawImage(sampledTile(upper,leg.thigh,thigh+8,5,16),630,813);
  }
  function register(c,size,f){
    const padded=size===1728,scale=padded?1:size/1600,pad=padded?64:0;
    const [dx,dy,roll]=(padded&&window.editionFlight?.[f])||[0,0,0];
    c.scale(scale,scale);c.translate(826+dx+pad,916+dy+pad);c.rotate(roll*radians);c.translate(-826,-916);
  }
  function legs(c,sf,f){
    const [shin,thigh]=angles(sf,f);
    drawLeg(c,far,-shin,-thigh);drawLeg(c,near,shin,thigh);
  }
  window.drawLuluSwingLegs=(c,sf,f,size=1728)=>{
    if(!ready)return;
    c.save();register(c,size,clamp(Math.round(f),0,553));legs(c,sf,f);c.restore();
  };
  let prevImg,prevSource,prevFrame;
  window.drawLuluBody=(img,sf,outputFrame)=>{
    if(!img||!ready)return img;
    if(img===prevImg&&sf===prevSource&&outputFrame===prevFrame)return out.canvas;
    const size=img.naturalWidth||img.videoWidth||img.width;if(!size)return img;
    if(out.canvas.width!==size){out.canvas.width=size;out.canvas.height=size;}
    out.globalCompositeOperation="copy";out.drawImage(img,0,0);out.globalCompositeOperation="source-over";
    out.save();register(out,size,clamp(Math.round(outputFrame),0,553));
    out.globalCompositeOperation="destination-out";out.drawImage(material,626,0,624,690,453,967,624,690);
    out.globalCompositeOperation="lighter";out.drawImage(clearSkirt.canvas,453,967);
    out.globalCompositeOperation="destination-out";out.drawImage(upperBase,390,0,390,260,630,813,390,260);
    out.globalCompositeOperation="lighter";out.drawImage(upperBase,0,0,390,260,630,813,390,260);
    out.globalCompositeOperation="source-over";legs(out,sf,outputFrame);out.restore();
    window.drawLuluInterlockTorso?.(out,img,sf,outputFrame);
    prevImg=img;prevSource=sf;prevFrame=outputFrame;
    return out.canvas;
  };
})();

// V07 camera reconstruction: smooth 30 fps samples evaluated at each 60 fps exposure.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
export const ease=x=>{const t=clamp(x);return t*t*(3-2*t)};
const fromTo=(f,a,b)=>ease((f-a)/(b-a));

export function evaluate(rows,at,n) {
  at=clamp(at,0,rows.length-1);
  const i=Math.floor(at),t=at-i,t2=t*t,t3=t2*t;
  const a=rows[i],b=rows[Math.min(i+1,rows.length-1)];
  return Array.from({length:n},(_,k)=>(2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*a[k+n]
    +(-2*t3+3*t2)*b[k]+(t3-t2)*b[k+n]);
}

export function makeCamera(board,atlas,track) {
  const [w,h]=atlas.size,W=480,H=480*board.height/board.width;
  const fit=Math.min(W*.90/w,H*.86/h);
  const shots=board.shots;
  function pose(index,f) {
    const s=shots[index];
    const u=clamp((f-s.from)/(s.to-s.from));
    const pull=s.name==="reveal"?1-Math.exp(-13*u):ease(u);
    const zoom=Math.exp(mix(Math.log(s.zoom[0]),Math.log(s.zoom[1]),pull));
    const source=Math.max(0,f/2+(track?.lead??-1.72));
    const drift=track?evaluate(track.path[index],source-track.starts[index],2):[0,0];
    const anchor=atlas.anchors[s.focus],k=zoom*fit;
    const breath=Math.sin((f/60)*Math.PI*.95);
    return {x:W*(s.place[0]+drift[0])-anchor[0]*w*k,
      y:H*(s.place[1]+drift[1])-anchor[1]*h*k+1.8*breath,k};
  }
  return f=>{
    let i=shots.findIndex(s=>f<s.to);
    if(i<0)i=shots.length-1;
    if(shots[i].graphic)return {shot:shots[i],group:i,x:0,y:0,k:1};
    let p=pose(i,f);
    for(let j=0;j<shots.length;j++){
      const cut=shots[j].sweep;
      if(!cut||f<cut[0]||f>=cut[2])continue;
      const [a,peak,b]=cut;
      let blend;
      if(track){
        const which=shots.slice(0,j).filter(s=>s.sweep).length,rows=track.sweeps[which];
        blend=clamp(evaluate(rows,(f-a)/(b-a)*(rows.length-1),1)[0]);
      }else{
        blend=f<peak?.5*((f-a)/(peak-a))**2:1-.5*((b-f)/(b-peak))**2;
      }
      const l=pose(j-1,f),r=pose(j,f);
      p={x:mix(l.x,r.x,blend),y:mix(l.y,r.y,blend),k:mix(l.k,r.k,blend)};
      break;
    }
    let group=i;
    while(group>0&&shots[group].sweep)group--;
    return {...p,shot:shots[i],group};
  };
}

// Finite-angle pendulum and RK4 step from the seated-leg rig. The pose and reach are data.
function pendulum(amplitude,period,count) {
  const dt=1/240, g=((2*Math.PI/period)*(1+amplitude**2/16+11*amplitude**4/3072))**2;
  let a=amplitude,v=0;
  const samples=[];
  const accel=x=>-g*Math.sin(x);
  for(let f=0;f<count;f++){
    samples.push(a);
    for(let j=0;j<4;j++){
      const k1=accel(a),v2=v+k1*dt/2,k2=accel(a+v*dt/2);
      const v3=v+k2*dt/2,k3=accel(a+v2*dt/2),v4=v+k3*dt,k4=accel(a+v3*dt);
      a+=dt*(v+2*v2+2*v3+v4)/6;v+=dt*(k1+2*k2+2*k3+k4)/6;
    }
  }
  return samples;
}

export function bindLayer(layer,atlas,board) {
  const m=layer.motion??{},[x,y,w,h]=layer.box;
  const px=layer.pivot[0]*atlas.size[0],py=layer.pivot[1]*atlas.size[1];
  const period=(m.beats??2)*60/board.beat.bpm;
  if(!(period>0))throw Error("Layer period must be positive: "+layer.id);
  const phase=m.phase??0,amp=(m.degrees??3)*Math.PI/180;
  const offset=Math.round((((phase/(2*Math.PI))%1)+1)%1*period*60);
  const kick=m.type==="pendulum"?pendulum(amp,period,board.frames+offset+2):null;
  function strength(frame){
    const keys=m.gain;
    if(!keys?.length)return 1;
    const i=keys.findIndex(key=>key[0]>=frame);
    if(i===0)return keys[0][1];
    if(i<0)return keys.at(-1)[1];
    const [a,lo]=keys[i-1],[b,hi]=keys[i];
    return mix(lo,hi,fromTo(frame,a,b));
  }
  function impulse(frame){
    return (m.events??[]).reduce((sum,start)=>{
      const t=(frame-start)/60;
      return t<0?sum:sum+Math.exp(-(m.damping??6)*t)*Math.sin(2*Math.PI*(m.hz??2.95)*t);
    },0);
  }
  const centres=(m.centres??[[.5,.5]]).map(([u,v])=>[u*w,v*h]);
  function drawSoft(c,image,frame,envelope){
    const response=impulse(frame)*envelope;
    if(Math.abs(response)<.003){c.drawImage(image,x,y);return;}
    const [rx,ry]=m.radius??[.27,.34];
    const shift=(m.displacement??.065)*h*response;
    // Each vertical strip shares a displacement at its cell boundaries. The
    // Gaussian falloff keeps the strongest deflection inside the material.
    function offset(u,v){
      let influence=0;
      for(const [cx,cy] of centres){
        influence=Math.max(influence,Math.exp(-.5*(((u-cx)/(rx*w))**2+((v-cy)/(ry*h))**2)));
      }
      return shift*influence;
    }
    const cols=Math.min(24,w),rows=Math.min(20,h);
    for(let i=0;i<cols;i++){
      const left=Math.round(i*w/cols),right=Math.round((i+1)*w/cols),mid=(left+right)/2;
      let old=offset(mid,0);
      for(let j=0;j<rows;j++){
        const top=Math.round(j*h/rows),bottom=Math.round((j+1)*h/rows),next=offset(mid,bottom);
        c.drawImage(image,left,top,right-left,bottom-top,x+left,y+top+old,right-left,bottom-top+next-old+.15);
        old=next;
      }
    }
  }
  function paint(ctx,image,f,transformOnly=false){
    const angle=2*Math.PI*(f/60-board.beat.originSeconds)/period+phase;
    const range=m.range??[0,board.frames], fade=Math.max(1,m.fadeFrames??6);
    const envelope=strength(f)*fromTo(f,range[0]-fade,range[0])* (1-fromTo(f,range[1],range[1]+fade));
    if(!transformOnly)ctx.save();
    if(m.type==="soft"){
      if(transformOnly)return;
      drawSoft(ctx,image,f,envelope);
    }else if(m.type==="wave"){
      if(transformOnly)return;
      // Adjacent strips share endpoints. Phase travels along the lock; the root stays pinned.
      const tipY=(m.tipY??(y+h)/atlas.size[1])*atlas.size[1];
      function bend(yy){
        const q=clamp((yy-py)/(tipY-py||1)),gain=q*q*(1.4-.4*q)*envelope;
        const wave=Math.sin(angle-(m.lag??1.4)*q);
        return [gain*wave*(m.dx??.012)*atlas.size[0],gain*wave*(m.dy??.006)*atlas.size[1]];
      }
      const strips=Math.min(h,24);
      for(let i=0;i<strips;i++){
        const top=Math.round(i*h/strips),bottom=Math.round((i+1)*h/strips),height=bottom-top;
        const a=bend(y+top),b=bend(y+bottom);
        ctx.save();ctx.translate(x+a[0],y+top+a[1]);
        ctx.transform(1,0,(b[0]-a[0])/height,1+(b[1]-a[1])/height,0,0);
        ctx.drawImage(image,0,top,w,height,0,0,w,height+.15);ctx.restore();
      }
    }else{
      ctx.translate(px,py);
      if(m.type==="spring"){
        ctx.rotate(envelope*amp*impulse(f));
      }else if(m.type==="blink"){
        const closure=Math.max(0,...(m.events??[]).map(start=>1-Math.abs(f-start)/(m.halfFrames??4)));
        ctx.scale(1,1-.96*ease(closure)*envelope);
      }else if(kick){
        ctx.rotate(envelope*kick[Math.floor(f)+offset]);
      }else if(m.type!=="fixed"){
        ctx.rotate(envelope*amp*Math.sin(angle+.12*Math.sin(angle)));
      }
      ctx.translate(-px,-py);
      if(!transformOnly)ctx.drawImage(image,x,y);
    }
    if(!transformOnly)ctx.restore();
  }
  return {paint,transform:(ctx,f)=>paint(ctx,null,f,true)};
}

// Finite-angle gravity pendulum. Existing freely authored pendulums also use this integrator.
export function pendulum(amplitude,period,count,sampleRate=60,substeps=4){
  const dt=1/(sampleRate*substeps);
  const gravity=((2*Math.PI/period)*(1+amplitude**2/16+11*amplitude**4/3072))**2;
  const acceleration=angle=>-gravity*Math.sin(angle);
  let angle=amplitude,velocity=0;
  const samples=new Float64Array(count);
  for(let i=0;i<count;i++){
    samples[i]=angle;
    for(let j=0;j<substeps;j++){
      const a1=acceleration(angle);
      const v2=velocity+a1*dt/2,a2=acceleration(angle+velocity*dt/2);
      const v3=velocity+a2*dt/2,a3=acceleration(angle+v2*dt/2);
      const v4=velocity+a3*dt,a4=acceleration(angle+v3*dt);
      angle+=dt*(velocity+2*v2+2*v3+v4)/6;
      velocity+=dt*(a1+2*a2+2*a3+a4)/6;
    }
  }
  return samples;
}

function smoother(frame,start,end){
  const t=Math.max(0,Math.min(1,(frame-start)/(end-start)));
  return t*t*t*(10+t*(-15+6*t));
}
const cache=new WeakMap();
export function seatedKick(board){
  if(cache.has(board))return cache.get(board);
  const fps=board.fps,rate=4*fps,dt=1/rate;
  const cut=board.shots.find(s=>s.name==="costume").from;
  const reveal=board.shots.find(s=>s.name==="reveal").from;
  const preRoll=Math.round(.35*rate),limit=board.frames*4;
  const wave=pendulum(20*Math.PI/180,1.4,limit+preRoll,rate,1);
  const shin=new Float64Array(board.frames),thigh=new Float64Array(board.frames);
  let upper=0,velocity=0,previous=0;
  for(let i=0;i<limit;i++){
    const f=i/4;
    const reach=smoother(f,cut-.30*fps,cut+.75*fps)-.5*smoother(f,reveal,reveal+104*fps/60);
    const lower=wave[i+preRoll]*reach;
    // A supported thigh follows the lower leg through its own damped attachment.
    const target=.165*(lower+previous)/2;
    const acceleration=(a,v)=>169*(target-a)-18.5*v;
    const a1=acceleration(upper,velocity);
    const v2=velocity+a1*dt/2,a2=acceleration(upper+velocity*dt/2,v2);
    const v3=velocity+a2*dt/2,a3=acceleration(upper+v2*dt/2,v3);
    const v4=velocity+a3*dt,a4=acceleration(upper+v3*dt,v4);
    upper+=dt*(velocity+2*v2+2*v3+v4)/6;
    velocity+=dt*(a1+2*a2+2*a3+a4)/6;
    if(i%4===0){shin[f]=lower;thigh[f]=upper;}
    previous=lower;
  }
  const tracks={shin,thigh};cache.set(board,tracks);return tracks;
}

export function kickAngle(layer,atlas,board,frame,gain){
  const motion=layer.motion,angles=seatedKick(board);
  const index=Math.min(board.frames-1,Math.max(0,Math.round(frame)));
  const proximal=angles.thigh[index];
  const parent=atlas.layers.find(l=>l.id===layer.parent);
  const nested=parent?.motion?.type==="seatedKick"&&parent.motion.joint==="thigh";
  const angle=motion.joint==="thigh"?proximal:angles.shin[index]-(nested?proximal:0);
  return (motion.side==="far"?-1:1)*angle*gain;
}

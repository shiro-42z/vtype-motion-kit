// One seated kick, sampled from a gravity pendulum and a separate upper-leg follower.
(() => {
  const fps=60, substeps=4, dt=1/(fps*substeps), degrees=180/Math.PI;
  const firstTurn=93, nextTurn=135;
  const fullReach=20/degrees, halfPeriod=(nextTurn-firstTurn)/fps;
  // Finite-angle period correction, accurate to better than 0.001% at this reach.
  const frequency=Math.PI/halfPeriod*(1+fullReach**2/16+11*fullReach**4/3072);
  const gravity=frequency*frequency;
  const samples=(554-1)*substeps+1;
  let lastFlight,lastMode,shin,thigh;

  function integrate(angle,velocity,acceleration){
    const a1=acceleration(angle,velocity);
    const v2=velocity+a1*dt/2, a2=acceleration(angle+velocity*dt/2,v2);
    const v3=velocity+a2*dt/2, a3=acceleration(angle+v2*dt/2,v3);
    const v4=velocity+a3*dt, a4=acceleration(angle+v3*dt,v4);
    return [angle+(velocity+2*v2+2*v3+v4)*dt/6,velocity+(a1+2*a2+2*a3+a4)*dt/6];
  }
  function smoothRange(frame,start,end){
    const u=Math.max(0,Math.min(1,(frame-start)/(end-start)));
    return u*u*u*(10+u*(-15+6*u));
  }
  function bakeShotKick(anticipate){
    // The shoe reaches both full extensions before the shot whips away at F159.
    // This is one uninterrupted pendulum. Only its reach changes with the shots.
    const warmupStart=-21*substeps;
    let angle=fullReach,velocity=0;
    for(let i=warmupStart;i<samples;i++){
      if(i>=0){
        const frame=i/substeps;
        // The follow edition starts from rest 0.30 s before the cut to the legs.
        // Changing just the reach preserves the phase and speed through both cuts.
        const reach=anticipate
          ?20*smoothRange(frame,42,105)-10*smoothRange(frame,376,480)
          :6+14*smoothRange(frame,60,105)-7.5*smoothRange(frame,376,480);
        shin[i]=angle*(reach/20);
      }
      [angle,velocity]=integrate(angle,velocity,a=>-gravity*Math.sin(a));
    }
  }
  function bakePreviousKick(flight,sustained){
    const release=firstTurn*substeps;
    shin[release]=-fullReach;
    // Before the first turning point muscular work builds the swing. Integrating
    // the dissipative approach in reverse gives a smooth wind-up into zero speed.
    let angle=-fullReach,velocity=0;
    for(let i=release-1;i>=0;i--){
      [angle,velocity]=integrate(angle,velocity,(a,v)=>-gravity*Math.sin(a)-1.75*v);
      shin[i]=angle;
    }
    angle=-fullReach;velocity=0;
    const seatY=(flight||[]).map(p=>p[1]);
    for(let i=release+1;i<samples;i++){
      const elapsed=(i-nextTurn*substeps)*dt;
      // At the second extreme the driving stroke ends. The damping rises gently;
      // later changes in vertical acceleration of the seat change effective gravity.
      // A continuously driven kick holds the energy of the first full swing.
      // Its shin keeps the same nonlinear pendulum arc through every turn.
      const blend=sustained?0:Math.max(0,Math.min(1,elapsed/.16));
      const free=blend*blend*(3-2*blend);
      const f=Math.round(i/substeps);
      const ay=f>0&&f<seatY.length-1?(seatY[f-1]-2*seatY[f]+seatY[f+1])*fps*fps:0;
      const restoring=gravity-free*ay/425;
      [angle,velocity]=integrate(angle,velocity,(a,v)=>-restoring*Math.sin(a)-free*.80*v);
      shin[i]=angle;
    }
  }
  function bake(flight,mode){
    lastFlight=flight;
    lastMode=mode;
    shin=new Float64Array(samples);thigh=new Float64Array(samples);
    if(mode==="shot"||mode==="follow")bakeShotKick(mode==="follow");
    else bakePreviousKick(flight,mode==="sustained");
    // A seated thigh has less travel. Its own damped attachment responds to
    // the transmitted load: the knee continues briefly as the foot turns.
    let upper=.165*shin[0],upperSpeed=0;
    thigh[0]=upper;
    for(let i=1;i<samples;i++){
      const target=.165*(shin[i-1]+shin[i])/2;
      [upper,upperSpeed]=integrate(upper,upperSpeed,(a,v)=>169*(target-a)-18.5*v);
      thigh[i]=upper;
    }
  }
  window.luluDampedLegAngles=(sourceFrame,outputFrame)=>{
    const mode=window.luluFollowKick?"follow":window.luluShotKick?"shot":window.luluSustainKick?"sustained":"damped";
    if(!shin||lastFlight!==window.editionFlight||lastMode!==mode){
      bake(window.editionFlight,mode);
    }
    const f=Number.isFinite(outputFrame)?outputFrame:(sourceFrame+1.72)*2;
    const index=Math.max(0,Math.min(samples-1,substeps*f));
    const i=Math.floor(index),j=Math.min(i+1,samples-1),mix=index-i;
    return [(shin[i]+(shin[j]-shin[i])*mix)*degrees,(thigh[i]+(thigh[j]-thigh[i])*mix)*degrees];
  };
})();

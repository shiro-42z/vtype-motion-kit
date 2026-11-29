// A travelling transverse wave on the approved painted locks. Distances along
// a returning curl come from the connected ink in its own sheet.
(() => {
  const data=window.luluRootwaveMaterials;
  const image=new Image();
  image.src=window.luluFollowLocks?'assets/lulu-follow-hair.png':'assets/rootwave-hair.png';
  (window.luluReady??=[]).push(image.decode());
  const material={slots:data.slots,image};
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{const u=clamp(x);return u*u*(3-2*u)};
  const beat=window.luluPulseBeat;
  // Seconds added to the travel time at an exposed end, all sampling the same wind.
  const lockDelay={
    'rear-ribbon':-.105,'rear-fan':-.055,'rear-shadow':.115,'rear-core':.045,'rear-low':.18,
    'cheek-wisp':.105,'fringe':-.07,'lock':.04
  };
  function field(encoded){
    const bytes=atob(encoded),values=new Uint16Array(bytes.length/2);
    for(let i=0;i<values.length;i++)values[i]=bytes.charCodeAt(i*2)+256*bytes.charCodeAt(i*2+1);
    const w=data.fieldWidth,h=values.length/w;
    return (x,y)=>{
      x=Math.max(0,Math.min(w-1,x/4));y=Math.max(0,Math.min(h-1,y/4));
      const i=Math.floor(x),j=Math.floor(y),r=Math.min(i+1,w-1),b=Math.min(j+1,h-1);
      const u=x-i,v=y-j;
      return ((1-v)*((1-u)*values[j*w+i]+u*values[j*w+r])+
        v*((1-u)*values[b*w+i]+u*values[b*w+r]))/16;
    };
  }
  const attachment=field(data.pin);
  // Each field measures the painted path away from this sheet's structural
  // junctions. A returning free end may pass in front of a second curl.
  function freeEnd(name){
    const {slots,stride,width:w,height:h}=window.luluFollowLockFreedom;
    const weights=Uint8Array.from(atob(slots[name]),c=>c.charCodeAt(0));
    return (x,y)=>{
      const u=Math.min(x/stride,w-1),v=Math.min(y/stride,h-1);
      const a=Math.floor(u),b=Math.floor(v),nextX=Math.min(w-1,a+1),nextY=Math.min(h-1,b+1);
      const ax=u-a,ay=v-b;
      return ((1-ay)*((1-ax)*weights[b*w+a]+ax*weights[b*w+nextX])+
              ay*((1-ax)*weights[nextY*w+a]+ax*weights[nextY*w+nextX]))/255;
    };
  }
  function delayAt(name,distance,freedom,x,y){
    const local=freedom?lockDelay[name]*ease((distance-72)/124)*freedom(x,y):0;
    return distance/335+local;
  }
  // The high ink point of the upper returning ribbon is the visible beat cue.
  // Advance the driving wave by the measured trip from its root to that mark.
  function ribbonTravel(){
    const name='rear-ribbon',slot=data.slots[name];
    const [l,t,r,b]=slot.box,[,,w,h]=slot.tile;
    const x=(1016-l)*w/(r-l),y=(290-t)*h/(b-t);
    return delayAt(name,field(slot.distance)(x,y),freeEnd(name),x,y);
  }
  const period=beat?60*beat.beatsPerHairCycle/beat.bpm:0;
  const beatLead=beat?ribbonTravel()-beat.beatOriginSeconds:0;
  const wave=beat ? t=>{
    const a=2*Math.PI*(t+beatLead)/period;
    // The slight acceleration through the middle of a stroke repeats on the
    // same beat grid. Both extrema retain a smooth, zero-velocity turn.
    return -.83*Math.cos(a+.11*(1-Math.cos(2*a)));
  } : t=>.78*Math.sin(t*5.45-.45)+.15*Math.sin(t*7.76+.86)+.07*Math.sin(t*2.86+.44);
  function setup(name){
    const slot=data.slots[name], {box:[x,y,r,b],tile:[sx,sy,w,h]}=slot;
    const distances=field(slot.distance);
    const freedom=window.luluFollowLocks?freeEnd(name):null;
    const ink=freedom?window.luluFollowLockFreedom.strips[name]:slot.strips;
    const strips=ink.map(([i,...limits])=>{
      const sw=Math.min(2,w-i),left=x+i*(r-x)/w,right=x+(i+sw)*(r-x)/w;
      const mid=.5*(left+right);
      const runs=[];
      function knot(j){
        const s=distances(i+sw*.5,j),pin=attachment(i+sw*.5,j)/255;
        // One envelope on the shared rear sheet keeps overlapping branches
        // joined. It releases gradually along the painted arc into the curls.
        const envelope=beat ? .45+.55*ease((s-95)/215) : 1;
        const amp=36*(1-Math.exp(-s/225))*pin*envelope;
        return {j,y:y+j*(b-y)/h,amp,travel:delayAt(name,s,freedom,i+sw*.5,j),carry:ease(s/78)*pin};
      }
      for(let k=0;k<limits.length;k+=2){
        const a=limits[k],b=limits[k+1],count=Math.max(1,Math.ceil((b-a)/17));
        const knots=[];
        for(let n=0;n<=count;n++)knots.push(knot(Math.round(a+(b-a)*n/count)));
        runs.push(knots);
      }
      return {i,sw,left,right,mid,runs};
    });
    return {sx,sy,strips};
  }
  const ribbons=data.groups.rear.map(setup);
  function rear(f,v,{draw,eraser,paint,register,ox,oy,density}){
    draw('rearErase',eraser,true,v,null,material);
    // The earring and ear move in front of this strand. Their clean background
    // has already been restored. Clear its stationary hair inside this matte.
    paint.save();
    paint.globalCompositeOperation='destination-out';
    draw('rearErase',paint,true,v,null,material);
    paint.restore();
    draw('rearUnder',paint,true,v,null,material);
    const t=f/30;
    const quiet=v?[v[0],v[1],0]:null;
    for(const {sx,sy,strips} of ribbons){
      for(const {i,sw,left,right,mid,runs} of strips){
        const x0=Math.round(register(left,357,v)[0]*density-ox);
        const x1=Math.round(register(right,357,v)[0]*density-ox);
        if(x1<=x0)continue;
        for(const knots of runs){
          let previousY=0,previousRow=0;
          for(let n=0;n<knots.length;n++){
            const {j,y,amp,travel,carry}=knots[n];
            const base=register(mid,y,v)[1];
            const corrected=base+(register(mid,y,quiet)[1]-base)*carry;
            let dst=(corrected+amp*wave(t-travel))*density-oy;
            if(n>0&&n<knots.length-1)dst=Math.round(dst);
            if(n&&dst>previousY){
              paint.drawImage(image,sx+i,sy+previousRow,sw,j-previousRow,
                              x0,previousY,x1-x0,dst-previousY);
            }
            previousY=dst;previousRow=j;
          }
        }
      }
    }
  }
  // The three short centre lines descend monotonically in y. Both sides of
  // each scanline belong to the same arc section, even where the tip turns.
  const fronts={
    'cheek-wisp':{points:[[551,181],[543,198],[534,218],[535,235],[547,247]],up:7.3,side:4.2,transit:.42},
    'fringe':{points:[[604,127],[603,144],[608,161],[614,172],[625,181]],up:4.0,side:2.7,transit:.33},
    'lock':{points:[[680,121],[700,142],[714,168],[716,191],[710,213],[692,237]],up:7.8,side:4.4,transit:.49}
  };
  function along(path,y){
    let total=0,arc=0;
    for(let n=1;n<path.length;n++){
      const [a,b]=path[n-1],dx=path[n][0]-a,dy=path[n][1]-b;
      const length=Math.hypot(dx,dy);
      arc+=clamp((y-b)/dy)*length;
      total+=length;
    }
    return arc/total;
  }
  function frontOffset(name,x,y,t){
    const p=fronts[name],u=along(p.points,y),reach=ease((u-.09)/.91);
    const lag=p.transit*u+(window.luluFollowLocks?lockDelay[name]*reach:0);
    const bend=beat?reach*(.45+.55*ease((u-.30)/.66)):reach;
    return [p.side*bend*wave(t-lag+.13),p.up*bend*wave(t-lag)];
  }
  window.luluRootwave={rear,frontOffset};
})();

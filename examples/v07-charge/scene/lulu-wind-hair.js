// The rear sheets share the wind at their roots. Each returning curl then picks
// up a different part of the same gust as it travels towards its free end.
(() => {
  const image=new Image();
  image.src='assets/wind-hair.png';
  (window.luluReady??=[]).push(image.decode());
  const {slots,groups}=window.luluWindMaterials;
  const material={slots,image};
  const clamp=x=>Math.min(1,Math.max(0,x));
  function ease(x){const a=clamp(x);return a*a*(3-2*a)}
  function gust(t){
    return .67*Math.sin(3.76*t-.6)+.23*Math.sin(6.17*t+.85)+.10*Math.sin(1.54*t-.1);
  }
  const curls={
    'rear-ribbon': {delay:.29,amplitude:16,ripple:2.8,phase:1.2,
      reach:(x,y)=>ease((x-934)/78)},
    'rear-fan': {delay:.17,amplitude:13,ripple:2.2,phase:2.3,
      reach:(x,y)=>ease((x-1042)/77)},
    'rear-shadow': {delay:.49,amplitude:16,ripple:2.4,phase:3.0,
      reach:(x,y)=>ease((x-1034)/33)*(.65+.35*ease((y-368)/43))},
    'rear-core': {delay:.36,amplitude:6,ripple:1.2,phase:.2,
      reach:(x,y)=>ease((x-981)/49)*ease((y-414)/45)},
    'rear-low': {delay:.42,amplitude:19,ripple:3.1,phase:1.9,
      reach:(x,y)=>ease((y-424)/72)*ease((1027-x)/27)}
  };

  function height(p,x,y,t){
    const span=ease((x-844)/233);
    const shared=span*18.5*gust(t-.28*span);
    const reach=p.reach(x,y);
    return shared+reach*(p.amplitude*gust(t-p.delay-.21*reach)+
      p.ripple*Math.sin(7.63*t+p.phase-1.8*reach));
  }
  function drawCurl(name,v,t,brushes){
    const {paint,register,density,ox,oy}=brushes;
    const {box:[x,y,r,b],tile:[sx,sy,w,h],strips}=slots[name];
    const posX=i=>x+(r-x)*i/w, posY=j=>y+(b-y)*j/h;
    const curl=curls[name];
    for(const [i,...runs] of strips){
      const sw=Math.min(2,w-i),xa=posX(i),xb=posX(i+sw),xm=.5*(xa+xb);
      // Each strip shares its exact horizontal boundaries with its neighbours.
      // These are independent textured ribbons; transparent holes between
      // returning curls have their own upper and lower edges.
      const wx=a=>register(a,(y+b)/2,v)[0]+ease((a-844)/244)*2.4*gust(t-.42);
      const left=Math.round(wx(xa)*density-ox),right=Math.round(wx(xb)*density-ox);
      if(right<=left)continue;
      const py=j=>{
        const yy=posY(j);
        return density*(register(xm,yy,v)[1]+height(curl,xm,yy,t))-oy;
      };
      for(let a=0;a<runs.length;a+=2){
        const start=runs[a],end=runs[a+1],slices=Math.max(1,Math.round((end-start)/38));
        let source=start,top=py(start);
        for(let j=1;j<=slices;j++){
          const next=Math.round(start+(end-start)*j/slices);
          // Full interior rows meet on integer edges. The two visible exterior
          // edges retain continuous subpixel travel against a transparent rim.
          const bottom=j===slices?py(next):Math.round(py(next));
          if(bottom>top)paint.drawImage(image,sx+i,sy+source,sw,next-source,left,top,right-left,bottom-top);
          source=next;top=bottom;
        }
      }
    }
  }
  function rear(f,v,brushes){
    if(window.luluRootwave)return window.luluRootwave.rear(f,v,brushes);
    const {draw,eraser,paint}=brushes;
    draw('rearErase',eraser,true,v,null,material);
    draw('rearUnder',paint,true,v,null,material);
    const t=f/30;
    for(const name of groups.rear)drawCurl(name,v,t,brushes);
  }

  const frontCurls=[
    {name:'cheek-wisp',root:192,length:54,up:7.2,side:2.35,lag:.29,flutter:1.2},
    {name:'fringe',root:153,length:34,up:3.4,side:1.25,lag:.03,flutter:.55},
    {name:'lock',root:162,length:77,up:6.4,side:2.1,lag:.18,flutter:.85}
  ];
  function front(f,v,brushes){
    const {draw,restore,eraser,paint}=brushes,t=f/30;
    draw('lockSkin',brushes.skin,false,v,null,material);
    for(const {name,root,length,up,side,lag,flutter} of frontCurls){
      const own=material.slots[name]?material:undefined;
      if(own){
        draw(name+'Erase',eraser,false,v,null,own);
        draw(name+'Under',paint,false,v,null,own);
      }else restore(name,false,v);
      draw(name,paint,false,v,(x,y)=>{
        if(window.luluRootwave)return window.luluRootwave.frontOffset(name,x,y,t);
        const u=ease((y-root)/length),air=gust(t-lag-.17*u);
        return [u*side*gust(t-lag-.10*u+.19),u*(up*air+
          flutter*Math.sin(7.3*t-1.8*u-4*lag))];
      },own);
    }
  }
  window.luluWindHair={rear,front};
})();

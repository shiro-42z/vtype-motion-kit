// Two numbered overskirt edges lift over independent, source-painted petticoat folds.
(() => {
  const W=352,H=496,Y=915,starts=[244,980],tau=2*Math.PI;
  const atlas=new Image();
  atlas.src='assets/lulu-swing-hem-atlas.png';
  (window.luluReady??=[]).push(atlas.decode());
  const canvas=(w,h)=>{const el=document.createElement('canvas');el.width=w;el.height=h;return el;};
  const vertical=canvas(W,H),layer=canvas(W,H),patch=canvas(W,H),output=canvas(1,1);
  const vc=vertical.getContext('2d'),lc=layer.getContext('2d'),pc=patch.getContext('2d');
  function smooth(v){v=Math.min(1,Math.max(0,v));return v*v*(3-2*v);}
  function wind(f,side,front) {
    const t=f/30,lag=(front?0:.28)+side*.20;
    const swing=tau*(t-lag)/2.54, ripple=tau*(t-lag*.79)/1.56;
    const drift=Math.sin(swing)+.22*Math.sin(ripple+.42);
    const lift=Math.sin(swing-.55)+.25*Math.sin(ripple-.39);
    return [drift*(front?24:32)*(side?.88:1),
            -lift*(front?19:24)*(side?.81:1)];
  }
  function cloth(f,side,front,sx=front?W:0) {
    const [dx,dy]=wind(f,side,front);
    const [joinDx,joinDy]=front?[dx,dy]:wind(f,side,true);
    const sy=side*H;
    const freeX=side?x=>smooth((x-34)/218):x=>smooth((304-x)/225);
    const join=side?x=>smooth((x-76)/76):x=>smooth((184-x)/74);
    const frontRoot=side?168:49,frontTip=side?279:258,rearRoot=side?181:108;
    const frontY=y=>smooth((y-frontRoot)/(frontTip-frontRoot));
    const ownY=front?frontY:y=>smooth((y-rearRoot)/(404-rearRoot));
    const ys=[0,frontRoot,rearRoot,(rearRoot+frontTip)/2,frontTip,338,404,H];
    vc.clearRect(0,0,W,H);
    for(let x=0;x<W;x+=6){
      const w=Math.min(6,W-x),xi=x+w/2,weight=freeX(xi),shared=join(xi);
      let prior=0;
      for(let j=1;j<ys.length;j++){
        const y=ys[j],move=ownY(y)*dy*(1-shared)+frontY(y)*joinDy*shared;
        const dest=j===ys.length-1?H:Math.round(y+weight*move);
        vc.drawImage(atlas,sx+x,sy+ys[j-1],w,y-ys[j-1],x,prior,w,dest-prior);
        prior=dest;
      }
    }
    lc.clearRect(0,0,W,H);
    const xs=side?[0,34,76,113,152,202,252,W]:[0,79,110,147,184,232,304,W];
    for(let y=0;y<H;y+=5){
      const h=Math.min(5,H-y),yi=y+h/2,travel=ownY(yi)*dx,linked=frontY(yi)*joinDx;
      let prior=0;
      for(let j=1;j<xs.length;j++){
        const x=xs[j],shared=join(x),move=travel*(1-shared)+linked*shared;
        const dest=j===xs.length-1?W:Math.round(x+freeX(x)*move);
        lc.drawImage(vertical,xs[j-1],y,x-xs[j-1],h,prior,y,dest-prior,h);
        prior=dest;
      }
    }
    return layer;
  }
  window.drawLuluHem=(img,sourceFrame,outputFrame,originalRig)=>{
    const size=img.videoWidth||img.naturalWidth||img.width;
    if(output.width!==size){output.width=size;output.height=size;}
    const c=output.getContext('2d');
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,size,size);c.drawImage(img,0,0,size,size);
    const m=new DOMMatrix();
    if(size===1728){
      const [dx,dy,a]=window.editionFlight[Math.round(outputFrame)];
      m.translateSelf(64+826+dx,64+916+dy);m.rotateSelf(a);m.translateSelf(-826,-916);
    }else m.scaleSelf(size/1600);
    c.save();c.setTransform(m);
    for(let side=0;side<2;side++){
      const x=starts[side],sy=side*H;
      pc.clearRect(0,0,W,H);
      pc.drawImage(cloth(sourceFrame,side,false),0,0);
      pc.drawImage(cloth(sourceFrame,side,true),0,0);
      const joined=cloth(sourceFrame,side,true,3*W);
      lc.globalCompositeOperation='destination-in';
      lc.drawImage(atlas,4*W,sy,W,H,0,0,W,H);lc.globalCompositeOperation='source-over';
      pc.globalCompositeOperation='destination-out';
      pc.drawImage(atlas,4*W,sy,W,H,0,0,W,H);
      pc.globalCompositeOperation='lighter';pc.drawImage(joined,0,0);pc.globalCompositeOperation='source-over';
      pc.globalCompositeOperation='destination-in';
      pc.drawImage(atlas,2*W,sy,W,H,0,0,W,H);pc.globalCompositeOperation='source-over';
      c.globalCompositeOperation='destination-out';
      c.drawImage(atlas,2*W,sy,W,H,x,Y,W,H);
      // A linear premultiplied crossfade keeps the anchored seam opaque even
      // across the narrow region where the incoming rig is still breathing.
      c.globalCompositeOperation='lighter';c.drawImage(patch,x,Y);c.globalCompositeOperation='source-over';
    }
    // The moving feet and stockings stay in front of the train. Only the two
    // side clips can contain fabric we replaced; the original centre stays intact.
    if(window.drawLuluSwingLegs){
      c.beginPath();
      for(const x of starts)c.rect(x,Y+100,W,H-100);
      c.clip();c.setTransform(1,0,0,1,0,0);
      window.drawLuluSwingLegs(c,sourceFrame,outputFrame,size);
    }
    c.restore();
    return output;
  };
})();

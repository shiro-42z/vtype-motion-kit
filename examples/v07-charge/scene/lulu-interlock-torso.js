// The photographed upper torso, including its skin, neckline, lace and outer
// silhouette, shares one continuous deformation above the restored backing.
(() => {
  const width=288, height=356, columns=6, perPage=36, frameCount=554;
  const pages=Array.from({length:Math.ceil(frameCount/perPage)},(_,index)=>{
    const img=new Image();
    img.src="assets/lulu-interlock-torso-"+String(index).padStart(2,"0")+".webp";
    (window.luluReady??=[]).push(img.decode());
    return img;
  });
  window.drawLuluInterlockTorso=(ctx,original,sourceFrame,outputFrame)=>{
    const f=Math.max(0,Math.min(frameCount-1,Math.round(outputFrame)));
    const page=pages[Math.floor(f/perPage)],cell=f%perPage;
    if(!page.complete||!page.naturalWidth)return;
    const size=ctx.canvas.width,padded=size===1728;
    const [dx,dy,roll]=(padded&&window.editionFlight?.[f])||[0,0,0];
    ctx.save();
    if(!padded)ctx.scale(size/1600,size/1600);
    const pad=padded?64:0;
    ctx.translate(826+dx+pad,916+dy+pad);
    ctx.rotate(roll*Math.PI/180);
    ctx.translate(-826,-916);
    ctx.drawImage(page,cell%columns*width,Math.floor(cell/columns)*height,
                  width,height,732,361,width,height);
    ctx.restore();
  };
})();

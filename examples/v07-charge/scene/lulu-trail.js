// The atlas stores only moving portions of preceding actor exposures, in screen space.
(() => {
  window.luluMaskPass=new URL(location.href).searchParams.get("mask")==="1";
  const plate=document.createElement("canvas");
  plate.width=320;plate.height=568;
  const ctx=plate.getContext("2d");
  if(window.luluMaskPass){window.luluMaskContext=ctx;return;}
  const atlas=window.luluTrailAtlas;
  const pages=atlas.pages.map(name=>{
    const img=new Image();img.src="assets/"+name;
    (window.luluReady??=[]).push(img.decode());return img;
  });
  let lastFrame=-1;
  window.drawLuluTrail=(c,frame)=>{
    const f=Math.max(0,Math.min(atlas.frames.length-1,Math.round(frame)));
    const patches=atlas.frames[f];
    if(!patches?.length)return;
    if(f!==lastFrame){
      ctx.clearRect(0,0,320,568);
      for(const [page,sx,sy,x,y,w,h] of patches)ctx.drawImage(pages[page],sx,sy,w,h,x,y,w,h);
      lastFrame=f;
    }
    c.drawImage(plate,0,0,480,852);
  };
})();

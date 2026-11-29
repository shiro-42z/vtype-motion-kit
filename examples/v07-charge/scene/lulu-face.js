// Registered layers for the close-up in Lulu's take. Each 60 fps exposure contains
// both eyelids, the existing smile, and the visible elf ear with its separate earring.
// The ear lifts at source F127.75, 134.70 and 140.80. The eyelids meet together at F141.45.
(() => {
  const live={size:1728,x:665,y:209,w:457,h:267,row:0};
  const still={size:1600,x:711,y:195,w:352,h:190,row:7*live.h};
  const firstFrame=248,count=56,columns=8;
  const ready=window.luluReady??=[];
  function plate(name){
    const image=new Image();
    image.src="assets/"+name;
    ready.push(image.decode());
    return image;
  }
  const color=plate("lulu-face.png"),mask=plate("lulu-face-mask.png");
  const output=document.createElement("canvas"),ctx=output.getContext("2d");
  window.drawLuluFace=function(img,sourceFrame,outputFrame){
    const k=Math.round(outputFrame)-firstFrame;
    if(sourceFrame<=122.25||sourceFrame>=149.6||k<0||k>=count)return img;
    if(!color.complete||!color.naturalWidth||!mask.complete||!mask.naturalWidth)return img;
    const w=img.naturalWidth||img.videoWidth||img.width,h=img.naturalHeight||img.videoHeight||img.height;
    // The video/PNG rig has a 64 px padded flight transform. The fallback poster has the rest pose.
    const mode=w===1600||w===1254||w===8192?still:live;
    if(output.width!==w||output.height!==h){output.width=w;output.height=h}
    const sx=k%columns*mode.w,sy=mode.row+Math.floor(k/columns)*mode.h;
    const args=[sx,sy,mode.w,mode.h,mode.x*w/mode.size,mode.y*h/mode.size,
      mode.w*w/mode.size,mode.h*h/mode.size];
    ctx.globalCompositeOperation="copy";ctx.drawImage(img,0,0,w,h);
    // Complementary premultiplied weights also erase the old outline when the ear flicks upward.
    ctx.globalCompositeOperation="destination-out";ctx.drawImage(mask,...args);
    ctx.globalCompositeOperation="lighter";ctx.drawImage(color,...args);
    ctx.globalCompositeOperation="source-over";
    return output;
  };
})();

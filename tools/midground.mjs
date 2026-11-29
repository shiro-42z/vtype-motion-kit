/* Layout in the same 480 × 852 design grid as the lens and typography. */
const W = 480, H = 852;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
function smooth(t) {
  const v = clamp(t, 0, 1);
  return v*v*(3-2*v);
}

// Measure actual ink so a border of transparent pixels cannot change shot composition.
export function inspectPlate(image) {
  const scale = Math.min(1, 512/Math.max(image.width,image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1,Math.round(image.width*scale));
  canvas.height = Math.max(1,Math.round(image.height*scale));
  const c = canvas.getContext("2d",{willReadFrequently:true});
  c.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels = c.getImageData(0,0,canvas.width,canvas.height).data;
  let peak=0;
  for(let i=3;i<pixels.length;i+=4)peak=Math.max(peak,pixels[i]);
  const threshold=Math.max(1,Math.min(20,Math.round(peak*.25)));
  let left=canvas.width, right=-1, top=canvas.height, bottom=-1;
  let perimeter=0, opaque=0;
  for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
    const alpha=pixels[(y*canvas.width+x)*4+3];
    if(!x || !y || x===canvas.width-1 || y===canvas.height-1) {
      perimeter++; if(alpha>=230) opaque++;
    }
    if(alpha<threshold)continue;
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left)return {box:[0,0,image.width,image.height],fillsFrame:false};
  const sx=image.width/canvas.width,sy=image.height/canvas.height;
  return {box:[left*sx,top*sy,(right+1-left)*sx,(bottom+1-top)*sy],
    fillsFrame:opaque/perimeter>.90};
}

export function measureLayout(image, measured, cfg, figureHeight) {
  const opts=cfg.midground??{};
  const background=opts.mode==="cover" || (opts.mode!=="object" && measured.fillsFrame);
  const box=opts.bounds ? [opts.bounds[0]*image.width,opts.bounds[1]*image.height,
    (opts.bounds[2]-opts.bounds[0])*image.width,(opts.bounds[3]-opts.bounds[1])*image.height] : measured.box;
  const [,,width,height]=box;
  if(!(width>0 && height>0))throw Error("midground.bounds must have a positive visible size");
  // At rest the reference ornament is ~0.76 of the figure's on-screen height.
  // A wide landscape and a narrow upright object retain their own proportions.
  const longSide=clamp(.76*figureHeight,.87*W,1.12*W);
  const objectScale=Math.min(longSide/Math.max(width,height),1.14*W/width,.82*H/height);
  const plateScale=(background ? Math.max(W/width,H/height) : objectScale)*(opts.scale??1);
  const origin=opts.center??(background?[.5,.5]:[.486,.433]);
  return {background,box,plateScale,origin};
}

export function makeMidground(image, cfg, atlas, camera) {
  const bounds=atlas.framing?.figureBounds??[0,0,1,1];
  const figureHeight=(bounds[3]-bounds[1])*atlas.size[1]*camera(492).k;
  const {background,box,plateScale,origin}=measureLayout(image,inspectPlate(image),cfg,figureHeight);
  const [left,top,width,height]=box;
  const span=cfg.midgroundReveal??[386,437];
  const midgroundOpacity=cfg.midgroundOpacity??1;
  const parallax=cfg.parallax??0;
  return function draw(c,f){
    const rate=smooth((f-span[0])/Math.max(1,span[1]-span[0]));
    if(rate<=0 || midgroundOpacity<=0)return;
    const anchor=atlas.anchors.face;
    const a=camera.projectUv(f,anchor),b=camera.projectUv(492,anchor);
    const dx=clamp((a[0]-b[0])*parallax,-.05*W,.05*W);
    const dy=clamp((a[1]-b[1])*parallax,-.05*H,.05*H);
    const k=plateScale*(background?1:.84+.16*rate);
    c.save();
    c.globalAlpha*=midgroundOpacity*smooth(Math.min(1,rate*3.4));
    c.translate(W*origin[0]+dx,H*origin[1]+dy);
    c.scale(k,k);
    // Reveal ink from the centre, keeping the uploaded picture intact.
    if(!background && rate<.999){
      const radius=Math.hypot(width,height)*.51*rate;
      c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.clip();
    }
    c.drawImage(image,-(left+width/2),-(top+height/2));
    c.restore();
  };
}

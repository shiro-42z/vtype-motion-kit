// The approved enlarged staff plate uses 1536 × 1024 art coordinates.
// Keep the original gemstone, goldwork and shaft in that registration throughout.
(() => {
  const tileW = 1408, tileH = 1024, tau = 2 * Math.PI;
  const shaftAngle = Math.atan(.32);
  const axis = [Math.cos(shaftAngle), Math.sin(shaftAngle)];
  const tangent = [axis[1], -axis[0]];
  const opening = .23;
  let atlas;
  const preload = base => {
    if (atlas) return atlas.decode();
    atlas = new Image();
    atlas.src = new URL('lulu-staff-atlas.png', new URL(base, document.baseURI)).href;
    return atlas.decode();
  };
  window.preloadLuluStaff = preload;
  (window.luluReady ??= []).push(preload('assets/'));

  // Strokes of the approved master rune band, in angular and axial UV coordinates.
  const glyphs = [
    [[[.16,.21],[.75,.2],[.74,.45],[.42,.6],[.46,.79]]],
    [[[.19,.2],[.18,.6],[.39,.79],[.68,.68],[.73,.45]],[[.46,.21],[.65,.32]]],
    [[[.14,.27],[.41,.19],[.71,.3],[.66,.45],[.27,.52],[.2,.66],[.39,.79],[.7,.73]]],
    [[[.21,.21],[.21,.65],[.37,.79],[.64,.76]],[[.48,.43],[.75,.33]]],
    [[[.16,.21],[.44,.34],[.64,.19]],[[.43,.34],[.45,.77],[.71,.65]]],
    [[[.2,.22],[.2,.52],[.32,.6],[.6,.49],[.63,.23]],[[.59,.49],[.65,.78]]],
    [[[.19,.25],[.42,.2],[.69,.31],[.66,.5],[.44,.63],[.43,.77]],[[.15,.56],[.33,.64]]],
    [[[.17,.3],[.36,.2],[.58,.33],[.5,.47],[.18,.54],[.24,.7],[.53,.77],[.72,.67]]],
    [[[.18,.78],[.2,.3],[.46,.2],[.71,.36],[.56,.49],[.19,.46]]],
    [[[.23,.21],[.19,.61],[.32,.77],[.53,.75],[.69,.57]],[[.52,.19],[.71,.31]]],
    [[[.18,.24],[.42,.18],[.73,.27],[.66,.4],[.37,.55],[.39,.78]],[[.13,.62],[.39,.55]]],
    [[[.18,.21],[.21,.45],[.43,.53],[.66,.33],[.75,.48],[.67,.67],[.42,.78]]]
  ];
  function hinge(c, upper, f) {
    // Each cross section is translated along the stroke. Root sections stay fixed
    // under both faces of the gem. The tip trails the feathers' middle sections.
    const phase = tau*f/29 + (upper ? .37 : .93);
    const root = upper ? 380 : 572, tip = upper ? 8 : 1002;
    const first = upper ? 0 : 465, last = upper ? 420 : 1009;
    const left = upper ? 596 : 264, right = upper ? 1096 : 768;
    const swing = window.luluSwing ? window.luluSwingWingStroke(f,upper) : null;
    function at(y) {
      const s = Math.max(0, Math.min(1, (y-root)/(tip-root)));
      if(swing)return swing(s);
      const wave = Math.sin(phase-.59*s)+.14*Math.sin(2*phase-.55-.75*s);
      const gain = Math.pow(s, 1.42);
      const away = (1-Math.cos(phase-.49*s))/2;
      return [gain*((upper ? 78 : -68)*wave + (upper ? -17 : 14)*away),
              gain*(upper ? 49 : -54)*away];
    }
    const tx = upper ? tileW : 0, ty = upper ? 0 : tileH;
    for (let y=first; y<last; y+=18) {
      const h = Math.min(18, last-y), a = at(y), b = at(y+h);
      c.save();
      c.translate(a[0], y+a[1]);
      c.transform(1,0,(b[0]-a[0])/h,1+(b[1]-a[1])/h,0,0);
      // Five working texels overlap by nearly two rendered pixels. This closes
      // the coverage seam even when the original plate is reduced to rig scale.
      c.drawImage(atlas, tx+left, ty+y, right-left,h+5, left,0,right-left,h+5);
      c.restore();
    }
  }

  function ring(c, small, near, f) {
    const xc = small ? 1109 : 974, yc = 686+(xc-1300)*.32;
    const radius = small ? 150 : 260, h = small ? 4.5 : 32;
    const spin = tau*f/(small ? -63 : 74) + (small ? .85 : -.22);
    const orbit = tau*f/(small ? -69 : 93) + (small ? .34 : -.29);
    const eccentricity = small ? 12 : 16;
    // This basis spans the 3D plane perpendicular to the staff. The second
    // basis vector projects to a short screen axis and has signed view depth.
    const centerX = xc+eccentricity*(tangent[0]*Math.sin(orbit)+opening*axis[0]*Math.cos(orbit));
    const centerY = yc+eccentricity*(tangent[1]*Math.sin(orbit)+opening*axis[1]*Math.cos(orbit));
    function uv(a, axial) {
      const cross = radius*Math.sin(a), along = opening*radius*Math.cos(a)+axial;
      return [centerX+tangent[0]*cross+axis[0]*along, centerY+tangent[1]*cross+axis[1]*along];
    }
    function half(start, end, axial, move) {
      const n = 68;
      for (let i=0; i<=n; i++) {
        const point = uv(start+(end-start)*i/n,axial);
        if (i===0 && move) c.moveTo(...point);
        else c.lineTo(...point);
      }
    }
    const a = near ? -Math.PI/2 : Math.PI/2, b = a+Math.PI;
    c.beginPath();half(a,b,-h/2,true);half(b,a,h/2,false);c.closePath();
    c.fillStyle = near ? (small ? '#b497ff' : '#bd7ee7') : (small ? '#9783cf' : '#7755a8');c.fill();
    c.lineJoin='round';c.lineCap='round';
    const offsets = small ? [0] : [-h/2,h/2];
    for (const edge of offsets) {
      c.beginPath();half(a,b,edge,true);
      c.strokeStyle=near?'#9255cf':'#7b56ba';c.lineWidth=small?5.6:3.1;c.stroke();
      c.strokeStyle=near?'#ffddff':'#c3a2e8';c.lineWidth=small?2.9:1.65;c.stroke();
    }
    if (small) {
      // A bright segment keeps the thin pale ring's angular motion readable.
      const mark=spin+1.3;
      c.beginPath();
      let visible=false;
      for(let i=0;i<=32;i++) {
        const t=mark-.39+.78*i/32, p=uv(t,0);
        if ((Math.cos(t)>=0)!==near) {visible=false;continue;}
        if(visible)c.lineTo(...p);else c.moveTo(...p);
        visible=true;
      }
      c.strokeStyle=near?'#fffbff':'#ad93db';c.lineWidth=near?4:2;c.stroke();
      return;
    }
    const count=76, step=tau/count;
    for (let i=0;i<count;i++) {
      const theta=spin+i*step, depth=Math.cos(theta+.5*step);
      if ((depth>=0)!==near) continue;
      const bright=(i+7)%19===0;
      const paths=i%11===6 || bright
        ? [[[.49,.13],[.72,.48],[.49,.81],[.26,.48],[.49,.13]]]
        : glyphs[(i*5+Math.floor(i/9))%glyphs.length];
      c.strokeStyle=near?(bright?'#ffffff':'#fff1ff'):(bright?'#e0c1ef':'#c29ed7');
      c.lineWidth=(near?2.55:2.1)*(.44+.56*Math.abs(depth));
      for(const path of paths) {
        c.beginPath();
        const projected=path.map(([u,v])=>uv(theta+step*u,(v-.5)*h));
        c.moveTo(...projected[0]);
        for(let j=1;j<projected.length-1;j++) {
          const p=projected[j], next=projected[j+1];
          c.quadraticCurveTo(...p,(p[0]+next[0])/2,(p[1]+next[1])/2);
        }
        c.lineTo(...projected.at(-1));c.stroke();
        if(bright) {c.fillStyle=c.strokeStyle;c.fill();}
      }
    }
  }

  const actorCanvas = document.createElement('canvas'), insertCanvas = document.createElement('canvas');
  function paint(canvas, image, f, outFrame, actor) {
    const size = image.videoWidth || image.naturalWidth || image.width;
    if(canvas.width!==size || canvas.height!==size)canvas.width=canvas.height=size;
    const c=canvas.getContext('2d');
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,size,size);c.drawImage(image,0,0,size,size);
    c.save();c.imageSmoothingEnabled=true;
    if(actor && size===1728) {
      const flight=window.editionFlight?.[Math.round(outFrame)] || [0,0,0];
      c.translate(64+826+flight[0],64+916+flight[1]);c.rotate(flight[2]*Math.PI/180);
      c.translate(-826,-916);
    } else c.scale(size/1600,size/1600);
    c.scale(1600/1254,1600/1254);c.translate(330,658.3);
    c.scale(.284,.284);c.rotate(Math.atan(.291)-Math.atan(.32));c.translate(-1300,-686);
    c.globalCompositeOperation='destination-out';
    c.drawImage(atlas,tileW,tileH,tileW,tileH,0,0,tileW,tileH);
    c.globalCompositeOperation='source-over';
    ring(c,false,false,f);ring(c,true,false,f);
    hinge(c,true,f);hinge(c,false,f);
    c.drawImage(atlas,0,0,tileW,tileH,0,0,tileW,tileH);
    ring(c,false,true,f);ring(c,true,true,f);
    c.restore();
    return canvas;
  }
  window.drawLuluStaff = (img,sourceFrame,outputFrame) => paint(actorCanvas,img,sourceFrame,outputFrame,true);
  window.drawLuluStaffInsert = (plate,sourceFrame,outputFrame) => paint(insertCanvas,plate,sourceFrame,outputFrame,false);
})();

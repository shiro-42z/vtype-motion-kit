/* Animated metalwork, drawn behind the character. Geometry uses a 100-unit dial radius. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const ink = '#382245', violet = '#71418c', wine = '#9d3e7a';
  const gold = '#bb8757', champagne = '#ffe9b7', ice = '#adebfa', ivory = '#fff6f0';
  const paths = new Map();
  const toothRims = new Map();
  const clamp = n => Math.max(0,Math.min(1,n));
  function ease(v) { const x = clamp(v); return x*x*(3-2*x); }
  function phase(x,a,b) { return ease((x-a)/(b-a)); }
  function path(d) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    return paths.get(d);
  }
  function paint(c,p,fill,edge,width=.8) {
    if (typeof p==='string') p=path(p);
    if (fill) { c.fillStyle=fill; c.fill(p,'evenodd'); }
    if (edge) { c.strokeStyle=edge; c.lineWidth=width; c.stroke(p); }
  }
  function gradient(c,x1,y1,x2,y2,stops) {
    const g=c.createLinearGradient(x1,y1,x2,y2);
    for(const [pos,color] of stops) g.addColorStop(pos,color);
    return g;
  }
  function brass(c,r) {
    return gradient(c,-r,-r,r,r,[[0,'#fff0c3'],[.18,'#d6b180'],[.34,'#a16d64'],
      [.48,'#f4daaa'],[.56,'#fff1c1'],[.68,'#a36970'],[.88,'#ad744a'],[1,'#e7c398']]);
  }
  function enamel(c,r) {
    return gradient(c,-r,-r,r,r,[[0,'#b690c5'],[.22,'#724770'],[.48,'#412444'],
      [.62,'#765282'],[.77,'#a478a7'],[1,'#4b2c64']]);
  }
  function arc(c,r,a,b,color,w=1,x=0,y=0) {
    c.beginPath(); c.arc(x,y,r,a,b); c.strokeStyle=color; c.lineWidth=w; c.stroke();
  }
  function disc(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill();
  }
  function poly(c,xy,fill,edge,width=.8,closed=true) {
    const p=new Path2D(); p.moveTo(xy[0],xy[1]);
    for(let j=2;j<xy.length;j+=2) p.lineTo(xy[j],xy[j+1]);
    if(closed) p.closePath();
    paint(c,p,fill,edge,width);
  }
  function ring(c,r,thickness,fill,edge) {
    const p=new Path2D(); p.arc(0,0,r,0,TAU);p.moveTo(r-thickness,0);
    p.arc(0,0,r-thickness,0,TAU);
    paint(c,p,fill,edge,.65);
  }
  function jewel(c,x,y,r,fill=wine) {
    disc(c,x,y,r,ink);disc(c,x,y,r*.79,champagne);
    disc(c,x,y,r*.62,fill);disc(c,x-r*.19,y-r*.22,r*.17,ivory);
  }
  function tickRing(c,r,length,count,color,width,angle=0) {
    const p=new Path2D();
    for(let j=0;j<count;j++) {
      const phi=angle+j*TAU/count, dx=Math.cos(phi),dy=Math.sin(phi);
      p.moveTo(dx*r,dy*r);p.lineTo(dx*(r-length),dy*(r-length));
    }
    paint(c,p,null,color,width);
  }
  function axis(c,x,y,rot,draw) {
    c.save();c.translate(x,y);c.rotate(rot);draw();c.restore();
  }
  function sparkle(c,x,y,r,amount) {
    c.save();c.globalAlpha*=clamp(amount);c.translate(x,y);c.scale(r,r);
    paint(c,'M0 -1 Q.05 -.12 .72 0 Q.11 .04 0 1 Q-.05 .12 -.72 0 Q-.12 -.04 0 -1Z',ivory);
    c.restore();
  }
  const tickFrames=[8,38,48,88,118,128,138,168,198,208,218,238,248,258,268,278,288,
    298,308,318,328,358,368,408,438,448,458,488,518,528,538];
  function stepped(t) {
    const f=t*60;
    let steps=0;
    for(const start of tickFrames) {
      if(f<start) break;
      steps+=phase(f,start,start+4.5);
    }
    return steps;
  }
  function toothProfile(teeth) {
    if(toothRims.has(teeth)) return toothRims.get(teeth);
    const p=new Path2D(), pitch=teeth*1.25, root=pitch-3.12, tip=pitch+2.5;
    const pressure=Math.PI/9, base=pitch*Math.cos(pressure);
    const inv=a=>Math.tan(a)-a;
    const flank=r=>Math.PI/(2*teeth)+inv(pressure)-inv(Math.acos(Math.min(1,base/r)));
    let first=true;
    const vertex=(r,a)=>{
      const x=r*Math.cos(a),y=r*Math.sin(a);
      if(first) {p.moveTo(x,y);first=false;} else p.lineTo(x,y);
    };
    for(let k=0;k<teeth;k++) {
      const a=TAU*k/teeth,bottom=Math.max(base,root);
      vertex(root,a-TAU*.5/teeth);
      vertex(root,a-flank(bottom));
      for(let j=0;j<=4;j++) {const r=bottom+(tip-bottom)*j/4;vertex(r,a-flank(r));}
      for(let j=4;j>=0;j--) {const r=bottom+(tip-bottom)*j/4;vertex(r,a+flank(r));}
      vertex(root,a+flank(bottom));
    }
    p.closePath();
    const apertures=teeth>=30?6:5, outer=pitch-5.2,inner=pitch*.35;
    for(let k=0;k<apertures;k++) {
      const a=TAU*k/apertures,b=TAU*(k+1)/apertures;
      p.moveTo(outer*Math.cos(a+.085),outer*Math.sin(a+.085));
      p.arc(0,0,outer,a+.085,b-.085);
      p.lineTo(inner*Math.cos(b-.18),inner*Math.sin(b-.18));
      p.arc(0,0,inner,b-.18,a+.18,true);p.closePath();
    }
    toothRims.set(teeth,p);
    return p;
  }
  function wheel(c,x,y,n,angle,grade) {
    axis(c,x,y,angle,()=>{
      const r=n*1.25,shape=toothProfile(n);
      c.save();c.translate(0,1.5);paint(c,shape,'#593d64',ink,1);c.restore();
      paint(c,shape,grade==='plum'?enamel(c,r):brass(c,r),ink,.72);
      const spokes=n>=30?6:5;
      for(let i=0;i<spokes;i++)axis(c,0,0,i*TAU/spokes,()=>{
        const lo=.36*r,hi=r-5.5;
        poly(c,[lo,-1.5,hi-2,-1.35,hi,.1,lo+1.1,.42],
          grade==='plum'?'#ba91ac':'#805762',null);
        poly(c,[lo,2.0,hi-2,.75],null,champagne,.58,false);
        disc(c,r*.55,-.4,1.15,ink);disc(c,r*.55-.2,-.6,.52,'#dbbb8a');
      });
      arc(c,r-4.2,0,TAU,'#ffe2bd',.6);
      arc(c,r-2.6,.5,2.2,'#7d486e',.65);arc(c,r-2.6,3.2,4.6,ivory,.62);
      arc(c,r*.31,0,TAU,gold,.8);jewel(c,0,0,r*.16,grade==='plum'?wine:violet);
      tickRing(c,r-3.5,.95,n,'#775174',.44);
    });
  }
  // With matched module and pressure angle, contacting teeth and gaps remain interleaved.
  function mesh(angle,n1,n2,bearing) {
    return bearing+Math.PI+(n1/n2)*(bearing-angle)-Math.PI/n2;
  }
  function escapement(c,t,s) {
    const q=s.open, step=stepped(t), a=-step*TAU/40-.17;
    const phi1=-Math.PI/2+.13,phi2=.2,phi3=1.16;
    const large=[-42,21], upper=[large[0]+80*Math.cos(phi1),large[1]+80*Math.sin(phi1)];
    const right=[upper[0]+67.5*Math.cos(phi2),upper[1]+67.5*Math.sin(phi2)];
    const escape=[right[0]+60*Math.cos(phi3),right[1]+60*Math.sin(phi3)];
    const b=mesh(a,40,24,phi1),d=mesh(b,24,30,phi2),e=mesh(d,30,18,phi3);
    c.save();c.scale(.75+.25*q,.75+.25*q);
    paint(c,'M-89 35 C-103 5 -85 -23 -76 -42 Q-66 -89 -33 -92 Q-12 -94 12 -81 Q-20 -85 -38 -69 Q-58 -57 -56 -34 Q-89 -7 -77 23 Q-61 59 -33 68 L-27 79 Q-70 83 -89 35Z',enamel(c,100),ink,1.2);
    paint(c,'M-91 31 Q-98 7 -84 -20 M-71 -49 Q-64 -72 -46 -81 M-64 58 Q-51 73 -34 73',null,champagne,.85);
    const gears=[[large,40,a,'gold'],[upper,24,b,'plum'],[right,30,d,'gold'],[escape,18,e,'plum']];
    for(let k=0;k<gears.length;k++) {
      const [p,n,angle,grade]=gears[k], on=phase(q,.035+k*.09,.41+k*.09);
      if(!on)continue;
      c.save();c.globalAlpha*=on;wheel(c,p[0],p[1],n,angle,grade);c.restore();
    }
    c.save();c.globalAlpha*=phase(q,.26,.83);
    axis(c,...escape,e,()=>{
      const rim=new Path2D(),teeth=15;
      for(let i=0;i<teeth;i++) {
        const k=i*TAU/teeth;
        for(const [offset,r] of [[0,13],[.55,16.4],[.90,20],[.98,13.7]]) {
          const angle=k+offset*TAU/teeth,x=r*Math.cos(angle),y=r*Math.sin(angle);
          if(!i&&!offset)rim.moveTo(x,y);else rim.lineTo(x,y);
        }
      }
      rim.closePath();rim.moveTo(10,0);rim.arc(0,0,10,0,TAU);
      paint(c,rim,brass(c,20),ink,.7);
      for(let j=0;j<3;j++) axis(c,0,0,j*TAU/3,()=>paint(c,'M-1 0L-1 -11L2 -11L3 0Z',gold,ink,.4));
      jewel(c,0,0,3.6);
    });
    // Pallet stones work on alternating releases; pendulum hangs from the fork's pivot.
    const swing=.15*Math.cos(step*Math.PI)+.027*Math.sin(t*TAU*2.1);
    axis(c,escape[0]+6,escape[1]+34,swing,()=>{
      paint(c,'M-4 1 Q-5 -6 -16 -15 L-17 -23 L-12 -24 L-9 -17 L0 -10 L9 -21 L13 -25 L17 -21 L13 -14 L4 -6 L4 1 L2 8 L1 34 L-1 34 L-2 8Z',brass(c,32),ink,1);
      paint(c,'M-17 -23L-12 -25L-10 -21L-14 -19Z M12 -25L17 -25L18 -21L14 -19Z','#db569f',ink,.6);
      paint(c,'M0 29Q1 35 6 38L1 48L-6 39Q-1 35 0 29Z',enamel(c,18),gold,1);
      jewel(c,0,0,4);
    });
    c.restore();c.restore();
    sparkle(c,-70,-37,3.6+2*s.beat,s.beat*.72);
  }

  function gateBlades(c,angle) {
    for(let j=0;j<7;j++) axis(c,0,0,angle+j*TAU/7,()=>{
      paint(c,'M-9 -86 C-2 -97 18 -105 39 -96 Q17 -95 9 -86 Q5 -79 -5 -77Z',
        enamel(c,95),ink,1.05);
      paint(c,'M-6 -87 Q12 -102 32 -97 Q17 -95 10 -90 L1 -83Z',brass(c,65),null);
      paint(c,'M-4 -81 Q7 -84 12 -91 M15 -95 Q23 -98 30 -96',null,ice,.75);
      paint(c,'M-7 -85 Q-16 -77 -22 -77 Q-12 -83 -11 -90 L-5 -92Z',
        '#84608e',ink,.57);
      jewel(c,-2,-88,1.8,'#61abc6');
    });
  }
  function slipstream(c,t,s) {
    const q=s.open, lock=phase(q,.17,.98);
    const tilt=-.84+.61*lock+.06*Math.sin(t*.9)*(1-lock);
    const aperture=.25+.59*lock+.045*s.depth;
    const pull=(1-lock)*16+s.depth*3;
    c.save();c.rotate(tilt);
    // Foreshortened wake and repeated gate lips follow the same vanishing direction.
    c.save();c.globalAlpha*=.28+.43*q;
    for(let j=0;j<5;j++) {
      c.save();c.translate(-14-j*(5+pull*.24),10+j*(4+pull*.22));
      c.scale(1.02-j*.048,aperture*(1.04-j*.05));
      const rot=-.12*t+j*.28;
      arc(c,92,.3+rot,2.07+rot,j%2?ice:'#95609f',j%2?.8:1.5);
      arc(c,92,3.38+rot,5.65+rot,j%2?'#e8b3e9':'#784c8a',j%2?.8:1.5);
      c.restore();
    }
    paint(c,'M-110 27 Q-95 24 -81 13 Q-94 27 -127 40 Q-121 36 -110 27Z',
      '#a96fb9',null);
    paint(c,'M-124 47 Q-96 39 -71 24 M-105 48 Q-88 45 -75 39 M44 -41 Q89 -63 122 -64',
      null,'#a6e4ef',1.35);
    c.restore();
    c.save();c.scale(1,aperture);
    const rotation=t*.42+q*.58+.028*s.beat;
    for(let k=0;k<3;k++)axis(c,0,0,rotation+k*TAU/3,()=>{
      paint(c,'M-49 -80 C-37 -91 -18 -92 -5 -86 Q-31 -83 -45 -66 L-58 -55 Q-51 -73 -38 -80Z',
        gradient(c,-50,-92,-31,-58,[[0,'#dfb7dc'],[.4,'#876395'],[.7,'#624777'],[1,'#b8dfe8']]),ink,.82);
      paint(c,'M-49 -77Q-34 -90 -14 -87 M-54 -61Q-43 -77 -33 -80',null,'#f7d4d6',.68);
    });
    arc(c,91,0,TAU,ink,9);
    arc(c,91,0,TAU,enamel(c,89),6.4);
    arc(c,87.4,0,TAU,'#efc5db',.78);
    for(let j=0;j<3;j++) {
      const a=t*.15+j*TAU/3;
      arc(c,93.9,a,a+1.65,brass(c,95),2.2);
      arc(c,89.4,a+.38,a+1.23,ice,1.05);
    }
    gateBlades(c,rotation);
    for(let j=0;j<5;j++) {
      const a=-t*.55+j*TAU/5;
      arc(c,80,a,a+.53,'#84458b',1.45);
      arc(c,76,a+.15,a+.53,'#d59cda',.72);
      if(s.beat>.16) arc(c,78.6,a+.05,a+.09+s.beat*.16,ice,.72+s.energy*.6);
    }
    const center=c.createRadialGradient(0,0,66,0,0,87);
    center.addColorStop(0,'rgba(127,83,175,0)');center.addColorStop(1,'rgba(143,99,186,.17)');
    disc(c,0,0,86,center);
    c.restore();
    // A swept foreground cutwater and two chased rails give the outer shell thickness.
    c.save();c.scale(1,aperture);
    paint(c,'M-98 19 Q-73 107 25 92 Q58 87 78 68 Q47 99 4 101 Q-68 104 -98 38Z',
      brass(c,100),ink,.8);
    paint(c,'M-96 23 Q-80 87 -14 93 M12 97 Q45 94 62 81',null,ivory,1.1);
    arc(c,98,3.6,4.25,'#77bfdd',1.4);
    const theta=-t*1.04;
    sparkle(c,95*Math.cos(theta),95*Math.sin(theta),3+3*s.beat,.38+.56*s.beat);
    c.restore();c.restore();
  }

  const roman=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  const longHand='M0 -69 Q1 -58 3 -48 Q5 -45 2 -40 L1.4 -10 Q6 -7 3 -2 L2 13 L0 16 L-2 13 L-3 -2 Q-6 -7 -1.4 -10 L-2 -40 Q-5 -45 -3 -48Z';
  const shortHand='M0 -49 L3 -42 Q2 -38 5 -31 Q8 -21 2.4 -17 L2.2 -7 Q6 -3 3 2 L2 10 L0 14 L-2 10 L-3 2 Q-6 -3 -2.2 -7 L-2.4 -17 Q-8 -21 -5 -31 Q-2 -38 -3 -42Z';
  function hand(c,direction,short,fill) {
    axis(c,0,0,direction,()=>{
      paint(c,short?shortHand:longHand,fill,ink,.85);
      paint(c,short?'M0 -45L0 -19 M0 1L0 9':'M0 -64L0 -44 M0 -34L0 -10',null,champagne,.65);
    });
  }
  function pocketCrown(c) {
    paint(c,'M-6 -81L-4 -90 L-6 -92 Q-12 -100 -7 -104 L7 -104 Q12 -100 6 -92 L4 -90 L6 -81Z',
      brass(c,25),ink,1.0);
    for(let j=-6;j<=6;j+=3) poly(c,[j,-102,j*.8,-94],null,'#845766',.6,false);
    c.save();c.translate(0,-113);c.scale(1,.81);ring(c,12.3,3.9,brass(c,14),ink);c.restore();
  }
  function reverseClock(c,t,s) {
    const q=s.open, step=stepped(t);
    c.save();c.rotate(-.17+.09*q);c.translate(3,-1);
    c.scale(.77+.23*q,.77+.23*q);
    axis(c,0,0,.51,()=>pocketCrown(c));
    // Pocket-watch case with eccentric chapter ring on a lightly silvered translucent dial.
    const face=c.createRadialGradient(-27,-35,3,-6,-12,92);
    face.addColorStop(0,'rgba(255,238,215,.49)');face.addColorStop(.64,'rgba(232,218,224,.39)');
    face.addColorStop(1,'rgba(185,153,181,.57)');
    disc(c,0,0,82.5,face);
    ring(c,87.6,7.8,brass(c,86),ink);
    arc(c,86.7,3.11,5.25,ivory,1.15);arc(c,80.5,.26,2.68,'#684766',1.1);
    ring(c,79.1,2,enamel(c,80),ink);
    c.save();c.rotate(.035*t);
    for(let j=0;j<48;j++) axis(c,0,0,j*TAU/48,()=>{
      paint(c,'M-2.8 -84.9Q-.5 -85.8 1.6 -83.1',null,'#8d665c',.56);
    });c.restore();
    c.save();c.translate(6,-8);
    c.globalAlpha*=.24+.76*phase(q,.13,.68);
    arc(c,63,0,TAU,'#705071',.78);
    const outer=t*.077+.035*step;
    c.save();c.rotate(outer);tickRing(c,62,2,60,'#836782',.65);
    tickRing(c,62,4.5,12,ink,1.0);
    c.textAlign='center';c.textBaseline='middle';c.font='bold 11px Georgia,serif';
    for(let i=0;i<12;i++) axis(c,0,0,TAU*i/12,()=>{
      c.fillStyle=i%3===0?wine:ink;c.fillText(roman[i],0,-53.5);
    });c.restore();
    arc(c,45,0,TAU,'rgba(135,86,121,.55)',.55);
    c.save();c.rotate(-t*.09);
    for(let j=0;j<12;j++)axis(c,0,0,j*TAU/12,()=>{
      paint(c,'M-9 -37 Q0 -41 9 -37 Q0 -39 -9 -37Z',null,'rgba(136,93,118,.52)',.53);
      disc(c,0,-39.5,.63,'#ac848a');
    });c.restore();
    c.save();c.rotate(-.09*t);tickRing(c,43.8,1.5,72,'#b7958e',.47);c.restore();
    // Reversed minute gearing, with a brief back-lash after each strong disengagement.
    let backlash=0;
    for(const at of [138,218,318,368,458,518]) {
      const dt=t-at/60;
      if(dt>=0 && dt<.52)backlash+=Math.sin(dt*14)*Math.exp(-dt*7)*.56;
    }
    hand(c,2.16-.19*t-.066*step-backlash,true,enamel(c,42));
    hand(c,-.52-.44*t-.31*step-backlash*2,false,brass(c,64));
    jewel(c,0,0,5.2,wine);
    c.restore();
    axis(c,-32,36,0,()=>{
      disc(c,0,0,21.3,'#d6bbbe');ring(c,21.8,2.8,brass(c,22),ink);
      disc(c,0,0,17.8,'#56384e');tickRing(c,16.5,2.2,24,'#dbbba6',.58);
      tickRing(c,16.5,3.8,6,champagne,.82);
      axis(c,0,0,1.1+t*.58+.45*step,()=>paint(c,'M0 -14L1.3 -2 L.6 4 L-.6 4 L-1.3 -2Z',ivory,wine,.47));
      jewel(c,0,0,1.9);
    });
    // Bevelled mineral cover swings out about the left hinge; the chapter ring resolves underneath.
    const lid=phase(q,.12,.86);
    if(lid<1) {
      const angle=lid*1.63, projected=Math.cos(angle);
      c.save();c.globalAlpha*=1-.76*lid;
      c.translate(-78+78*projected,6*Math.sin(angle));c.transform(projected,.12*Math.sin(angle),-.04*Math.sin(angle),1,0,0);
      const silver=gradient(c,-65,-63,69,72,[[0,'rgba(181,157,178,.22)'],[.32,'rgba(246,232,209,.55)'],
        [.46,'rgba(255,252,240,.40)'],[.51,'rgba(218,194,210,.22)'],[.8,'rgba(206,179,196,.38)'],[1,'rgba(143,118,147,.24)']]);
      disc(c,0,0,77,silver);ring(c,78.5,2.6,brass(c,79),ink);
      for(let j=0;j<8;j++)axis(c,0,0,j*TAU/8,()=>{
        paint(c,'M-13 -73 Q-3 -66 0 -61 Q3 -68 11 -72 M-7 -72Q-3 -70 0 -66Q3 -70 7 -72',null,'#bd979d',.65);
      });c.restore();
    }
    paint(c,'M-83 -12L-79 -12L-79 -4L-84 -3Z M-84 2L-79 1L-80 10L-84 10Z',brass(c,75),ink,.5);
    sparkle(c,-59,-61,2.5+2*s.beat,.31+.35*s.beat);
    c.restore();
  }

  function glassPetal(c,k,q,t,beat) {
    // Each petal opens as a folded lancet. Its four faces hinge around the long rib.
    const unfurl=phase(q,k%3*.055,.67+k%3*.075);
    const settle=.10*Math.sin(Math.PI*unfurl);
    c.rotate((1-unfurl)*.62+settle);
    const len=(k%2?78:102)*(.49+.51*unfurl);
    const span=(k%2?16.4:21.3)*(.23+.77*unfurl);
    const tipX=(1-unfurl)*18, foot=22, mid=(len+foot)*.53, bend=span*.45;
    const polyline=[0,-foot,-span,-mid,tipX,-len,span*.87,-mid-6];
    const shape=new Path2D();
    shape.moveTo(polyline[0],polyline[1]);
    for(let j=2;j<polyline.length;j+=2)shape.lineTo(polyline[j],polyline[j+1]);
    shape.closePath();
    shape.moveTo(-1,-foot-7);shape.lineTo(-span*.6,-mid);shape.lineTo(tipX*.78,-len+12);
    shape.lineTo(span*.33,-mid-5);shape.closePath();
    const glass=gradient(c,-span,-mid,span,-mid,[[0,'#805384'],[.23,'#dba4e7'],[.55,'#f1d9fc'],
      [.70,'#a4ddeb'],[1,'#735e9e']]);
    paint(c,shape,glass,ink,.9);
    poly(c,[0,-foot,-span,-mid,tipX,-len,-bend,-mid,0,-foot], 'rgba(110,67,152,.31)',violet,.55);
    poly(c,[tipX,-len,span*.87,-mid-6,bend,-mid-4], 'rgba(147,226,242,.54)','#b2f5ff',.7);
    poly(c,[tipX,-len,-span*.67,-mid,-1,-foot-4],null,'#ffeafa',.85,false);
    poly(c,[-span*.52,-mid+9,-2,-foot+1,span*.70,-mid+5],null,gold,.87,false);
    poly(c,[0,-foot+1,-3.2,-foot-3,0,-foot-7,3.2,-foot-3],'#936798',champagne,.62);
    poly(c,[-span*.83,-mid,tipX*.81,-len+11,-span*.38,-mid-2], 'rgba(238,200,241,.45)',null);
    poly(c,[-span*.61,-mid+2,-span*.24,-mid+11,-1,-foot-7],null,'rgba(241,223,253,.85)',.7,false);
    if(k%2===0) {
      const ry=-mid+4;
      poly(c,[0,ry-3.5,2.3,ry,0,ry+3.2,-2.3,ry],'#b18aca','#ecd3ea',.55);
    }
    const shimmer=.5+.5*Math.cos(t*1.9+k*1.73);
    if(shimmer>.85) sparkle(c,tipX,-len,1.6+beat*2,(shimmer-.8)*3.4);
  }
  function prism(c,t,s) {
    const q=s.open;
    c.save();c.rotate(-.2+t*.064);
    c.save();c.rotate(.28-t*.19);
    for(let i=0;i<6;i++) axis(c,0,0,i*TAU/6,()=>{
      const extent=50+36*q,off=(1-q)*.6;
      c.rotate(off);
      poly(c,[-2,-21,-12,-50,0,-extent,9,-50],'rgba(141,90,173,.22)','#9767be',.82);
      poly(c,[0,-extent,4,-49,-2,-21],null,'#99d9e7',.72,false);
    });c.restore();
    for(let k=0;k<8;k++) axis(c,0,0,k*TAU/8,()=>glassPetal(c,k,q,t,s.beat));
    c.save(); c.rotate(.1-.12*t);
    for(let j=0;j<4;j++) axis(c,0,0,j*Math.PI*.5,()=>{
      const spread=.48+.52*q;
      c.scale(spread,spread);
      paint(c,'M-42 -44L-21 -54L-5 -42L-17 -45L-25 -44Z M-13 -66L0 -79L11 -66L0 -70Z',
        'rgba(150,104,183,.34)',violet,1);
      paint(c,'M-40 -43L-21 -50L-10 -44 M-13 -66L0 -74L11 -66',null,ice,.72);
    });c.restore();
    c.save();c.rotate(t*.24);
    const center=new Path2D();
    for(const r of [29,23]) {
      for(let j=0;j<8;j++){const a=TAU*j/8, x=r*Math.cos(a),y=r*Math.sin(a);if(j===0)center.moveTo(x,y);else center.lineTo(x,y);}
      center.closePath();
    }
    paint(c,center,brass(c,30),ink,1.05);
    for(let j=0;j<8;j++) axis(c,0,0,j*TAU/8,()=>{
      poly(c,[0,-35,2.5,-29,0,-23,-2.5,-29],j%2?'#df99cb':'#9ed5e8',ink,.55);
      poly(c,[0,-16,-8,-8,0,0,8,-8],j%2?'rgba(115,83,167,.45)':'rgba(176,133,210,.49)',
        '#e9c9e6',.5);
    });jewel(c,0,0,3.3,'#88bdcf');c.restore();c.restore();
  }

  const crownBase='M-44 -73 Q-40 -82 -31 -84 L-33 -97 Q-28 -91 -21 -92 Q-20 -100 -24 -104 Q-13 -106 -10 -95 Q-7 -92 -4 -95 L0 -113 L4 -95 Q7 -92 10 -95 Q13 -106 24 -104 Q20 -100 21 -92 Q28 -91 33 -97 L31 -84 Q40 -82 44 -73 Q25 -84 0 -83 Q-25 -84 -44 -73Z';
  const constellations=[
    'M0 3V-1C0 -5 -5 -4 -4 -1Q-4 .6 -3 .6 M0 -1C1 -5 5 -4 4 -1Q4 .6 3 .6',
    'M-3 -4Q-3 0 0 0Q3 0 3 -4 M0 -1A2.4 2.4 0 1 1 -.1 -1Z',
    'M-3 -4Q0 -2 3 -4 M-2 -3V3 M2 -3V3 M-3 4Q0 2 3 4',
    'M-3 2Q-3 -1 -1 -1Q.5 -1 0 1Q-1 2 -3 2 M-3 -1Q-1 -4 3 -2 M3 -2Q3 1 1 1Q-.5 1 0 -1Q1 -2 3 -2 M3 1Q1 4 -3 2',
    'M-4 1Q-2 -1 0 1Q-1 -3 1 -3Q4 -4 3 -1L1 2Q0 5 4 3',
    'M-4 3V-2Q-2 -5 -1 -1V2 M-1 -1Q1 -5 2 -1V2 M2 -1Q5 -3 4 0L1 4'
  ];
  function bellCrown(c,q) {
    c.save();c.translate(0,(1-q)*16);
    paint(c,crownBase,brass(c,82),ink,1.15);
    paint(c,'M-29 -84Q-19 -90 -11 -86 M-20 -100Q-14 -99 -12 -94 M-3 -89L0 -101L3 -89 M11 -86Q19 -90 29 -84 M12 -94Q14 -99 20 -100',null,'#835d7a',1);
    paint(c,'M-30 -83Q-16 -91 0 -86Q16 -91 30 -83 M-19 -82Q0 -87 19 -82',null,ivory,.8);
    poly(c,[0,-119,-3.7,-112.5,0,-106,3.7,-112.5],wine,champagne,.87);
    jewel(c,0,-89,3.2,wine);
    for(const side of [-1,1]) {
      jewel(c,side*33,-97,2.3,wine);
      poly(c,[side*39,-80,side*49,-88,side*43,-73],enamel(c,45),gold,.75);
    }
    c.restore();
  }
  function weight(c,x,y,length,heavy,beat) {
    const reach=y+length;
    for(let dy=0;dy<length;dy+=3.2) {
      c.beginPath();c.ellipse(x,y+dy,.68,1.8,dy%2?.28:-.28,0,TAU);
      c.strokeStyle=dy%2?'#855f73':'#d5b783';c.lineWidth=.59;c.stroke();
    }
    axis(c,x,reach,0,()=>{
      const scale=heavy?1:.78;c.scale(scale,scale);
      paint(c,'M0 0 L3 4 L2 7 Q8 11 7 17 L4 21 L0 28 L-4 21 L-7 17 Q-8 11 -2 7 L-3 4Z',
        brass(c,19),ink,.85);
      paint(c,'M0 7L4 12L4 18L0 23L-4 18L-4 12Z',enamel(c,10),gold,.6);
      paint(c,'M0 9L0 21',null,champagne,.67);
      sparkle(c,-3,11,1.4+beat,beat*.7);
    });
  }
  function astronomy(c,t,s) {
    const q=s.open;
    c.save();c.scale(.46+.54*phase(q,.02,.8),.68+.32*q);
    const drift=3.2*Math.sin(t*2.7), reveal=phase(q,.18,.85);
    c.save();c.globalAlpha*=reveal;
    weight(c,-76,29,(40+drift)*reveal,true,s.beat);
    weight(c,76,29,(51-drift)*reveal,false,s.beat);
    axis(c,0,57,.10*Math.sin(t*2.7),()=>{
      paint(c,'M-1.3 2 L-.8 50 L-4 55 L0 67L4 55L.8 50L1.3 2Z',brass(c,40),ink,.8);
      jewel(c,0,55,3.4,wine);
    });c.restore();
    for(const sign of [-1,1]) {
      c.save();c.scale(sign,1);
      paint(c,'M53 -65 C67 -63 76 -55 80 -46 L88 -55 L85 -38 Q93 -19 85 0 L82 24 L85 33 L77 40 L69 31 L72 23 L74 8 Q87 -18 76 -36 Q71 -51 51 -56Z',
        enamel(c,90),ink,1.2);
      paint(c,'M52 -61 Q74 -56 79 -39 M82 -31Q88 -15 80 0 L77 23 M74 28L77 34L81 29',
        null,champagne,.85);
      // Open tracery between the bell uprights and the spun outer brass case.
      paint(c,'M78 -46 Q88 -45 92 -55 L93 -33 Q90 -19 92 -4 Q93 4 97 9 L91 5 L85 14 L85 1 Q90 -11 87 -23 Q85 -33 78 -38Z',
        brass(c,84),ink,.83);
      paint(c,'M84 -41Q88 -40 90 -46L89 -31Q88 -34 84 -37Z M88 -8L90 -15L90 -4L88 0Z',enamel(c,35),ink,.48);
      paint(c,'M90 -49L92 -59L94 -50L93 -45Z',enamel(c,46),gold,.63);
      arc(c,4,0,TAU,champagne,.65,78,29);disc(c,78,29,1.5,wine);
      jewel(c,77,29,3,wine);
      c.restore();
    }
    bellCrown(c,q);
    ring(c,79.8,7.5,brass(c,80),ink);ring(c,72.1,1.9,enamel(c,70),ink);
    arc(c,78.9,3.13,5.13,ivory,.87);
    c.save();c.rotate(.07*t);
    for(let j=0;j<24;j++) axis(c,0,0,j*TAU/24,()=>{
      if(j%2===0) {
        paint(c,'M-3 -76 L0 -79.3 L3 -76 L0 -72.9Z',j%6===0?wine:'#996786',ink,.45);
        disc(c,-.5,-76.8,.65,ivory);
      } else paint(c,'M-4 -75.7Q0 -77.8 4 -75.7',null,'#82536c',.7);
    });c.restore();
    // Armillary bands rotate around different axes. Transparent glazing leaves the rider legible.
    const sky=c.createRadialGradient(-18,-29,0,0,0,69);sky.addColorStop(0,'rgba(78,47,111,.14)');
    sky.addColorStop(.73,'rgba(89,52,115,.20)');sky.addColorStop(1,'rgba(67,41,95,.31)');
    disc(c,0,0,69.5,sky);
    c.save();c.rotate(-.37+t*.14);
    tickRing(c,68,1.8,120,'#977794',.47);tickRing(c,68,4.9,12,ink,.77);c.restore();
    c.save();c.rotate(.41+.15*Math.sin(t*.62));c.scale(1,.55+.09*Math.sin(t*.71));
    ring(c,68,10.5,brass(c,67),ink);
    arc(c,58.7,0,TAU,ivory,.55);
    for(let i=0;i<12;i++)axis(c,0,0,i*TAU/12+t*.17,()=>{
      c.save();c.translate(0,-63);c.scale(.86,.95);paint(c,constellations[i%constellations.length],null,ink,.84);c.restore();
      axis(c,0,0,TAU/24,()=>jewel(c,0,-63,.96,i%3===0?ice:wine));
    });
    c.restore();
    c.save();c.rotate(-.67-.11*Math.sin(t*.88));c.scale(1,.44+.06*Math.cos(t*.75));
    arc(c,66,0,TAU,ink,3.0);arc(c,66,0,TAU,'#c29cb5',1.43);c.restore();
    c.save();c.rotate(t*.10);
    for(let k=0;k<17;k++) {
      const angle=k*2.39996,dist=16+((k*19)%45);
      const x=dist*Math.cos(angle),y=dist*Math.sin(angle);
      disc(c,x,y,k%4===0?1.0:.57,k%4===0?champagne:'#cbb0c3');
      if(k%5===0)sparkle(c,x,y,1.8,.81);
    }c.restore();
    c.save();c.rotate(-.14*t);
    for(let j=0;j<5;j++) axis(c,0,0,j*TAU/5,()=>{
      paint(c,'M-8 -40L-4 -43L1 -42L4 -47L11 -45',null,'rgba(163,121,160,.70)',.47);
      disc(c,-4,-43,.8,champagne);disc(c,4,-47,.65,ivory);
    });c.restore();
    c.save();c.rotate(1.0-.16*t);
    paint(c,'M0 -67L2.5 -57L1.1 -12L5 -5L7 -1L2.4 0L1.1 17L-1.1 17L-2.4 0L-7 -1L-5 -5L-1.1 -12L-2.5 -57Z',
      brass(c,60),ink,.72);c.restore();
    jewel(c,0,0,5,wine);sparkle(c,22,-103,2+s.beat*3,.20+.65*s.beat);
    c.restore();
  }

  const renderers={v02:escapement,v03:slipstream,v04:reverseClock,v05:prism,v06:astronomy};
  window.drawEditionDial=function(c,id,t,stage) {
    const draw=renderers[String(id).toLowerCase().slice(0,3)];
    const open=clamp(stage.open??1);
    if(!draw || open<=0 || !(stage.r>0))return;
    const s={open,energy:clamp(stage.energy??0),beat:clamp(stage.beat??0),
      depth:Math.max(-1,Math.min(1,stage.depth??0))};
    c.save();c.translate(stage.x,stage.y);c.scale(stage.r/100,stage.r/100);
    c.lineJoin='round';c.lineCap='round';
    c.globalAlpha*=phase(open,0,.15)*(.88+.1*s.energy);
    draw(c,t,s);c.restore();
  };
})();

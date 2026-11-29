// Three fixed axes share one angular displacement. Pitch circles are tangent;
// the wider ornamental bezels overlap and alternate in front at their crossings.
(() => {
  const palettes={
    crown:["#56355e","#ae7747","#fff0bb","#f2e1eb"],
    scripture:["#3f4469","#688ba7","#ebf9fe","#e4eaf5"],
    rose:["#633650","#c08a82","#fff0d5","#f2dfe6"],
    lunar:["#3e4667","#8c94ac","#f9ead2","#e5e7f0"],
    stitch:["#63405e","#b98245","#fff0b9","#eee1e6"],
    orrery:["#493760","#9988b2","#d1eff6","#e8e0f2"]
  };
  const smallMarks={crown:"sun",scripture:"diamond",rose:"star",lunar:"sun",stitch:"diamond",orrery:"star"};
  const pi=Math.PI, half=pi/2;
  function shape(c,data,edge,width,fill){
    const path=new Path2D(data);
    if(fill){c.fillStyle=fill;c.fill(path);}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(path);}
  }
  function disk(c,r,color){
    c.beginPath();c.arc(0,0,r,0,2*pi);c.fillStyle=color;c.fill();
  }
  function inscription(c,h,r,spin,ink,foil){
    h.at(c,0,0,spin,()=>{
      const count=r>40?18:12;
      for(let i=0;i<count;i++){
        const a=i*h.tau/count;
        if(i%3===0)h.facets(c,...h.polar(r-4.5,a),2.0,ink,foil);
        else h.line(c,[h.polar(r-5.6,a),h.polar(r-2.9,a)],ink,.95);
      }
    });
  }
  function emblem(c,h,id,r,spin,colors,minor){
    const [ink,metal,ivory]=colors;
    if(minor){
      h.at(c,0,0,spin,()=>{
        for(let j=0;j<3;j++)h.ring(c,r*.59,metal,1.35,j*h.tau/3,.67);
        h.triangle(c,r*.53,-half,ink,1.3);
      });
      h.mark(c,smallMarks[id],0,0,r*.22,-.12,ink,ivory);
      return;
    }
    h.at(c,0,0,spin,()=>{
      if(id==="rose"||id==="stitch"){
        for(let j=0;j<6;j++)h.at(c,0,0,j*h.tau/6,()=>{
          if(id==="rose")shape(c,"M0 -4Q-10 -13 -3 -23L0 -29L3 -23Q10 -13 0 -4Z",ink,1.4,j%2?"#ebc3c8":"#d6bbcf");
          else shape(c,"M-3 -4Q-16 -15 -4 -27Q2 -29 5 -24Q10 -14 -3 -4Z M-10 -17Q-2 -19 5 -24",metal,1.65,null);
        });
      }else if(id==="lunar"||id==="orrery"){
        for(let j=0;j<6;j++){
          const a=-half+j*h.tau/6,pt=h.polar(r*.54,a);
          if(id==="lunar")h.mark(c,j%3?"moon":"diamond",...pt,3.8,a+half,metal,ivory);
          else h.mark(c,"star",...pt,j%2?2.7:4,a,ink,ivory);
        }
      }else{
        h.triangle(c,r*.62,-half,metal,1.55);
        h.triangle(c,r*.62,half,ink,1.55);
        for(let i=0;i<6;i++)h.facets(c,...h.polar(r*.61,i*pi/3-half),2.9,ink,ivory);
      }
    });
    disk(c,r*.265,colors[3]);
    h.ring(c,r*.265,ink,1.35);
    if(id==="crown")shape(c,"M-9 -4L-5 0 0 -6 5 0 9 -4 7 4 -7 4Z M-6 6H6",ink,1.45,ivory);
    else if(id==="orrery"||id==="lunar")h.mark(c,id==="orrery"?"saturn":"moon",0,0,r*.21,-.20,ink,ivory);
    else h.facets(c,0,0,r*.155,ink,ivory);
  }
  function dial(c,h,id,axis,r,spin,open,colors,minor) {
    if(open<=0)return;
    const [ink,metal,ivory,wash]=colors;
    h.at(c,...axis,0,()=>{
      c.scale(open,open);
      disk(c,r-1,wash+"ce");
      h.ring(c,r,ink,minor?2.5:3.8);
      h.ring(c,r-.8,ivory,1);
      h.ring(c,r-7,metal,1.45);
      h.ring(c,r*.70,ink,1.45);
      inscription(c,h,r,spin,ink,ivory);
      h.at(c,0,0,spin,()=>{
        const count=minor?3:6;
        for(let i=0;i<count;i++){
          const a=i*h.tau/count,rad=r-10.5;
          h.ring(c,rad,metal,1.55,a,.30);
          h.facets(c,...h.polar(rad,a+.33),1.8,ink,ivory);
        }
      });
      emblem(c,h,id,r,spin,colors,minor);
    });
  }
  function crossing(a,r,b,s,side) {
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d<=Math.abs(r-s)||d>=r+s)return null;
    const along=(r*r-s*s+d*d)/(2*d);
    const across=side*Math.sqrt(Math.max(0,r*r-along*along));
    return [a[0]+(dx*along-dy*across)/d,a[1]+(dy*along+dx*across)/d];
  }
  function aboveAt(c,point,r,draw){
    if(!point)return;
    c.save();c.beginPath();c.arc(...point,r,0,2*pi);c.clip();draw();c.restore();
  }
  window.drawInterlockSystem=(c,t,h,item,drawMain)=>{
    const {pitch,mid,small,bearing,hand,outer}=item.train;
    const centers=[[0,0]],mediumPitch=mid-8,smallPitch=small-6;
    const middle=h.polar(pitch+mediumPitch,bearing);
    const delta=h.polar(mediumPitch+smallPitch,bearing+hand*1.68);
    centers.push(middle,[middle[0]+delta[0],middle[1]+delta[1]]);
    const colors=palettes[item.id], [ink,metal,ivory]=colors;
    const release=h.phase(t,.22,.85),move=Math.max(0,t-.22);
    const spin=hand*(.40*release+.165*move*move/(move+.35));
    const midSpin=-spin*pitch/mediumPitch, smallSpin=spin*pitch/smallPitch;
    const midOpen=h.phase(t,.37,.57),smallOpen=h.phase(t,.59,.48);
    const backOpen=h.phase(t,.67,.52),backRadius=small-2;
    const back=h.polar(pitch+backRadius-6,bearing+pi+.17);
    // A counterweight seal is behind the main engraving. The near pair seats last.
    dial(c,h,item.id,back,backRadius,-spin*pitch/(backRadius-6),backOpen,colors,true);
    for(let i=0;i<6;i++){
      const a=i*pi/3+spin;
      h.ring(c,pitch,metal,1.3,a,pi/3*release);
      h.ring(c,pitch-3,ink,.85,a+.04,.55*release);
      if(release)h.at(c,0,0,a,()=>{
        h.line(c,[[pitch-1.8,-6],[pitch-5.4,0],[pitch-1.8,6]],metal,1.4);
        h.facets(c,pitch-5.2,0,2,ink,ivory);
      });
    }
    drawMain();
    const drawSmall=()=>dial(c,h,item.id,centers[2],small,smallSpin,smallOpen,colors,true);
    drawSmall();
    dial(c,h,item.id,middle,mid,midSpin,midOpen,colors,false);
    // At one junction the small bezel comes forward. Its opposite junction
    // remains beneath the medium bezel. A short bridge does the same for the main ring.
    aboveAt(c,crossing(middle,mid*midOpen,centers[2],small*smallOpen,hand),5,drawSmall);
    aboveAt(c,crossing(centers[0],outer,middle,mid*midOpen,-hand),6,drawMain);
  };
})();

// Both plates are drawn in the character reveal's coordinate system.
(() => {
  const PI = Math.PI;
  const sixth = PI / 3;
  const up = -PI / 2;
  const roseInk = "#583252", roseGold = "#ad7743", cream = "#fff0cf";
  const midnight = "#354362", silver = "#a3b8ce", pearl = "#eff7ff";

  function inkPath(c, drawing, fill, stroke, width = 1) {
    const path = new Path2D(drawing);
    if (fill) {
      c.fillStyle = fill;
      c.fill(path);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(path);
    }
  }

  function washed(c, strength, draw) {
    if (strength <= 0) return;
    c.save();
    c.globalAlpha *= strength;
    draw();
    c.restore();
  }

  // Each half of a sweep starts at its own metal joint.
  function dividedBand(c, h, radius, width, color, sweep, start, divisions) {
    if (sweep <= 0) return;
    const sector = h.tau / divisions;
    for (let i = 0; i < divisions; i++)
      h.ring(c, radius, color, width, start + i * sector, sweep * sector);
  }

  function rose(c, t, h) {
    const grow = h.phase(t, 0, .63);
    if (!grow) return;
    c.save();
    const scale = .58 + .42 * grow;
    c.scale(scale, scale);

    // Six leaded lancets bloom outward from the nave. The star crosses above them.
    for (let i = 0; i < 6; i++) {
      const open = h.phase(t, .22 + (i % 3) * .077, .53);
      if (!open) continue;
      h.at(c, 0, 0, i * sixth, () => {
        c.save();
        c.scale(.58 + .42 * open, .35 + .65 * open);
        washed(c, open, () => {
          inkPath(c, "M0 -25 C-9 -35 -33 -48 -40 -66 Q-24 -66 -19 -80 Q-15 -90 0 -98 Q15 -90 19 -80 Q24 -66 40 -66 C33 -48 9 -35 0 -25Z",
            i % 2 ? "#d5bedb89" : "#dfabc18c", "#996681", 1.35);
          inkPath(c, "M0 -30 Q-4 -53 -20 -64 Q-11 -63 -9 -75 Q-8 -82 0 -87 Q8 -82 9 -75 Q11 -63 20 -64 Q4 -53 0 -30Z",
            i % 2 ? "#d1e1eeaf" : "#f3d2c3ab", "#997588", 1);
          inkPath(c, "M0 -38 L0 -83 M-27 -64 Q-16 -56 -9 -48 M27 -64 Q16 -56 9 -48",
            null, "#f9f1de", 1.35);
          h.facets(c, 0, -89, 2.4, roseInk, cream);
        });
        c.restore();
      });
    }

    const trace = h.phase(t, .09, .72);
    const pin = up + .16 * (1 - trace);
    dividedBand(c, h, 177, 5, roseInk, trace, pin, 6);
    dividedBand(c, h, 177, 2.5, "#e0b39e", trace, pin, 6);
    dividedBand(c, h, 166, 2.1, roseGold, trace, pin - .13, 6);
    dividedBand(c, h, 105, 2.4, roseInk, h.phase(t, .19, .51), up, 6);
    dividedBand(c, h, 100, 1, "#b78f91", h.phase(t, .31, .46), up, 6);

    // The dark quatrefoil cuts and seed pearls divide the outer inscription into six bands.
    const etch = h.phase(t, .59, .44);
    for (let i = 0; i < 6; i++) {
      const angle = up + (i + .5) * sixth;
      h.at(c, 0, 0, angle - up, () => {
        washed(c, etch, () => {
          inkPath(c, "M-45 -154 Q-23 -161 -4 -157 M45 -154 Q23 -161 4 -157",
            null, roseGold, 1.3);
          for (const side of [-1, 1]) {
            c.save();
            c.scale(side, 1);
            inkPath(c, "M6 -157 Q12 -169 25 -169 Q22 -158 6 -157Z M20 -159 Q27 -153 39 -157 Q30 -162 20 -159Z",
              "#c19ba699", "#966c77", 1.05);
            c.restore();
          }
          h.facets(c, 0, -159, 3.1, roseGold, cream);
        });
      });
      for (let j = 0; j < 5; j++) {
        const a = angle + (j-2)*.085;
        const [x,y] = h.polar(171.4, a);
        washed(c, h.phase(t, .53 + (j+i%3)*.028, .28), () => {
          h.rune(c, i*3+j, x, y, 3.5, a+PI/2, roseInk);
        });
      }
    }

    // Alternate facets belong to different equilateral triangles. A slim highlight
    // on each rail leaves its line continuous through the glass.
    for (let i = 0; i < 6; i++) {
      const lit = h.phase(t, .41 + (i % 2)*.15, .42);
      h.at(c, 0, 0, i*sixth, () => washed(c, lit, () => {
        inkPath(c, "M0 -199 L-47 -115 Q-21 -132 0 -141 Q21 -132 47 -115Z",
          i % 2 ? "#ecc5d64c" : "#d3cee251", null);
      }));
    }
    for (let i = 0; i < 2; i++) {
      const draw = h.phase(t, .03 + i*.21, .72);
      const a = up + i*sixth;
      h.triangle(c, 204, a, roseInk, 5.4, draw);
      h.triangle(c, 204, a, i ? "#e0acb9" : "#e6c18b", 2.55, draw);
      h.triangle(c, 196, a, i ? "#bd8098" : roseGold, 1.05, draw);
    }

    // Small seed-shaped finials echo Rhea's crown. Two of the spaces BETWEEN
    // the star points hold little independent four-petal seals.
    const settle = h.phase(t, .73, .53);
    for (let i = 0; i < 6; i++) {
      h.at(c, 0, 0, i*sixth, () => washed(c, settle, () => {
        inkPath(c, "M0 -204 Q-8 -194 0 -186 Q8 -194 0 -204Z", "#d1a0b3", roseInk, 1.25);
        h.facets(c, 0, -194.5, 2.5, roseGold, cream);
        h.mark(c, "diamond", 0, -119, 4, 0, roseInk, cream);
      }));
    }
    if(!h.linked)for (const [i, a] of [up + sixth/2, up + PI + sixth/2].entries()) {
      const open = h.phase(t, .70 + i*.09, .46);
      if (!open) continue;
      const [x,y] = h.polar(183+21*open, a);
      h.at(c, x, y, 0, () => {
        c.scale(open,open);
        c.fillStyle = "#eee0ea";
        c.beginPath(); c.arc(0,0,16,0,h.tau); c.fill();
        h.ring(c, 16.5, roseInk, 2.2); h.ring(c, 13.2, roseGold, .9);
        h.at(c, 0, 0, .13*t*(i ? -1 : 1), () => {
          for (let k = 0; k < 4; k++)
            h.at(c, 0, 0, k*PI/2, () => inkPath(c, "M0 -.6 Q-6 -5 0 -10 Q6 -5 0 -.6Z",
              "#cf9cb4ad", roseInk, .9));
        });
        h.facets(c, 0, 0, 2.2, roseInk, cream);
      });
    }
    const center = h.phase(t,.47,.45);
    washed(c, center, () => {
      h.ring(c,20,roseInk,2.3); h.ring(c,16,roseGold,1);
      for (let i=0;i<6;i++) {
        h.at(c,0,0,i*sixth,()=>inkPath(c,"M0 -2 Q-5 -8 0 -14 Q5 -8 0 -2Z","#cf91aaa8",roseInk,.85));
      }
      h.facets(c,0,0,3.5,roseInk,cream);
    });
    c.restore();
  }

  // Deliberately small embossed phases, engraved in the silver annulus.
  function phaseCoin(c, h, index, r) {
    h.ring(c, r + 1.9, "#647792", .85);
    c.beginPath(); c.arc(0,0,r,0,h.tau);
    c.fillStyle = "#71839e"; c.fill();
    if (index === 0) return;
    const reach = index < 4 ? 1 : -1;
    c.save(); c.scale(reach,1);
    c.beginPath(); c.arc(0,0,r,-PI/2,PI/2);
    const phase = index < 4 ? index : 6-index;
    const terminator = [0, .49, -.27, -.91][phase] * r;
    c.bezierCurveTo(1.32*terminator,r,1.32*terminator,-r,0,-r);
    c.fillStyle = "#f7efdf"; c.fill();
    c.restore();
  }

  function lunar(c, t, h) {
    const grow = h.phase(t, 0, .66);
    if (!grow) return;
    c.save();
    const scale = .73 + .27*grow;
    c.scale(scale,scale);
    const twist = up + .55*sixth;

    // Three sweeps lap one another, like engraved brass closing around an enamel disc.
    const brass = h.phase(t,.06,.68);
    dividedBand(c,h,178,6,midnight,brass,up,3);
    dividedBand(c,h,178,3.2,silver,brass,up,3);
    dividedBand(c,h,161,2.3,"#7788a4",h.phase(t,.16,.61),up+sixth,3);
    dividedBand(c,h,154,1.15,"#958198",h.phase(t,.19,.64),up,3);
    const ringTravel = h.phase(t,.35,.73);
    const drift = -.16*(1-ringTravel) + .043*t;
    for (let i=0;i<72;i++) {
      const f = h.phase(t, .31 + (i%24)*.012, .34);
      if (!f) continue;
      const a = i*h.tau/72 + drift;
      const length = i%6===0 ? 8.5 : i%3===0 ? 5 : 2.9;
      h.line(c,[h.polar(174,a),h.polar(174-length*f,a)],i%6===0?midnight:"#8393a9",i%6===0?1.7:.9);
    }

    // Arcs within the central hexagon are etched astrological construction lines.
    // Their radii stay below the hexagon's incircle, well away from the six points.
    const dial = h.phase(t,.16,.71);
    dividedBand(c,h,94,2.3,"#65728e",dial,twist,2);
    dividedBand(c,h,88,1,"#b1a49f",dial,twist+PI/6,6);
    for (let i=0;i<6;i++) {
      const u = h.phase(t,.34 + (i%3)*.045,.55);
      h.at(c,0,0,twist-up + i*sixth,()=>washed(c,u,()=>{
        inkPath(c,"M0 -89 Q-8 -63 -29 -50 Q-15 -51 0 -68 Q15 -51 29 -50 Q8 -63 0 -89Z",
          "#b7cde14c","#8899ae",1.15);
        inkPath(c,"M0 -51 V-34 M-4 -47 L0 -51 4 -47",null,"#b7a087",1.2);
      }));
    }

    // The two opposite triangles move into phase only once. Each is traced from
    // three starts, so the six ends remain equally legible throughout the reveal.
    for (let i=0;i<2;i++) {
      const draw = h.phase(t, .02+i*.15, .71);
      if (!draw) continue;
      const settle = h.phase(t,.06+i*.15,.69);
      const a = twist + i*sixth + (i ? .30 : -.30)*(1-settle);
      h.at(c,0,0,a-up,()=>{
        for (let edge=0;edge<3;edge++) {
          const a0 = up + edge * 2*sixth, a1 = a0 + 2*sixth;
          for (const [r, color, w] of [[203,midnight,5.8],[203,i?"#c6b6d5":silver,2.85],[195,i?"#a38da7":"#7993ad",1.1]]) {
            const corners = [h.polar(r,a0),h.polar(r,a1)];
            h.line(c,corners,color,w,false,null,draw);
          }
        }
      });
    }

    // Six thumb-sized inlays in the gutters, each with a different lunar phase.
    for (let i=0;i<6;i++) {
      const u = h.phase(t,.62+i*.041,.42);
      if (!u) continue;
      const a=twist+(i+.5)*sixth;
      const [x,y]=h.polar(151,a);
      h.at(c,x,y,0,()=>{
        c.scale(u,u); phaseCoin(c,h,i,6.8);
      });
      const [vx,vy]=h.polar(198,a-sixth/2);
      h.at(c,vx,vy,a+PI/2-sixth/2,()=>{
        inkPath(c,"M0 -8 L4.7 1 0 9 -4.7 1Z",pearl,midnight,1.4);
        inkPath(c,"M0 -5 V5",null,"#849ab6",.9);
      });
      for (let j=-2;j<=2;j++) {
        const b=a+j*.12;
        const [rx,ry]=h.polar(138,b);
        washed(c,u,()=>h.rune(c,i+j+9,rx,ry,3.8,b+PI/2,"#75839b"));
      }
    }
    // A paired miniature altar is the only place a solar or lunar disk is the subject.
    if(!h.linked)for (const [i,angle] of [twist+1.5*sixth,twist+4.5*sixth].entries()) {
      const open=h.phase(t,.76+i*.10,.46);
      if (!open) continue;
      const from=h.polar(179,angle), to=h.polar(211*open+179*(1-open),angle);
      h.line(c,[from,to],midnight,2.35);
      h.at(c,to[0],to[1],0,()=>{
        c.scale(open,open);
        c.beginPath(); c.arc(0,0,18,0,h.tau); c.fillStyle="#e4e9f1";c.fill();
        h.ring(c,18,midnight,2.35);h.ring(c,14.6,"#a2a1ae",1);
        h.mark(c,i?"sun":"moon",0,0,9.1,0,midnight,i?"#e3c898":pearl);
        for (let j=0;j<4;j++) {
          const b = j*PI/2 + .25*t*(i?1:-1);
          const [x,y]=h.polar(12.7,b);
          h.facets(c,x,y,1.3,midnight,pearl);
        }
      });
    }
    washed(c,h.phase(t,.62,.43),()=>{
      h.ring(c,25,midnight,2.1);h.ring(c,21,silver,1.1);
      h.triangle(c,16,twist,midnight,1.35);
      h.triangle(c,16,twist+sixth,"#897f98",1.35);
      h.facets(c,0,0,3.6,midnight,pearl);
    });
    c.restore();
  }

  window.luluHexMiddle = {rose,lunar};
})();

// Two engraved hexagrams. Local coordinates keep the character and its camera independent.
(() => {
  const TAU = 2 * Math.PI;
  const SIXTH = TAU / 6;
  const TOP = -Math.PI / 2;
  const plum = "#55314f";
  const brass = "#a36a35";
  const gold = "#edbf7e";
  const ivory = "#fff3d3";
  const night = "#49345f";
  const violet = "#87679f";
  const silver = "#e5dcfb";
  const blue = "#9fd8e8";
  const mix = (a, b, u) => [a[0] + (b[0]-a[0])*u, a[1] + (b[1]-a[1])*u];

  function ornament(c, path, fill, stroke, width) {
    const form = new Path2D(path);
    if (fill) {
      c.fillStyle = fill;
      c.fill(form);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(form);
    }
  }

  function thread(c, h, start, end, first, stop, bright) {
    if (stop <= first) return;
    const points = [mix(start, end, first), mix(start, end, stop)];
    h.line(c, points, plum, 7.8);
    h.line(c, points, bright ? "#e4b66e" : "#b388ad", 5.2);
    h.line(c, points, bright ? ivory : "#f2d9e7", 1.65);
  }

  function silkStar(c, t, h) {
    const points = Array.from({length:6}, (_, i) => h.polar(202, TOP + i*SIXTH));
    const draw = i => h.phase(t, .06 + (i%2)*.15 + Math.floor(i/2)*.07, .74);

    // Gold and mauve close in opposite directions. One gold crossing on each
    // edge is sewn over the mauve, leaving the next crossing underneath it.
    for (const parity of [0,1]) {
      const step = parity === 0 ? 2 : 4;
      for (let i=parity; i<6; i+=2)
        thread(c, h, points[i], points[(i+step)%6], 0, draw(i), parity===0);
    }
    for (let i=0; i<6; i+=2)
      thread(c, h, points[i], points[(i+2)%6], .30, Math.min(draw(i),.367), true);

    for (let i=0; i<6; i++) {
      const advance = draw(i);
      if (advance>0 && advance<1) {
        const j = (i + (i%2===0 ? 2 : 4))%6;
        const [x,y] = mix(points[i], points[j], advance);
        h.mark(c,"star",x,y,5.4,0,brass,ivory);
      }
    }
  }

  function lily(c, open) {
    c.scale(open, open);
    ornament(c, "M0 -14 Q-7 -7 0 1 Q7 -7 0 -14Z", "#e5ba81", plum, 1.15);
    ornament(c, "M0 6 C-12 2 -11 -9 -5 -6 Q-3 -5 -3 -2 M0 6 C12 2 11 -9 5 -6 Q3 -5 3 -2 M-3 7 H3 M0 6 V11",
             null, brass, 1.45);
    ornament(c, "M0 -11 V2", null, ivory, .8);
  }

  function stitch(c,t,h) {
    const rim = h.phase(t,.10,.78);
    const details = h.phase(t,.44,.64);
    const rotation = -.15*(1-rim) + .018*t;
    const gilded = h.phase(t,.67,.51);

    // Six pairs of opposed sweeps make the borders feel stitched together.
    for (let i=0; i<6; i++) {
      const a = TOP + i*SIXTH;
      const joined = h.phase(t,.17+(i%3)*.048,.73);
      h.ring(c,219,plum,2.8,a,SIXTH*rim);
      h.ring(c,215,gold,1.65,a+SIXTH*(1-rim),SIXTH*rim);
      h.ring(c,201.5,brass,1.4,a,SIXTH*joined);
      h.ring(c,181,plum,2.45,a+SIXTH*(1-joined),SIXTH*joined);
      h.ring(c,176.7,"#c1a1bb",.95,a,SIXTH*joined);
    }
    h.at(c,0,0,rotation,()=>{
      for (let i=0; i<36; i++) {
        const a = TOP+(i+.5)*TAU/36;
        const [x,y] = h.polar(208.4,a);
        if (gilded>0) h.rune(c,5*i+1,x,y,3.65*gilded,a+Math.PI/2,brass);
      }
    });
    for (let i=0; i<12; i++) {
      const a = TOP+(i+.5)*Math.PI/6;
      h.at(c,0,0,a,()=>{
        c.globalAlpha *= details;
        ornament(c, "M184 -13 Q191 -8 196 0 Q191 8 184 13 Q190 0 184 -13Z",
                 "#e2becd77", brass, .9);
        ornament(c, "M188 -7 L192 0 188 7", null, ivory, 1.1);
      });
    }
    h.at(c,0,0,-.035*(1-details),()=>{
      // Knotted borders encircle the open centre. These remain subordinate to
      // the uninterrupted, straight star edges that cross in front of them.
      h.ring(c,96,"#8c627a",2,TOP,TAU*rim);
      h.ring(c,91,"#c69052",.95,TOP,TAU*rim);
      h.ring(c,62,brass,1.45,TOP,TAU*details);
      h.ring(c,58,"#bc97a5",.8,TOP,TAU*details);
      for (let i=0; i<6; i++) {
        const a = TOP+i*SIXTH;
        const [x,y] = h.polar(151,a);
        if (details>0) h.at(c,x,y,a+Math.PI/2,()=>lily(c,details));
        h.at(c,0,0,a,()=>{
          c.globalAlpha *= details;
          ornament(c, "M69 -22 Q75 -20 82 -6 Q75 2 67 3 M69 22 Q78 17 86 4",
                   null,"#a97793",1.2);
          ornament(c, "M13 0 Q26 -16 46 0 Q33 9 22 5 M20 0 Q27 -5 37 0",
                   "#edd9c844",brass,1.05);
        });
      }
      if(gilded>0) {
        h.triangle(c,17,TOP,plum,1.5,gilded);
        h.triangle(c,17,TOP+SIXTH,brass,1.5,gilded);
        h.facets(c,0,0,4.4*gilded,plum,gold);
      }
    });
    silkStar(c,t,h);

    // Six small vertex clasps, with two subsidiary signets set on the outer rim.
    for (let i=0; i<6; i++) {
      const a = TOP+i*SIXTH;
      const [x,y] = h.polar(202,a);
      const set = h.phase(t,.64+.048*(i%3),.36);
      if (set>0) h.at(c,x,y,a+Math.PI/2,()=>{
        c.scale(set,set);
        ornament(c,"M0 -6 L4 0 0 8 -4 0Z",i%2 ? "#c3aacb" : gold,plum,1.15);
        ornament(c,"M0 -4 V4",null,ivory,.85);
      });
    }
    if(!h.linked)for (const [index,a] of [-.14,Math.PI-.14].entries()) {
      const release = h.phase(t,.71+index*.13,.48);
      const [x,y] = h.polar(211,a);
      if (release>0) h.at(c,x,y,0,()=>{
        c.scale(release,release);
        c.beginPath();c.arc(0,0,15,0,TAU);
        c.fillStyle="#f8e7db";c.fill();
        h.ring(c,15,plum,2.1);h.ring(c,11.2,brass,.8);
        h.mark(c,index===0 ? "star" : "diamond",0,0,7.1,.08,plum,gold);
      });
    }
  }

  function facetStar(c,t,h) {
    const release = h.phase(t,.02,.76);
    const reverse = h.phase(t,.15,.68);
    const tilt = .19*(1-release) - .04;
    const weights=[release,reverse];
    for (let family=0; family<2; family++) {
      const reach=weights[family];
      if (reach<=0) continue;
      const angle = TOP+(family===0 ? tilt : SIXTH-.08*(1-reverse)-.04);
      const radius=205*(.42+.58*reach);
      c.save();
      c.globalAlpha *= reach;
      // A bevel along the actual triangles keeps both straight silhouettes legible.
      const points = Array.from({length:3},(_,i)=>h.polar(radius,angle+2*i*SIXTH));
      h.line(c,points,night,5.5,true,family===0?"#c8bae322":"#d5c6ef16");
      h.triangle(c,radius,angle,family===0 ? "#aa91c4" : blue,2.35);
      h.triangle(c,radius-6.5,angle,family===0 ? violet : "#7198b5",1.0);
      for(let i=0;i<3;i++){
        const a=angle+2*i*SIXTH;
        h.at(c,0,0,a,()=>{
          ornament(c,`M${radius-7} 0 L${radius-39} 12 L${radius-25} 0 L${radius-39} -12Z`,
                   family===0?"#a991c6aa":"#9cd6dfaa",night,1.05);
          ornament(c,`M${radius-10} 0 L${radius-29} 0`,null,silver,1.15);
        });
      }
      c.restore();
    }
  }

  function sandMark(c,t,h,sector) {
    const ignition=h.phase(t,.54+.045*sector,.49);
    if (!ignition) return;
    c.save();
    c.globalAlpha *= ignition;
    // Grain displacement is a function of time and chamber index, even on reverse seeks.
    for (let grain=0; grain<12; grain++) {
      const track=(grain*.618034+.20*t+sector*.113)%1;
      const r=126+38*track;
      const angle=TOP+sector*SIXTH+SIXTH/2+(track-.5)*.26
                  +.052*Math.sin(grain*4.78+track*5);
      const [x,y]=h.polar(r,angle);
      c.fillStyle=grain%3===0?"#896aac":"#8cbcc9";
      c.beginPath();c.arc(x,y,grain%4===0?1.35:.74,0,TAU);c.fill();
    }
    c.restore();
  }

  function orrery(c,t,h) {
    const inner=h.phase(t,.23,.66);
    const outer=h.phase(t,.41,.74);
    const engrave=h.phase(t,.59,.66);
    // Thin, open sectors separate the star from the concentric inscription belts.
    for (let i=0; i<6; i++) {
      const a=TOP+i*SIXTH-.04;
      const arc=h.phase(t,.34+.042*(i%3),.67);
      h.ring(c,217,night,3,a+SIXTH*(1-outer),SIXTH*outer);
      h.ring(c,213.2,silver,1.25,a,SIXTH*outer);
      h.ring(c,198,"#81719a",1.45,a,SIXTH*arc);
      h.ring(c,193,"#94acbd",.88,a+SIXTH*(1-arc),SIXTH*arc);
      h.ring(c,174,night,2.1,a,SIXTH*inner);
      h.ring(c,169,"#b09fc9",.95,a+SIXTH*(1-inner),SIXTH*inner);
      h.ring(c,92,"#87719f",1.4,a,SIXTH*inner);
      h.ring(c,85,"#9fadc4",.95,a+SIXTH*(1-inner),SIXTH*inner);
      sandMark(c,t,h,i);
    }
    if(inner>0) {
      const innerPoints = Array.from({length:6},(_,i)=>h.polar(65,TOP+i*SIXTH-.04));
      h.line(c,innerPoints,violet,1.7,true,null,inner);
      h.ring(c,33,night,1.5,TOP,TAU*engrave);
      h.ring(c,29.2,"#a8c7d3",.9,TOP,TAU*engrave);
      for(let i=0;i<6;i++){
        const a=TOP+i*SIXTH-.04;
        h.at(c,0,0,a,()=>{
          c.globalAlpha*=engrave;
          ornament(c,"M36 0 L41 -2.4 58 0 41 2.4Z","#bbafcb",violet,.8);
        });
      }
      h.triangle(c,21,TOP-.04,night,1.45,engrave);
      h.triangle(c,21,TOP+SIXTH-.04,violet,1.35,engrave);
    }
    for (let i=0; i<12; i++) {
      const a=TOP+(i+.5)*Math.PI/6-.04-.035*t;
      const [x,y]=h.polar(204.4,a);
      if (engrave>0) h.at(c,x,y,a+Math.PI/2,()=>{
        c.scale(engrave,engrave);
        ornament(c,"M-13 0 L-7 -4.8 H7 L13 0 7 4.8 H-7Z",
                 "#e7dfef99",violet,.92);
        h.rune(c,i+3,0,0,3.15,0,night);
      });
      for (const fine of [-1,1]) {
        const [px,py]=h.polar(205.3,a+fine*.108);
        if(engrave>0) h.rune(c,i+fine+2,px,py,2.8*engrave,a+Math.PI/2,night);
      }
    }
    facetStar(c,t,h);

    // Three small, pendant-like seals hang between the tips. The planet is a
    // single seal engraving; it has no connection to the primary star's size.
    const positions=[-.27,Math.PI+.25,Math.PI/2+.47];
    const symbols=["saturn","moon","star"];
    if(!h.linked)for (let i=0; i<positions.length; i++) {
      const activate=h.phase(t,.80+.11*i,.42);
      if (!activate) continue;
      const [x,y]=h.polar(210,positions[i]);
      h.at(c,x,y,0,()=>{
        c.scale(activate,activate);
        const r=i===0?20:14.5;
        c.beginPath();c.arc(0,0,r,0,TAU);
        c.fillStyle=i===0?"#e6def3":"#efe8fa";c.fill();
        h.ring(c,r,night,2.25);
        h.ring(c,r-3.3,violet,1);
        h.mark(c,symbols[i],0,0,r*.52,i===0 ? -.40 : -.09,night,i===0?gold:blue);
      });
    }
    for (let i=0; i<6; i++) {
      const a=TOP+i*SIXTH-.04;
      const [x,y]=h.polar(213.5,a);
      if(engrave>0) h.facets(c,x,y,2.8*engrave,night,i%2?blue:silver);
    }
  }

  window.luluHexLast={stitch,orrery};
})();

// Each design is drawn in seal coordinates. Frame time is seekable in the film and clean plates.
(() => {
  const tau = 2*Math.PI, sixth = tau/6, up = -Math.PI/2;
  const clamp = value => Math.max(0,Math.min(1,value));
  const polar = (r,a) => [r*Math.cos(a),r*Math.sin(a)];
  function phase(t,delay,duration) {
    const v=clamp((t-delay)/duration);
    return v*v*(3-2*v);
  }
  function at(c,x,y,angle,draw) {
    c.save();c.translate(x,y);c.rotate(angle);draw();c.restore();
  }
  function line(c,points,color,width=1,closed=false,fill=null,progress=1) {
    if(points.length<2||progress<=0)return;
    const pts=closed?[...points,points[0]]:points;
    let lengths=[],total=0;
    if(progress<1){
      for(let i=1;i<pts.length;i++){
        const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
        lengths.push(d);total+=d;
      }
    }
    let remaining=total*clamp(progress);
    c.beginPath();c.moveTo(...pts[0]);
    for(let i=1;i<pts.length;i++){
      if(progress<1 && remaining<lengths[i-1]){
        const f=remaining/(lengths[i-1]||1),a=pts[i-1],b=pts[i];
        c.lineTo(a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]));break;
      }
      c.lineTo(...pts[i]);
      if(progress<1)remaining-=lengths[i-1];
    }
    if(closed&&progress>=1)c.closePath();
    if(fill && progress>=1){c.fillStyle=fill;c.fill();}
    if(color&&width>0){c.lineWidth=width;c.strokeStyle=color;c.stroke();}
  }
  function ring(c,r,color,width=1,start=up,sweep=tau) {
    if(r<=0||Math.abs(sweep)<1e-5)return;
    c.beginPath();c.arc(0,0,r,start,start+sweep,sweep<0);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function triangle(c,r,angle,color,width,progress=1){
    line(c,[0,1,2].map(j=>polar(r,angle+j*tau/3)),color,width,true,null,progress);
  }
  function path(c,svg,stroke,width=1,fill=null) {
    const p=new Path2D(svg);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
  }
  function facets(c,x,y,r,ink,fill) {
    at(c,x,y,0,()=>{
      line(c,[[0,-r],[.61*r,0],[0,r],[-.61*r,0]],ink,1.2,true,fill);
      line(c,[[-.61*r,0],[0,-.5*r],[.18*r,.08*r],[0,r]],"#fff6ec",.85);
    });
  }
  const runePaths=[
    "M-1 5V-5L3 -2 M-1 1L2 -1","M-2 -5V5 M-2 -5L3 -1 -2 2","M-3 -4L2 0 -3 4 M2 0V-5",
    "M0 -5V5 M-3 -3L0 0 3 -3","M-2 5V-5L3 -2 -2 0 3 5","M-3 5V-5L3 1V-5",
    "M-2 -5V5L3 1 -2 -2","M-3 2L0 -5 3 2 M0 -5V5","M-3 -5L3 5 M3 -5L-3 5",
    "M-1 -5V5 M-1 -2L3 1","M-2 -5V4L3 0 M3 -5V0","M-2 -5L2 -1 -2 2 1 5"
  ];
  function rune(c,index,x,y,size,angle,color) {
    at(c,x,y,angle,()=>{
      c.scale(size/5,size/5);
      path(c,runePaths[((index%runePaths.length)+runePaths.length)%runePaths.length],color,1.15);
    });
  }
  function mark(c,kind,x,y,size,angle=0,ink="#54406e",highlight="#f4d992") {
    at(c,x,y,angle,()=>{
      c.scale(size/10,size/10);
      if(kind==="saturn"){
        c.rotate(-.4);
        c.beginPath();c.ellipse(0,0,10,3.1,0,Math.PI,tau);c.strokeStyle=ink;c.lineWidth=1.6;c.stroke();
        c.beginPath();c.arc(0,0,5.8,0,tau);c.fillStyle=highlight;c.fill();c.stroke();
        c.beginPath();c.ellipse(0,0,10,3.1,0,0,Math.PI);c.stroke();
      }else if(kind==="sun"){
        ring(c,4.1,ink,1.6);
        for(let j=0;j<8;j++)line(c,[polar(6.1,j*tau/8),polar(j%2?8.2:10,j*tau/8)],ink,1.3);
      }else if(kind==="moon"){
        path(c,"M3 -8C-6 -6 -5 4 3 6Q6 7 8 5C2 13 -11 7 -9 -2Q-7 -9 3 -8Z",ink,1.1,highlight);
      }else if(kind==="diamond")facets(c,0,0,8,ink,highlight);
      else path(c,"M0 -10Q1 -2 7 0Q1 1 0 10Q-2 1 -7 0Q-1 -2 0 -10Z",ink,1.1,highlight);
    });
  }
  const h={tau,polar,phase,at,line,ring,triangle,rune,mark,facets,linked:!!window.drawInterlockSystem};
  const numbers=["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];
  const romanLetters={I:["M0 -4V4 M-1 -4H1 M-1 4H1",3.4],V:["M-2.7 -4L0 4 2.7 -4",6.4],X:["M-2.7 -4L2.7 4 M2.7 -4L-2.7 4",6.9]};
  function roman(c,word,x,y,angle,scale,color){
    at(c,x,y,angle,()=>{
      c.scale(scale,scale);let width=0;
      for(const k of word)width+=romanLetters[k][1];
      c.translate(-width/2,0);
      for(const k of word){
        const [d,w]=romanLetters[k];c.translate(w/2,0);path(c,d,color,1.08);c.translate(w/2,0);
      }
    });
  }
  function crown(c,t) {
    const plum="#583866",gold="#d6a15a",cream="#fff0c3",orchid="#9c699c";
    const open=phase(t,0,.59),first=phase(t,.08,.76),second=phase(t,.21,.78);
    const angle=up-.13*(1-open)+.016*Math.sin(t*.65);
    // Three pairs of counter-running arcs assemble the frame from its cardinal anchors.
    for(let k=0;k<6;k++){
      const a=up+k*sixth, s=k%2?-1:1;
      const u=phase(t,k%2*.10,.63);
      ring(c,221,"#be93bb8a",5,a,s*(sixth/2)*u);
      ring(c,219,plum,2.2,a,sixth*u);
      ring(c,216,gold,1.6,a,sixth*u);
      ring(c,190,plum,2.65,a,-sixth*u);
      ring(c,187,cream,1.8,a,-sixth*u);
      ring(c,166,"#c7a2c874",8.2,a,sixth*u);
      ring(c,162,orchid,1.25,a,sixth*u);
    }
    for(let k=0;k<72;k++){
      const a=up+k*tau/72, show=phase(t,.29+(k%12)*.018,.27);
      if(!show)continue;
      line(c,[polar(216,a),polar(216-(k%6===0?9:k%3===0?6:2.9)*show,a)],k%6===0?plum:gold,k%3===0?1.5:.85);
    }
    const tall=phase(t,.35,.58);
    at(c,0,0,angle-up,()=>{
      for(let i=0;i<6;i++){
        const a=i*sixth;
        at(c,0,0,a,()=>{
          c.save();c.globalAlpha*=tall;
          // Fine two-sided foliate engravings are tucked in the open sector beside each point.
          path(c,"M17 -152Q28 -145 52 -147Q75 -145 82 -129 M26 -149Q35 -161 49 -155Q42 -150 32 -151 M51 -147Q65 -157 72 -151Q64 -147 57 -147 M65 -143Q72 -133 81 -132",gold,1.5);
          path(c,"M-19 -152Q-31 -145 -49 -147Q-62 -148 -75 -139 M-31 -149Q-43 -160 -49 -154",orchid,1.05);
          path(c,"M0 -195L-11 -163 0 -172 11 -163Z",gold,1.15,"#dfacc048");
          c.restore();
        });
      }
      for(const [a,p,inside] of [[up,first,gold],[up+Math.PI,second,"#e8b8bb"]]){
        triangle(c,201,a,plum,7.8,p);
        triangle(c,201,a,inside,4.65,p);
        triangle(c,201,a,cream,1.24,p);
        triangle(c,190,a,orchid,1.18,p);
      }
      for(let j=0;j<6;j++){
        const a=up+j*sixth,[x,y]=polar(201,a);
        const u=phase(t,.63+.055*(j%3),.34);
        if(u)at(c,x,y,a-up,()=>facets(c,0,0,6.6*u,plum,cream));
      }
    });
    ring(c,87,orchid,1.55,up,tau*second);
    ring(c,82,gold,1.05,up,-tau*second);
    if(tall){
      c.save();c.globalAlpha*=tall;
      for(let j=0;j<12;j++){
        const a=up+(j+.5)*tau/12;
        roman(c,numbers[j],...polar(202,a),a+Math.PI/2,1.16,plum);
      }
      for(let j=0;j<30;j++){
        const a=up+j*tau/30+.034*t;
        if(j%5===0)mark(c,"star",...polar(174,a),3.9,0,orchid,cream);
        else rune(c,j,...polar(174,a),3.9,a-up,plum);
      }
      if(!h.linked)for(let j=0;j<3;j++){
        const a=up+j*tau/3, [x,y]=polar(219,a);
        at(c,x,y,0,()=>{
          c.beginPath();c.arc(0,0,12.3,0,tau);c.fillStyle="#f5e5e9";c.fill();
          ring(c,12.3,plum,2);ring(c,9.8,gold,1);
          if(j===0)path(c,"M-7 -3L-4 0 0 -5 4 0 7 -3 5 3 -5 3Z M-5 5H5",plum,1.25,cream);
          else mark(c,j===1?"sun":"star",0,0,6.9,0,plum,cream);
        });
      }
      c.restore();
    }
    const heart=phase(t,.65,.55);
    if(heart)at(c,0,0,0,()=>{
      c.scale(heart,heart);
      ring(c,34,orchid,1.55);ring(c,28,gold,1.1);
      for(let j=0;j<6;j++)at(c,0,0,j*sixth,()=>path(c,"M0 -24Q7 -12 0 -5Q-7 -12 0 -24Z",orchid,1.1,"#deb8d675"));
      facets(c,0,0,8,plum,cream);
    });
  }
  function scripture(c,t) {
    const ink="#40395e",slate="#527a99",silver="#e9f6ff", blue="#8fb9cf";
    const angle=up+Math.PI/6, quill=phase(t,.035,.83),returning=phase(t,.28,.88);
    const turn=.34*(1-phase(t,0,.91))+.029*t;
    for(let j=0;j<3;j++){
      const a=up+j*tau/3;
      for(const [r,w,col,delay,direction] of [[222,3.2,ink,0,1],[218,1.3,blue,.05,1],[196,3.3,slate,.14,-1],[190,1.1,ink,.22,-1],[163,2.4,slate,.32,1],[159,1,slate,.38,1]]){
        const q=phase(t,delay+j*.055,.62);
        ring(c,r,col,w,a+turn,direction*tau/3*q);
      }
      const u=phase(t,.17+j*.09,.65);
      if(u){
        ring(c,208,"#afc9e850",13,a+turn,(tau/3-.15)*u);
        ring(c,215,slate,1.2,a+turn,(tau/3-.15)*u);
        ring(c,201,blue,1.0,a+turn,(tau/3-.15)*u);
      }
    }
    // Cobalt panels sit inside the tips, leaving a broad transparent field behind the veins.
    const paint=phase(t,.39,.7);
    if(paint)at(c,0,0,angle-up,()=>{
      c.globalAlpha*=paint;
      for(let j=0;j<6;j++)at(c,0,0,j*sixth,()=>{
        path(c,"M0 -189L-23 -142 -9 -150 0 -171 9 -150 23 -142Z",slate,1.1,"#96bbd47d");
        path(c,"M-18 -148L-29 -122 -17 -130 M18 -148L29 -122 17 -130",slate,1.15);
      });
    });
    for(const [a,p,col] of [[angle,quill,slate],[angle+Math.PI,returning,"#7478a9"]]){
      triangle(c,206,a,ink,6.6,p);
      triangle(c,206,a,col,4.2,p);
      triangle(c,206,a,silver,1.12,p);
      triangle(c,193,a,slate,1.35,p);
    }
    for(let j=0;j<48;j++){
      const a=up+j*tau/48-turn*.36, u=phase(t,.40+(j%16)*.021,.33);
      if(!u)continue;
      c.save();c.globalAlpha*=u;
      if(j%8===0)mark(c,j%16===0?"moon":"star",...polar(208,a),5.4,a-up,ink,silver);
      else rune(c,j*7,...polar(208,a),j%2?4.7:4.0,a-up,ink);
      c.restore();
    }
    for(let j=0;j<6;j++){
      const q=phase(t,.41+(j%3)*.085,.47);
      if(!q)continue;
      const a=angle+j*sixth, [x,y]=polar(206,a);
      at(c,x,y,a-up,()=>facets(c,0,0,5.6*q,ink,silver));
      at(c,0,0,a-up,()=>{
        c.globalAlpha*=q;
        path(c,"M-16 -219L-12 -228 -6 -225 0 -232 6 -225 12 -228 16 -219 M-6 -221L0 -227 6 -221",ink,1.4);
        path(c,"M-24 -119L-14 -139 -11 -133 M24 -119L14 -139 11 -133",slate,1.3);
      });
    }
    const nucleus=phase(t,.56,.64);
    for(const [r,w] of [[91,1.6],[86,1],[56,1.1]])ring(c,r,slate,w,angle,-tau*nucleus);
    if(nucleus){
      c.save();c.globalAlpha*=nucleus;
      for(let i=0;i<18;i++){
        const a=angle+i*tau/18-.10*t;
        line(c,[polar(86,a),polar(i%3?82:78,a)],ink,i%3?.85:1.5);
      }
      for(let i=0;i<6;i++)at(c,0,0,i*sixth,()=>path(c,"M0 -46L8 -20 0 -7 -8 -20Z",slate,1.3,"#aac7e55e"));
      ring(c,8,ink,1.6);facets(c,0,0,6.8,slate,silver);
      c.restore();
    }
  }
  const drawings={crown,scripture,...window.luluHexMiddle,...window.luluHexLast};
  const selected=new URL(location.href).searchParams.get("seal");
  const design=window.luluSeals.find(item=>item.id===selected)||window.luluSeals[0];
  window.luluSeal=design.id;
  window.drawLuluBloom=(c,sf,item=design)=>{
    const t=(sf-191)/30;
    if(t<=0)return;
    at(c,...item.center,0,()=>{
      c.scale(item.scale,item.scale);c.lineJoin="round";c.lineCap="round";
      c.globalAlpha*=phase(t,0,.16);
      if(h.linked)window.drawInterlockSystem(c,t,h,item,()=>drawings[item.id](c,t,h));
      else drawings[item.id](c,t,h);
    });
  };
})();

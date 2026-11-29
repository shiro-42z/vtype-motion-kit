/* Radial geometry in artboard units. Each member draws in at its own phase. */
const TAU = 2 * Math.PI;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const smooth = n => { const u = clamp(n); return u * u * (3 - 2 * u); };
const phase = (n, a, b) => smooth((n - a) / (b - a));
const roman = ["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];
const runes = [
  "M0 5V-5L4-2M0-1L3-3","M-3-5V5M-3-5L3-2V5","M-2-5V5M-2-4L3-1 -2 2",
  "M-2 5V-5L3-2 -2 0 3 5","M-3 5V-5L3 1V-5","M-3-3L0 0 3-4M0 0V5",
  "M-3-2L0-5 3-2M0-5V5","M-3-4L2 1 -2 2 2 5","M-2 5V-5L3-1 -2 2",
  "M-3-5L3 5M3-5L-3 5","M-3-5V5M-3-4L3 0 -3 4","M-3 1L0-4 3 1 0 5Z"
].map(d => new Path2D(d));

function stroke(c, color, width) { c.strokeStyle = color; c.lineWidth = width; c.stroke(); }
function arc(c, r, start, end, color, width) {
  c.beginPath(); c.arc(0, 0, r, start, end); stroke(c, color, width);
}
function diamond(c, x, y, w, h, color, fill) {
  c.beginPath(); c.moveTo(x, y-h); c.lineTo(x+w, y); c.lineTo(x, y+h);
  c.lineTo(x-w,y); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  stroke(c, color, .8);
}
function star(c, radius, inner, count, color, width) {
  c.beginPath();
  for (let i=0; i<2*count; i++) {
    const angle = (i / (2*count)) * TAU - Math.PI/2;
    const r = i%2 ? inner : radius;
    if (!i) c.moveTo(r*Math.cos(angle), r*Math.sin(angle));
    else c.lineTo(r*Math.cos(angle), r*Math.sin(angle));
  }
  c.closePath(); stroke(c,color,width);
}
function ringWrite(c, r, amount, color, width, offset=0) {
  if (amount <= 0) return;
  for (let q=0; q<4; q++) {
    const a = offset + q*Math.PI/2;
    arc(c,r,a,a+Math.PI/2*Math.min(1,amount),color,width);
  }
}

function astrolabe(c, x, y, radius, time, progress, opacity=1) {
  if (progress <= 0 || opacity <= 0) return;
  const plume = "#8a47c4", gold = "#bd843a", ink = "#68369b", blush = "#df85d7";
  c.save(); c.translate(x,y); c.scale(radius/220,radius/220); c.globalAlpha *= opacity;
  c.lineJoin = "round";
  const outside = phase(progress,0,.68), dial = phase(progress,.12,.8), core = phase(progress,.22,.93);
  const bloom = .52 + .48 * outside;
  c.scale(bloom,bloom);
  c.save(); c.rotate(time*.096);
  ringWrite(c,218,outside,blush,1.0);
  ringWrite(c,213,outside,ink,1.65,.07);
  ringWrite(c,208,outside,gold,.75,.1);
  if(outside>.25){
    c.save();c.globalAlpha*=phase(outside,.25,.8);
    for(let j=0;j<8;j++){
      c.save();c.rotate(TAU*j/8);
      const metal=c.createLinearGradient(-13,-190,12,-203);
      metal.addColorStop(0,"#9663b1");metal.addColorStop(.33,"#e8c584");metal.addColorStop(.53,"#fff2cf");metal.addColorStop(1,"#ab73bf");
      c.fillStyle=metal;c.beginPath();c.moveTo(0,-217);
      c.bezierCurveTo(3,-211,6,-206,14,-205);c.quadraticCurveTo(5,-205,0,-195);
      c.quadraticCurveTo(-5,-205,-14,-205);c.bezierCurveTo(-6,-206,-3,-211,0,-217);
      c.fill();stroke(c,gold,.85);diamond(c,0,-206,2.4,5.7,plume,"#cf98de");
      c.restore();
    }
    c.restore();
  }
  for(let j=0;j<120*outside;j++){
    c.save();c.rotate(TAU*j/120);
    const main = j%10 === 0, mid = j%5 === 0;
    c.beginPath();c.moveTo(0,-212);c.lineTo(0,-(main?202:mid?205:209));
    stroke(c,main?ink:plume,main?1.7:.7);c.restore();
  }
  c.restore();
  c.save(); c.rotate(-time*.083);
  ringWrite(c,200,dial,plume,1.0);ringWrite(c,177,dial,plume,1.1);
  ringWrite(c,174,dial,gold,.75);
  c.textBaseline="middle";c.textAlign="center"; c.font="bold 13.6px Georgia, serif";
  for(let j=0;j<12;j++) {
    const visible = phase(dial, j*.026, .42+j*.026);
    if(!visible) continue;
    c.save();c.globalAlpha*=visible;c.rotate(TAU*j/12);
    c.fillStyle=ink;c.fillText(roman[j],0,-187);
    c.rotate(TAU/24);diamond(c,0,-188,2.1,4.1,gold,"#f5d99f");c.restore();
  }
  c.restore();
  c.save();c.rotate(time*.135+.14);
  for(let j=0;j<8;j++){
    c.save();c.rotate(TAU*j/8);
    const a = -.31, b=a+.62*core;
    if(core) {
      arc(c,165,a,b,blush,1.6);
      arc(c,157,a+.035,b+.035,gold,.8);
      diamond(c,0,-164,4,7,ink,"#f7d5ec");
      c.beginPath();c.moveTo(-6,-159);c.lineTo(0,-146);c.lineTo(6,-159);stroke(c,plume,1);
    }
    c.restore();
  }
  c.globalAlpha*=core;
  star(c,161,98,8,plume,1.1);star(c,147,103,8,gold,.75);
  c.rotate(Math.PI/8);star(c,148,90,8,blush,1);
  c.restore();
  c.save();c.rotate(-time*.19);
  ringWrite(c,130,core,ink,1.3);ringWrite(c,112,core,plume,.9);
  for(let j=0;j<44*core;j++){
    c.save();c.rotate(TAU*j/44);c.translate(0,-121);c.scale(.78,.78);
    c.strokeStyle=j%4===0?gold:ink;c.lineWidth=1.35;c.stroke(runes[j%runes.length]);c.restore();
  }
  c.restore();
  c.save();c.globalAlpha*=core;c.rotate(time*.075);
  for(let j=0;j<4;j++){
    c.save();c.rotate(j*Math.PI/2);
    c.beginPath();c.ellipse(0,-51,36,54,0,0,TAU);stroke(c,blush,.9);
    c.restore();
  }
  arc(c,87,0,TAU,plume,1);arc(c,84,0,TAU,gold,.65);
  c.restore();
  c.save();c.rotate(time*.21-.95);c.globalAlpha*=phase(progress,.41,1);
  diamond(c,0,-69,4.8,72,ink,"#e3bee9");c.rotate(2.26);
  diamond(c,0,-48,4,50,gold,"#f3dea9");arc(c,8,0,TAU,ink,1.7);
  c.restore();c.restore();
}

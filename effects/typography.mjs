import {visibleIntervals,wordPosition,inkCrop,namePlate,nameAccent,tagX,quote1X,quote2X} from "./v07-layout.mjs";

const clamp=x=>Math.max(0,Math.min(1,x));
const rise=(f,start,length)=>1-(1-clamp((f-start)/length))**3;
const displayFont='Impact,"Arial Black","DejaVu Sans",sans-serif';
const copyFont='"Noto Sans SC","Microsoft YaHei","PingFang SC",system-ui,sans-serif';

function sample(track,time,hold=false){
  if(time<track[0][0]&&!hold)return null;
  const i=track.findIndex(row=>row[0]>=time);
  if(i<0)return track.at(-1).slice(1);
  if(i===0||track[i][0]===time)return track[i].slice(1);
  const a=track[i-1],b=track[i],t=(time-a[0])/(b[0]-a[0]);
  return a.slice(1).map((v,k)=>v+(b[k+1]-v)*t);
}
function fit(c,text,x,y,w,h,color,font=displayFont,weight="normal"){
  if(!text||w<=0||h<=0)return;
  c.save();c.font=weight+" 100px "+font;c.textAlign="left";c.textBaseline="alphabetic";
  const m=c.measureText(text),height=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  c.translate(x,y);c.scale(w/Math.max(1,m.width),h/Math.max(1,height));
  c.fillStyle=color;c.fillText(text,0,m.actualBoundingBoxAscent);c.restore();
}
function box(c,rect,color){
  if(rect){const [l,t,r,b]=rect;c.fillStyle=color;c.fillRect(l,t,r-l,b-t);}
}
// Fit the measured plate-width curves independently. Their entrance and settling
// velocities remain continuous even when neighboring measurements have different slopes.
const lowerKeys=[[190,0],[191,55],[192,81],[193,93],[194,101],[196,109],[198,113]];
const upperKeys=[[207,0],[208,78],[209,95],[211,111],[215,125],[219,132],[225,139],[232,141],[242,144]];
function response(keys,f,tau){
  if(f<=keys[0][0])return 0;
  if(f>=keys.at(-1)[0]+10*tau)return 1;
  let pos=0,previous=0;
  for(let k=0;k<keys.length;k++){
    const [start,value]=keys[k],age=f-start;
    if(age<=0)break;
    const next=keys[k+1],slope=next?(next[1]-value)/(next[0]-start):0;
    pos+=(slope-previous)*(age-2*tau+(age+2*tau)*Math.exp(-age/tau));previous=slope;
  }
  return clamp(pos/keys.at(-1)[1]);
}
function plateClock(track,calculate){
  const keys=[];
  for(let f=181;f<=245;f++){
    const progress=calculate(sample(track,f));
    if(!keys.length||progress>keys.at(-1)[0]+.00001)keys.push([progress,f]);
  }
  return keys;
}
const lowClock=plateClock(quote2X,row=>row?(row[0]+81)/106:0);
const highClock=plateClock(namePlate,row=>row?(row[2]-row[0])/268:0);
function cardTime(clock,progress,source,start,base){
  if(progress<.00001)return Math.max(181,clock[1][1]-1+Math.min(0,source-start));
  const i=clock.findIndex((r,index)=>index>0&&r[0]>=progress);
  if(i<0)return Math.max(clock.at(-1)[1],base);
  if(i===1&&clock===highClock)return clock[i][1];
  const [a,u]=clock[i-1],[b,v]=clock[i];
  return u+(v-u)*(progress-a)/(b-a);
}
export function createTypography(config,footer){
  const display=String(config.displayName||config.backgroundWord||config.name||"").trim().toUpperCase();
  const names=[config.name,config.displayName].filter(Boolean);
  const name=[...new Set(names.map(String))].join(" ");
  const brand=(config.brandLines??["VIRTUA","REAL"]).map(x=>String(x).toUpperCase());
  const title=config.title||"",tag=config.tag||"VTYPE";
  const quotes=(config.quotes??[]).map(String);
  const ink=config.ink??"#101332",accent=config.accent??"#ec13d1";

  function behind(c,p){
    const f=p.sourceFrame;
    if((p.phase==="intro"||p.phase==="negative")&&f>=1.5&&f<28){
      const chars=Array.from(display.replace(/\s+/g,"")).slice(0,12);
      const n=chars.length;if(!n)return;
      const exit=95*clamp((f-24)/3.5)**2*(3-2*clamp((f-24)/3.5));
      chars.forEach((ch,i)=>{
        const idx=n===1?0:3*i/(n-1),lo=Math.floor(idx),hi=Math.min(3,lo+1),u=idx-lo;
        const settled=[33,237,422,621],start=[0,.7,1.8,3.3];
        const delay=start[lo]+(start[hi]-start[lo])*u;
        const top=settled[lo]+(settled[hi]-settled[lo])*u+830*Math.exp(-Math.max(0,f-delay)*.70)-exit;
        c.save();c.translate(469,top);c.rotate(Math.PI/2);
        fit(c,ch,0,0,Math.min(210,708/n),202,f>=4.5&&f<8?"#94a9e8":"#650158");c.restore();
      });
    }else if(p.phase==="detail"&&(f<58||f>=65)){
      const step=Math.floor(f),interval=visibleIntervals.find(([a,b])=>step>=a&&step<=b);
      if(!interval)return;
      const at=Math.min(f,interval[1]),[x,y,cx,cy,cb]=sample(wordPosition,at,true);
      c.save();
      if(step>=86&&step<=99){
        const [l,t,r,b]=sample(inkCrop,at,true);c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      }
      fit(c,brand[0],x,y,cx+233-x,cy-y,"white");
      fit(c,brand[1],cx,cy,338,cb-cy,"white");c.restore();
    }else if(p.phase==="reveal"){
      const a=rise(p.cardFrame,181,13);if(!a)return;
      c.save();c.globalAlpha*=a;
      fit(c,display,28,21,173,120,"rgba(255,255,255,.28)");
      c.fillStyle="rgba(255,255,255,.77)";c.fillRect(6,132,15,29);
      c.save();c.beginPath();c.rect(6,132,15,29);c.clip();
      c.strokeStyle="rgba(219,145,227,.55)";c.lineWidth=.7;
      for(let k=-19;k<25;k+=3){c.beginPath();c.moveTo(k,162);c.lineTo(k+15,131);c.stroke();}
      c.restore();c.strokeStyle="rgba(255,255,255,.39)";c.lineWidth=2;
      for(let k=0;k<7;k++){c.beginPath();c.moveTo(28+k*6,15);c.lineTo(33+k*6,8);c.stroke();}
      c.restore();
    }
  }
  function lower(c,t){
    const tagLeft=sample(tagX,t);
    if(tagLeft){
      const x=tagLeft[0],y=562;
      c.fillStyle=ink;c.fillRect(x,y,67,22);
      fit(c,/^[–—-]/.test(tag)?tag:"– "+tag,x+6,y+7,54,8.8,"white","Arial,sans-serif","900");
      if(t>=186&&title){
        const tx=x+26-41*(1-rise(t,186,17));
        const width=Math.min(280,Math.max(93,Array.from(title).length*23+38));
        c.save();c.shadowColor="#8f4e99";c.shadowBlur=8;
        fit(c,"[ "+title+" ]",tx,y+26,width,23,"white",copyFont,"800");c.restore();
      }
    }
    quotes.forEach((line,i)=>{
      const extra=Math.max(0,i-1),track=i===0?quote1X:quote2X;
      const measured=sample(track,t-6*extra);if(!measured)return;
      const sourceWidth=i===0?93:81,width=Math.min(387,Math.max(64,13*Array.from(line).length+28));
      const x=(measured[0]+sourceWidth)/(25+sourceWidth)*(25+width)-width,y=i===0?619:647+28*extra;
      c.fillStyle=ink;c.fillRect(x,y,width,21);
      if(t<187+6*i)return;
      c.save();c.beginPath();c.rect(x,y,width,21);c.clip();
      fit(c,"// "+line,x+6-41*(1-rise(t,187+6*i,16)),y+5,width-15,11,"white",copyFont,"650");c.restore();
    });
    if(footer){
      c.save();c.globalAlpha*=rise(t,181,12);c.drawImage(footer,367,821,113,28);
      fit(c,brand[0],449,827,26,4.5,"#c480bf",copyFont,"700");
      fit(c,brand[1],453,832.5,18,4.5,"#c480bf",copyFont,"700");c.restore();
    }
  }
  function front(c,p){
    if(p.phase!=="reveal")return;
    const f=p.sourceFrame,base=p.cardFrame,lo=response(lowerKeys,f,.70),hi=response(upperKeys,f,.68);
    lower(c,cardTime(lowClock,lo,f,190,base));
    if(f<202)return;
    const t=cardTime(highClock,hi,f,207,base),rect=sample(namePlate,t);
    c.save();c.beginPath();const clipX=hi>.998?0:467-hi*268-5;c.rect(clipX,0,480-clipX,180);c.clip();
    box(c,sample(nameAccent,t),accent);
    if(rect){
      const [l,top,r,b]=rect;c.fillStyle=accent;c.fillRect(l-3,top-4,8,7);box(c,rect,ink);
      c.fillStyle="white";c.fillRect(l-4,top+12,10,2);c.fillRect(r,top+10,8,1.6);
      c.beginPath();c.rect(l,top,r-l,b-top);c.clip();
      if(t>=207)fit(c,title?"[ "+title+" ]":"",l+23-57*(1-rise(t,207,22)),top+8,69,11,"#ede7ff",copyFont,"500");
      if(t>=206)fit(c,name,l+20,top+24+32*(1-rise(t,206,24)),178,29,"white",copyFont,"900");
      if(t>=213){fit(c,brand[0],r-28,top+6,22,3.7,"#a5e7fb");fit(c,brand[1],r-26,top+9.7,18,3.7,"#a5e7fb");}
    }
    c.restore();
  }
  return {behind,front};
}

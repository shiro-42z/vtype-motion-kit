// Compare the bound material with its fitted source at the same camera time and fixed framing.
import {windOffsets} from "./material-motion.mjs";

function windTravel(layers,atlas,board,performance){
  const periodFrames=Math.round(2*60*board.fps/board.beat.bpm);
  return {periodFrames,modelledVerticalTravel:layers.map(layer=>{
    const samples=Array.from({length:periodFrames},(_,f)=>windOffsets(layer,atlas,board,performance,f));
    const arcStations=[0,.25,.5,.75,1].map(fraction=>{
      const i=2*Math.round(255*fraction)+1;
      const values=samples.map(row=>row[i]);
      const peakToPeak=Math.max(...values)-Math.min(...values);
      return {arcFraction:fraction,pixels:+peakToPeak.toFixed(2),percentFigureHeight:+(100*peakToPeak/layer.field.height).toFixed(2)};
    });
    return {layer:layer.id,arcStations};
  })};
}

export function makeMaterialStudy(layers,atlas,board,performance){
  return async ()=>{
    const times={wind:[8,28,48,68,88],recoil:[247,256,270,284,305]};
    const w=236,h=186,header=32;
    const sheet=document.createElement("canvas");sheet.width=5*w;sheet.height=2*(h+header);
    const out=sheet.getContext("2d");out.fillStyle="#22242a";out.fillRect(0,0,sheet.width,sheet.height);
    const results={};
    for(const [idx,type] of ["wind","recoil"].entries()){
      const selected=layers.filter(l=>l.motion?.type===type);
      if(!selected.length){results[type]={layers:0};continue;}
      const left=Math.min(...selected.map(l=>l.box[0])),top=Math.min(...selected.map(l=>l.box[1]));
      const right=Math.max(...selected.map(l=>l.box[0]+l.box[2])),bottom=Math.max(...selected.map(l=>l.box[1]+l.box[3]));
      const k=Math.min((w-10)/(right-left),(h-10)/(bottom-top));
      const make=()=>{
        const tile=document.createElement("canvas");tile.width=w;tile.height=h;
        return tile.getContext("2d",{willReadFrequently:true});
      };
      const resting=make(),moving=make();
      function paint(c,frame,deform){
        c.setTransform(1,0,0,1,0,0);c.fillStyle="#cbc2cf";c.fillRect(0,0,w,h);
        c.setTransform(k,0,0,k,(w-k*(left+right))/2,(h-k*(top+bottom))/2);
        for(const l of selected){
          if(deform)l.binding.paint(c,l.image,frame);
          else c.drawImage(l.image,l.box[0],l.box[1]);
        }
        return c.getImageData(0,0,w,h).data;
      }
      const baseline=paint(resting,0,false),samples=[];
      let first;
      for(const [i,f] of times[type].entries()){
        const pixels=paint(moving,f,true);
        let count=0,sum=0,repeat=0;
        for(let j=0;j<pixels.length;j+=4){
          const d=Math.max(...[0,1,2].map(c=>Math.abs(pixels[j+c]-baseline[j+c])));
          if(d>=6)count++;
          sum+=d;
          if(first)repeat+=Math.abs(pixels[j]-first[j]);
        }
        if(!first)first=pixels.slice();
        samples.push({frame:f,changedPixels:count,meanDifference:sum/(w*h),firstFrameDifference:repeat/(w*h)});
        const y=idx*(h+header);out.fillStyle="white";out.font="15px sans-serif";
        out.fillText((type==="wind"?"Wind":"Recoil")+"  F"+f,i*w+5,y+21);
        out.drawImage(moving.canvas,i*w,y+header);
      }
      results[type]={layers:selected.length,samples};
      if(type==="wind")Object.assign(results[type],windTravel(selected,atlas,board,performance));
    }
    return {png:sheet.toDataURL("image/png").split(",")[1],tests:results};
  };
}

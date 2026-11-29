// All displacement is in the cropped illustration's pixel coordinate system.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(v,b));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t);};
const alphaAt=(f,k)=>k[Math.min(k.length-1,Math.max(0,f))];

export function windOffsets(layer,atlas,board,performance,frame,forSampling=false){
  const locks=atlas.layers.filter(l=>l.motion.type==="wind");
  const lead=locks.find(l=>l.motion.lead)??locks.reduce((best,l)=>l.field.length>best.field.length?l:best,locks[0]);
  const delay=l=>l.motion.delay??(locks.length===1?0:(locks.indexOf(l)/(locks.length-1)-.5)*.24);
  const travel=l=>l.field.length/(.21*l.field.height);
  const period=2*60/board.beat.bpm;
  const guide=lead.field.guide??(travel(lead)+delay(lead));
  const drive=frame/board.fps-board.beat.originSeconds+guide;
  const strength=perfGain(performance,"hairWind");
  const {length,height,reach}=layer.field;
  const side=layer.field.span!=null?.08:(layer.motion.side??.13);
  const values=new Float32Array(512);
  function wind(t){
    const angle=t*2*Math.PI/period;
    return -.83*Math.cos(angle+.11*(1-Math.cos(2*angle)));
  }
  const shared=layer.field.span!=null;
  for(let i=0;i<256;i++){
    const q=i/255;
    let s=q*length,lag=delay(layer)*smooth((q-.12)/.74);
    if(shared){
      lag=0;
      const trace=layer.field.trace;
      if(forSampling)s=q*layer.field.span;
      else if(trace){
        const at=q*(trace.length-1),lo=Math.floor(at),u=at-lo;
        s=trace[lo]*(1-u)+trace[Math.min(lo+1,trace.length-1)]*u;
      }else{
        s+=layer.field.origin;
        lag=layer.field.phase*smooth((q-.35)/.60);
      }
    }
    const t=drive-s/(.21*height)-lag;
    const release=shared?smooth(s/(.02*height)):smooth(q/.16);
    const envelope=shared?.30+.70*smooth((s-.115*height)/(.15*height)):.45+.55*smooth((q-.25)/.60);
    const amp=reach*strength*release*(1-Math.exp(-s/(.14*height)))*envelope;
    values[i*2]=side*amp*wind(t+.13);
    values[i*2+1]=amp*wind(t);
  }
  return values;
}

export function brakeTrack(layer,atlas,board,options){
  const fps=board.fps, start=board.shots.find(s=>s.name==="expression")?.from??248;
  const duration=Math.round(.9*fps),r=4,head=Math.round(.2*fps);
  const uv=layer.motion.volumes[0].center,project=options.projectPoint;
  if(!project)throw Error("recoil requires the expression camera projection");
  const screenY=Array.from({length:head},(_,i)=>project(start+i,uv,"expression")[1]);
  const sign=Math.sign(screenY[1]-screenY[0]);
  const acceleration=[0];
  for(let i=1;i<head-1;i++){
    const second=screenY[i-1]-2*screenY[i]+screenY[i+1];
    acceleration.push(Math.max(0,-sign*second)*fps*fps);
  }
  acceleration.push(0);
  const omega=2*Math.PI*2.95,zeta=.19,wd=omega*Math.sqrt(1-zeta*zeta);
  const values=new Float64Array(duration+1);
  for(let j=0;j<=duration;j++){
    for(let k=0;k<=Math.min(j*r,(head-1)*r);k++){
      const n=Math.floor(k/r),u=k/r-n,t=(j-k/r)/fps;
      const force=acceleration[n]*(1-u)+(acceleration[n+1]??0)*u;
      values[j]+=force*Math.exp(-zeta*omega*t)*Math.sin(wd*t)/(wd*fps*r);
    }
    values[j]*=smooth((duration-j)/(fps*.085));
  }
  const peak=Math.max(...values.map(Math.abs));
  const amplitude=13.5*1.16*(board.width/1080)*(480/board.width);
  return {start, duration,at(f){
    if(!peak||f<start||f>=start+duration)return [0,0,0,0];
    const y=values[f-start]*sign*amplitude/peak;
    const previous=alphaAt(f-start-1,values)*sign*amplitude/peak;
    const p=project(f,uv,"expression");
    const step=1/atlas.size[0],right=project(f,[uv[0]+step,uv[1]],"expression");
    const dx=right[0]-p[0],dy=right[1]-p[1],scale=Math.hypot(dx,dy);
    if(!scale)return [0,0,0,0];
    const far=.90*(.55*y+.45*previous);
    return [dy*y/(scale*scale),dx*y/(scale*scale),dy*far/(scale*scale),dx*far/(scale*scale)];
  }};
}

function perfGain(performance,name){
  const value=performance?.[name]??1;
  return value===true?1:value===false?0:clamp(Number(value)||0,0,2);
}

export function applyBreath(ctx,frame,atlas,performance){
  const gain=perfGain(performance,"breath");
  if(!gain)return;
  const bounds=atlas.framing?.figureBounds??[0,0,1,1],[w,h]=atlas.size;
  const amount=Math.sin(frame/60*2*Math.PI*.27)*gain;
  const pivot=atlas.anchors.waist??atlas.anchors.body??[.5,.5];
  ctx.translate(pivot[0]*w,pivot[1]*h);
  ctx.scale(1+.0006*amount,1+.0016*amount);
  ctx.translate(-pivot[0]*w,-pivot[1]*h-(bounds[3]-bounds[1])*h*.0007*amount);
}

function surface(w,h,read=false){
  const c=document.createElement("canvas");c.width=w;c.height=h;
  return c.getContext("2d",{willReadFrequently:read});
}

const sourceVertex=`
attribute vec2 xy;
varying vec2 uv;
void main(){uv=xy;gl_Position=vec4(xy.x*2.-1.,1.-xy.y*2.,0.,1.);}`;
const sourceFragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D art,field,ramp;
uniform vec2 size;
uniform vec4 impulse;
uniform float wind,gain;
vec2 delta(vec2 p){
  if(wind>.5){
    vec2 code=texture2D(field,p).rg;
    float q=(code.r*65280.+code.g*255.)/65535.;
    return (texture2D(ramp,vec2((q*255.+.5)/256.,.5)).rg*255.-128.)*gain;
  }
  vec3 a=texture2D(field,p*vec2(.5,1.)).rgb;
  vec3 b=texture2D(field,vec2(.5,0.)+p*vec2(.5,1.)).rgb;
  return impulse.xy*a.r + (a.gb*255.-128.)/127.*impulse.y
        +impulse.zw*b.r + (b.gb*255.-128.)/127.*impulse.w;
}
void main(){
  vec2 p=uv-delta(uv)/size;
  p=uv-delta(p)/size;
  p=uv-delta(p)/size;
  p=uv-delta(p)/size;
  gl_FragColor=texture2D(art,p);
}`;
let renderer;
function webGL(){
  if(renderer!==undefined)return renderer;
  const canvas=document.createElement("canvas");
  const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
  if(!gl)return renderer=null;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,sourceVertex],[gl.FRAGMENT_SHADER,sourceFragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,"xy");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const uniforms=Object.fromEntries(["wind","gain","size","impulse","art","field","ramp"].map(n=>[n,gl.getUniformLocation(program,n)]));
  ["art","field","ramp"].forEach((n,i)=>gl.uniform1i(uniforms[n],i));
  function texture(linear,image,unit){
    const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,linear?gl.LINEAR:gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,unit===0);
    if(image)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    return t;
  }
  const ramp=texture(true,null,2),data=new Uint8Array(256*4);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  renderer={gl,texture,draw(ctx,textures,w,h,offsets,impulse){
    if(canvas.width<w)canvas.width=w;
    if(canvas.height<h)canvas.height=h;
    gl.viewport(0,0,w,h);gl.uniform2f(uniforms.size,w,h);
    gl.uniform1f(uniforms.wind,offsets?1:0);gl.uniform4fv(uniforms.impulse,impulse);
    [textures[0],textures[1],ramp].forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);});
    if(offsets){
      let max=0;for(const value of offsets)max=Math.max(max,Math.abs(value));
      const unit=Math.max(max/126.5,.005);
      gl.uniform1f(uniforms.gain,unit);
      for(let i=0;i<256;i++){data[4*i]=Math.round(128+offsets[2*i]/unit);data[4*i+1]=Math.round(128+offsets[2*i+1]/unit);data[4*i+3]=255;}
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h);
  }};
  return renderer;
}

function pixels(image){
  const ctx=surface(image.width,image.height,true);ctx.drawImage(image,0,0);
  return ctx.getImageData(0,0,image.width,image.height);
}

function cpuPaint(ctx,cache,image,ink,w,h,offsets,impulse){
  if(!cache.source){
    cache.source=pixels(image).data;cache.map=pixels(ink).data;cache.out=ctx.createImageData(w,h);
    // Premultiplied bilinear sampling also preserves an antialiased transparent edge.
    for(let i=0;i<cache.source.length;i+=4){
      const alpha=cache.source[i+3]/255;
      for(let j=0;j<3;j++)cache.source[i+j]*=alpha;
    }
  }
  const {source,map,out}=cache,dest=out.data;
  const mx=w-1,my=h-1,fw=ink.width;
  let vx=0,vy=0;
  function delta(x,y){
    const idx=4*(fw*clamp(Math.round(y),0,my)+clamp(Math.round(x),0,mx));
    if(offsets){
      const q=(map[idx]*256+map[idx+1])/257,lo=Math.floor(q),hi=Math.min(lo+1,255),u=q-lo;
      vx=offsets[2*lo]*(1-u)+offsets[2*hi]*u;vy=offsets[2*lo+1]*(1-u)+offsets[2*hi+1]*u;
    }else{
      const i=idx+4*w;
      vx=impulse[0]*map[idx]/255+impulse[1]*(map[idx+1]-128)/127+impulse[2]*map[i]/255+impulse[3]*(map[i+1]-128)/127;
      vy=impulse[1]*(map[idx]/255+(map[idx+2]-128)/127)+impulse[3]*(map[i]/255+(map[i+2]-128)/127);
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    delta(x,y);delta(x-vx,y-vy);delta(x-vx,y-vy);delta(x-vx,y-vy);
    const sx=clamp(x-vx,0,mx),sy=clamp(y-vy,0,my),ix=Math.floor(sx),iy=Math.floor(sy);
    const ux=sx-ix,uy=sy-iy,j=4*(ix+iy*w),right=ix<mx?4:0,down=iy<my?w*4:0,i=4*(y*w+x);
    const a=(1-ux)*(1-uy),b=ux*(1-uy),c=(1-ux)*uy,d=ux*uy;
    for(let k=0;k<4;k++)dest[i+k]=a*source[j+k]+b*source[j+right+k]+c*source[j+down+k]+d*source[j+down+right+k];
    if(dest[i+3])for(let k=0;k<3;k++)dest[i+k]*=255/dest[i+3];
  }
  ctx.putImageData(out,0,0);
}

export function bindMaterial(layer,atlas,board,options){
  const [x,y,w,h]=layer.box,wind=layer.motion.type==="wind",performance=options.performance??{};
  const gain=perfGain(performance,wind?"hairWind":"torsoRecoil");
  if(!gain)return {ready:Promise.resolve(),paint:(c,image)=>c.drawImage(image,x,y),transform(){}};
  const field=new Image();field.src="/project/generated/"+layer.field.src;
  const ready=field.decode(),cache={},response=wind?null:brakeTrack(layer,atlas,board,options);
  let target,last=-1,textures;
  return {ready,transform(){},paint(c,image,frame){
    const f=Math.round(frame);
    const impulse=wind?[0,0,0,0]:response.at(f).map(v=>v*gain);
    if(!wind&&!impulse.some(v=>Math.abs(v)>.004)){c.drawImage(image,x,y);return;}
    if(last!==f){
      target??=surface(w,h);const engine=webGL();
      const offsets=wind?windOffsets(layer,atlas,board,performance,f,true):null;
      if(engine&&!engine.gl.isContextLost()){
        textures??=[engine.texture(true,image,0),engine.texture(false,field,1)];
        engine.draw(target,textures,w,h,offsets,impulse);
      }else cpuPaint(target,cache,image,field,w,h,offsets,impulse);
      last=f;
    }
    c.drawImage(target.canvas,x,y);
  }};
}

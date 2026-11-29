import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawn,execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {parseArgs} from "node:util";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const {positionals,values}=parseArgs({allowPositionals:true,options:{
  scale:{type:"string",default:"1"},frame:{type:"string",default:"420"},port:{type:"string",default:"0"},
  output:{type:"string"},chrome:{type:"string"}}});
const [mode,dir]=positionals;
if(!["render","still","review","study","preview"].includes(mode)||!dir)throw Error("Usage: video.mjs preview|still|review|study|render PROJECT [--scale 0.5] [--output PATH] [--frame N]");
const project=await fsp.realpath(dir),resourceRoot=path.join(root,".local"),scale=Number(values.scale);
let local=resourceRoot;
try{
  const edition=(await fsp.readFile(path.join(resourceRoot,"active.txt"),"ascii")).trim();
  if(!/^[0-9a-f]{32}$/.test(edition))throw Error("Invalid local resource index. Run resources.py again.");
  local=path.join(resourceRoot,edition);
}catch(error){if(error.code!=="ENOENT")throw error;}
if(!(scale>=.1&&scale<=1))throw Error("--scale must be between 0.1 and 1");
const board=JSON.parse(await fsp.readFile(path.join(root,"storyboard/vtype.json"),"utf8"));
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript",".json":"application/json",".png":"image/png",".webp":"image/webp",".m4a":"audio/mp4"};
const kitFiles=new Set(["/tools/stage.html","/storyboard/vtype.json"]);
async function resolveURL(req){
  let url=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(url==="/")url="/tools/stage.html";
  let base,relative;
  if(kitFiles.has(url)||/^\/(?:tools|effects)\/[a-z][a-z0-9-]*\.mjs$/.test(url)){base=root;relative=url.slice(1);}
  else if(/^\/project\/(?:project\.json|(?:generated|inputs)\/[a-zA-Z0-9_.-]+)$/.test(url)){
    base=project;relative=url.slice(9);
  }else if(/^\/local\/(?:music\.m4a|camera\.json|visual-version\.json|card-footer\.png|background-(?:rows|grain)\.png|ending\/[0-9]{3}\.png)$/.test(url)){
    base=local;relative=url.slice(7);
  }else throw Error("missing");
  const dest=await fsp.realpath(path.join(base,relative));
  if(!dest.startsWith(base+path.sep))throw Error("outside");
  return dest;
}
const server=http.createServer(async(req,res)=>{
  try{
    const file=await resolveURL(req),{size}=await fsp.stat(file);
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
    if(start>end){res.writeHead(416).end();return;}
    const headers={"Content-Type":mime[path.extname(file)]||"application/octet-stream",
      "Cache-Control":"no-store","Accept-Ranges":"bytes","Content-Length":end-start+1};
    if(range)headers["Content-Range"]="bytes "+start+"-"+end+"/"+size;
    res.writeHead(range?206:200,headers);
    const body=fs.createReadStream(file,{start,end});res.on("close",()=>body.destroy());
    body.on("error",()=>res.destroy());body.pipe(res);
  }catch{res.writeHead(404).end();}
});
await new Promise((resolve,reject)=>server.once("error",reject).listen(Number(values.port),"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port+"/?scale="+scale;
if(mode==="preview")console.log(url+"  (Ctrl+C to stop)");
else{
  let browser,encoder,temp;
  try{
    if(mode==="render")for(const resource of ["music.m4a","camera.json"]){
      if(!fs.existsSync(path.join(local,resource)))throw Error("Run python tools/init_resources.py to prepare the four reference clips and the camera score.");
    }
    const filename={still:"frame.png",review:"review.png",study:"material-study.png",render:"showcase.mp4"}[mode];
    const output=path.resolve(values.output??path.join(project,"build",filename));
    await fsp.mkdir(path.dirname(output),{recursive:true});
    temp=path.join(path.dirname(output),"."+randomUUID()+".part"+(mode==="render"?".mp4":".png"));
    const candidates=[values.chrome,process.env.CHROME_PATH,
      path.join(process.env.ProgramFiles??"","Google/Chrome/Application/chrome.exe"),
      path.join(process.env["ProgramFiles(x86)"]??"","Microsoft/Edge/Application/msedge.exe"),
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"];
    const executablePath=candidates.find(p=>p&&fs.existsSync(p));
    if(!executablePath)throw Error("Set CHROME_PATH to a Chrome, Chromium or Edge executable.");
    const {default:puppeteer}=await import("puppeteer-core");
    browser=await puppeteer.launch({executablePath,headless:true,pipe:true,args:["--disable-background-timer-throttling","--disable-extensions"]});
    const page=await browser.newPage();
    await page.goto(url,{waitUntil:"domcontentloaded"});await page.evaluate(()=>window.ready);
    if(mode==="study"){
      const data=await page.evaluate(()=>window.materialStudy());
      await fsp.writeFile(temp,Buffer.from(data.png,"base64"));
      await fsp.writeFile(path.join(path.dirname(output),"material-study.json"),JSON.stringify(data.tests,null,2)+"\n");
    }
    if(mode==="review"){
      const encoded=await page.evaluate(async()=>{
        const frames=[34,82,105,138,147,167,256,270,320,391,492,790];
        const out=document.createElement("canvas"),w=216,h=384,label=23,columns=6;
        out.width=columns*w;out.height=Math.ceil(frames.length/columns)*(h+label);
        const c=out.getContext("2d");c.fillStyle="#191922";c.fillRect(0,0,out.width,out.height);
        c.fillStyle="white";c.font="15px sans-serif";
        for(let i=0;i<frames.length;i++){
          await window.drawFrame(frames[i]);
          const x=i%columns*w,y=Math.floor(i/columns)*(h+label);
          c.fillText("F"+frames[i],x+6,y+17);c.drawImage(document.querySelector("canvas"),x,y+label,w,h);
        }
        return out.toDataURL("image/png").split(",")[1];
      });
      await fsp.writeFile(temp,Buffer.from(encoded,"base64"));
    }
    const frame=Number(values.frame);
    if(mode==="still"&&(!Number.isInteger(frame)||frame<0||frame>=board.frames))throw Error("Frame outside timeline");
    let finished;
    if(mode==="render"){
      encoder=spawn("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","image2pipe","-framerate","60","-c:v","mjpeg","-i","pipe:0",
        "-i",path.join(local,"music.m4a"),"-map","0:v:0","-map","1:a:0","-vf","scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1",
        "-c:v","libx264","-threads","4","-preset","fast","-crf","16","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709",
        "-c:a","copy","-video_track_timescale","15360","-movflags","+faststart",temp],{stdio:["pipe","ignore","inherit"],windowsHide:true});
      finished=once(encoder,"close");finished.catch(()=>{});encoder.stdin.on("error",()=>{});
    }
    for(let f=mode==="still"?frame:0;(mode==="render"||mode==="still")&&f<(mode==="still"?frame+1:board.frames);f++){
      const data=await page.evaluate(async({f,still})=>{
        await window.drawFrame(f);
        return document.querySelector("canvas").toDataURL(still?"image/png":"image/jpeg",.96).split(",")[1];
      },{f,still:mode==="still"});
      const bytes=Buffer.from(data,"base64");
      if(mode==="still")await fsp.writeFile(temp,bytes);
      else{
        if(encoder.exitCode!==null)throw Error("FFmpeg exited during rendering");
        await new Promise((resolve,reject)=>encoder.stdin.write(bytes,e=>e?reject(e):resolve()));
        if(f%180===0)console.log(f+"/"+board.frames);
      }
    }
    if(encoder){
      encoder.stdin.end();
      if((await finished)[0]!==0)throw Error("FFmpeg encode failed");
      const info=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",temp],{encoding:"utf8"}));
      const video=info.streams.find(s=>s.codec_type==="video"),audio=info.streams.find(s=>s.codec_type==="audio");
      if(Number(video?.nb_frames)!==board.frames||video.avg_frame_rate!=="60/1"||audio?.codec_name!=="aac"||
        Math.abs(Number(audio.duration)-board.frames/60)>.045)throw Error("Stream verification failed");
    }
    await fsp.rename(temp,output);temp=null;console.log(output);
  }finally{
    encoder?.kill();if(browser)await browser.close();server.closeAllConnections();server.close();
    if(temp)await fsp.rm(temp,{force:true});
  }
}

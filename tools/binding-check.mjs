// Check the physical timing without a local illustration, browser, or downloaded source.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeCamera} from "./camera.mjs";
import {brakeTrack,windOffsets} from "./material-motion.mjs";
import {kickAngle,seatedKick} from "./seated-kick.mjs";

const load=async file=>JSON.parse(await readFile(new URL(file,import.meta.url)));
const board=await load("../storyboard/vtype.json"),score=await load("../storyboard/camera-score.json");
const wind=(id,length,delay,lead=false)=>({id,motion:{type:"wind",delay,lead},field:{height:1200,length,reach:24}});
const rear=wind("returning-end",400,.08,true),front=wind("short-end",160,-.04);
const soft={motion:{type:"recoil",volumes:[{center:[.47,.37]},{center:[.60,.39]}]}};
const atlas={size:[900,1400],framing:{figureBounds:[.16,.06,.83,.94]},
  anchors:{face:[.46,.23],waist:[.50,.53],feet:[.42,.90],detail:[.78,.43],body:[.50,.50]},
  layers:[rear,front,soft]};
const camera=makeCamera(board,atlas,score);
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,`${a} and ${b} differ`);
const tip=(layer,f)=>windOffsets(layer,atlas,board,{},f).at(-1);
const totalVariation=array=>Math.max(...array)-Math.min(...array);
for(const lock of [rear,front]){
  const markers=[0,64,128,248].map(i=>Array.from({length:80},(_,f)=>windOffsets(lock,atlas,board,{},f)[2*i+1]));
  assert.equal(totalVariation(markers[0]),0);
  assert.ok(totalVariation(markers[1])<totalVariation(markers[2])&&totalVariation(markers[2])<totalVariation(markers[3]));
  for(const f of [8,29,48])near(tip(lock,f),tip(lock,f+80),1e-5);
}
near(tip(rear,8),-tip(rear,48),.01);
assert.ok(Math.abs(tip(rear,8)-tip(front,8))>1);
const track=brakeTrack(soft,atlas,board,{projectPoint:camera.projectUv});
const screenAmplitude=(f,index)=>track.at(f)[index]*camera(f,"expression").k*board.width/480;
const values=Array.from({length:54},(_,i)=>screenAmplitude(248+i,1));
near(Math.max(...values.map(Math.abs)),15.66,.07);
assert.ok(Math.abs(values[8])>8);
assert.ok(values.some(v=>v<0)&&values.some(v=>v>0));
assert.notEqual(screenAmplitude(256,1),screenAmplitude(256,3));
for(const f of [0,247,302,480])assert.deepEqual(track.at(f),[0,0,0,0]);

// An adjacent rear curl begins partway down the shared shaft of hair. The
// two layers must agree at that point and at any coordinate sampled by the shader.
const long={motion:{type:"wind",lead:true},field:{length:500,height:1200,reach:28.8,
  span:1980,trace:[0,250,500],guide:500/(.21*1200)}};
const branch={motion:{type:"wind"},field:{...long.field,length:210,trace:[250,355,460]}};
const sheet={...atlas,layers:[long,branch]};
for(const f of [8,28,48,68]){
  const a=windOffsets(long,sheet,board,{},f),b=windOffsets(branch,sheet,board,{},f);
  near((a[255]+a[257])/2,b[1],.01);
  near(a[1],0,.00001);
  assert.deepEqual(windOffsets(long,sheet,board,{},f,true),windOffsets(branch,sheet,board,{},f,true));
}
const yAt=(layer,q)=>Array.from({length:80},(_,f)=>windOffsets(layer,sheet,board,{},f)[q*2+1]);
assert.ok(totalVariation(yAt(branch,0))>4);
assert.ok(totalVariation(yAt(long,255))>totalVariation(yAt(long,64))*2);

const {shin,thigh}=seatedKick(board);
const degrees=angle=>180*angle/Math.PI;
assert.equal(Math.abs(shin[42]),0);
near(degrees(shin[59]),2.4,.05);
near(degrees(shin[147]-shin[105]),40,.03);
near(degrees(Math.abs(shin[525]-shin[483])),20,.03);
assert.ok(Math.abs(thigh[112])>Math.abs(thigh[105]));
const leg=(id,joint,side,parent)=>({id,parent,motion:{type:"seatedKick",joint,side}});
const joints=[leg("near-thigh","thigh","near"),leg("near-shin","shin","near","near-thigh"),
  leg("far-thigh","thigh","far"),leg("far-shin","shin","far","far-thigh")];
const seated={...atlas,layers:joints};
for(const f of [59,105,147,483,525]){
  const angles=joints.map(j=>kickAngle(j,seated,board,f,1));
  near(angles[0]+angles[1],shin[f],1e-12);
  near(angles[2]+angles[3],-shin[f],1e-12);
  near(kickAngle(joints[1],seated,board,f,0),0,1e-12);
}
console.log("Two-beat arc wind, damped material response and linked seated kick verified.");

// Check approved screen targets and camera motion without character artwork or network access.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeCamera} from "./camera.mjs";

const board=JSON.parse(await readFile(new URL("../storyboard/vtype.json",import.meta.url)));
const score=JSON.parse(await readFile(new URL("../storyboard/camera-score.json",import.meta.url)));
const atlas={size:[800,1300],framing:{figureBounds:[.10,.05,.88,.95]},
  anchors:{face:[.44,.23],waist:[.48,.52],feet:[.45,.89],detail:[.76,.41],body:[.48,.55]}};
const camera=makeCamera(board,atlas,score);
function near(actual,expected,tolerance){
  assert.ok(Math.abs(actual-expected)<tolerance,actual+" does not match "+expected);
}
// Each target is the chosen landmark in logical screen pixels. View height is the
// projected crown-to-sole span, recorded independently from the approved renderer.
const targets=[
  [34,"face",-103.8317,147.4668,973.5989],
  [138,"feet",191.1434,660.2746,1306.4292],
  [167,"detail",205.1131,408.3505,1421.7732],
  [270,"face",218.2514,371.4935,1781.5152],
  [285,"face",209.6008,394.6551,1836.1875],
  [320,"detail",318.8505,500.5062,4932.8605],
  [391,"face",262.3064,310.4938,728.5669],
  [492,"face",233.3695,253.0314,671.4806],
];
const figureHeight=1300*(.95-.05);
for(const [f,name,x,y,height] of targets){
  const [u,v]=camera.projectUv(f,atlas.anchors[name]);
  near(u,x,.015);near(v,y,.015);near(camera(f).k*figureHeight,height,.015);
}
assert.ok(camera(285).k>camera(270).k);
near(camera.crossing(camera(161).sourceFrame).progress,.623912,.00001);
near(camera.crossing(camera(245).sourceFrame).progress,.632592,.00001);
assert.equal(camera(553).sourceFrame,287);
assert.ok(camera(554).shot.graphic);
// Extend the artwork's right edge with a long accessory. Retain the physical figure's
// height and landmark pixels, then check every optical shot including both overlaps.
const wide=structuredClone(atlas);
wide.size[0]*=2;wide.framing.figureBounds[0]/=2;wide.framing.figureBounds[2]/=2;
for(const point of Object.values(wide.anchors))point[0]/=2;
const alternate=makeCamera(board,wide,score);
for(let f=0;f<554;f++){
  near(camera(f).k,alternate(f).k,1e-10);
  const expected=camera.projectUv(f,atlas.anchors.face),actual=alternate.projectUv(f,wide.anchors.face);
  near(actual[0],expected[0],1e-8);near(actual[1],expected[1],1e-8);
}
const bigHead=structuredClone(atlas);
bigHead.framing.spans={face:[[.4,.2],[.54,.2]]};
const local=makeCamera(board,bigHead,score);
near(local(270).k*(800*.14),camera(270).k*figureHeight*score.featureRatios.face,1e-8);
near(local(492).k,camera(492).k,1e-10);
for(const [focus,frame] of [["face",270],["detail",320]]){
  for(const factor of [.85,1.06,1.18]){
    const marked=structuredClone(atlas);
    const length=figureHeight*score.featureRatios[focus]*factor/atlas.size[0];
    marked.framing.spans={[focus]:[[.3,.4],[.3+length,.4]]};
    near(makeCamera(board,marked,score)(frame).k,camera(frame).k,1e-10);
  }
}
// A diagonal belt and tilted torso fix the costume centre even when two artists
// click different ornaments along the same belt.
const costumed=structuredClone(atlas);
costumed.framing.spans={waist:[[.26,.47],[.70,.59]]};
costumed.framing.torsoAxis=[[.46,.35],[.58,.67]];
const registered=makeCamera(board,costumed,score);
costumed.anchors.waist=[.62,.54];
const otherBuckle=makeCamera(board,costumed,score);
near(registered(90).x,otherBuckle(90).x,1e-8);
near(registered(90).y,otherBuckle(90).y,1e-8);
// Another character lies almost horizontally; its face is at the far left.
const reclined=structuredClone(atlas);
reclined.size=[1600,650];reclined.anchors.face=[.17,.28];
reclined.framing.figureBounds=[.04,.1,.96,.87];
const horizontal=makeCamera(board,reclined,score);
const edges=[[.04,.1],[.96,.1],[.04,.87],[.96,.87]].map(uv=>horizontal.projectUv(492,uv)[0]);
assert.ok(Math.max(...edges)-Math.min(...edges)<=1.12*480+1e-6);
assert.ok(Math.max(...edges)<=1.08*480+1e-6&&Math.min(...edges)>=-.08*480-1e-6);
near(horizontal(391).k/horizontal(492).k,camera(391).k/camera(492).k,1e-9);
near(horizontal(270).k*650*.77,camera(270).k*figureHeight,1e-9);
console.log("Camera registration, shot magnification, shutter crossings and independent figure/feature sizing passed.");

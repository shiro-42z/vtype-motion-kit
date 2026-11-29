import assert from "node:assert/strict";
import {measureLayout} from "./midground.mjs";

const fit=(box,fillsFrame=false,figure=675,settings={})=>measureLayout(
  {width:2400,height:2400},{box,fillsFrame},settings,figure);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
const regular=fit([100,50,1000,1000]);
const padded=fit([450,350,500,500]);
close(regular.plateScale*1000,padded.plateScale*500);
close(regular.plateScale*1000/675,.76);
const wide=fit([42,100,1500,400]),tall=fit([35,20,400,1500]);
close(wide.plateScale*1500,tall.plateScale*1500);
const landscape=fit([0,0,1920,1080],true);
assert.equal(landscape.background,true);
assert.ok(landscape.plateScale*1920>=480 && landscape.plateScale*1080>=852);
const small=fit([100,50,1000,1000],false,570);
assert.ok(small.plateScale<regular.plateScale);
close(fit([100,50,1000,1000],false,675,{midground:{scale:1.2}}).plateScale,regular.plateScale*1.2);
console.log("Transparent padding, figure-relative sizing, upright/landscape midgrounds and manual size controls verified.");

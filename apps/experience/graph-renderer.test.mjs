// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import * as force from "d3-force";
import {createGraphRuntime} from "./graph-renderer.mjs";
const {topology,positions,edgePaths,tweenPoints,dragSimulation,dimensions,labelPositions}=createGraphRuntime(force);
const ids=["a","b","c","d","e","f","g","parent","isolated"];
const model={units:ids.map(id=>({id,name:"Example "+id,type:"Example",parentId:id==="a"?"parent":null})),
 relations:[
  ...Array.from({length:6},(_,i)=>({id:"r"+i,from:ids[i+1],to:ids[i],type:"depends_on"})),
  {id:"back",from:"a",to:"b",type:"calls"},
  {id:"parallel",from:"b",to:"a",type:"supports"},
  {id:"self",from:"a",to:"a",type:"refers_to"},
 ],views:[{id:"filtered",types:["DifferentType"],relations:[],relationNone:true}]};
const before=structuredClone(model);
const base={centerId:"a",depth:2};
const g=topology(model,base);
assert.deepEqual(g.nodes.map(u=>u.id),["a","b","c"]);
assert.deepEqual([...g.levels],[["a",0],["b",1],["c",2]]);
assert.equal(g.edges.length,5,"parallel, reverse and self edges remain distinct");
assert.ok(g.edges.every(e=>!e.hierarchy));
for(let depth=2;depth<=5;depth++)assert.equal(topology(model,{...base,depth}).nodes.length,depth+1);
assert.deepEqual(topology(model,{...base,centerId:"c",depth:2}).nodes.map(u=>u.id),["a","b","c","d","e"],"recenter traverses both directions");
const withParent=topology(model,{...base,hierarchy:true});
assert.ok(withParent.nodes.some(u=>u.id==="parent"));
assert.ok(withParent.edges.some(e=>e.hierarchy&&e.from==="parent"&&e.to==="a"));
assert.equal(topology(model,{...base,relationType:"calls"}).nodes.length,2);
assert.equal(topology(model,{...base,centerId:"isolated"}).nodes.length,1);
assert.equal(topology(model,{...base,centerId:"absent"}).nodes.length,0);
const points=positions(g.nodes,g.edges,g.levels,"a");assert.deepEqual(points.get("a"),{x:0,y:0});
assert.ok([...points.values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
assert.deepEqual(positions(g.nodes,g.edges,g.levels,"a"),points,"deterministic arrangement");
const paths=edgePaths(g.edges,points);
assert.equal(paths.size,g.edges.length);
assert.equal(new Set([...paths.values()].map(p=>p.d)).size,g.edges.length,"every parallel/reverse edge and loop has a distinct path");
// Live D3 simulation uses detached particles, fixes the center and moves
// connected nodes while retaining the automatic geometry and semantic data.
const savedPoints=structuredClone(points),motion=dragSimulation(g.nodes,g.edges,"a",points,points);
motion.move("b",points.get("b").x+50,points.get("b").y-25);
const dragged=motion.tick(8);
assert.deepEqual(dragged.get("b"),{x:points.get("b").x+50,y:points.get("b").y-25});
assert.deepEqual(dragged.get("a"),points.get("a"),"center stays anchored while dragging neighbor");
assert.notDeepEqual(dragged.get("c"),points.get("c"),"connected units respond to force simulation");
motion.release("b");assert.notDeepEqual(motion.tick(12).get("b"),dragged.get("b"));motion.stop();
assert.deepEqual(points,savedPoints);
assert.deepEqual(tweenPoints(dragged,points,0),dragged);
assert.deepEqual(tweenPoints(dragged,points,1),points);
assert.ok([...tweenPoints(dragged,points,.5).values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
// Node+label collision radii must leave space even for wide Unicode labels.
const wide=Array.from({length:13},(_,i)=>({id:String(i),name:"示例一二三四五六七八九十长名称"+i,type:"Example"}));
const wideEdges=wide.slice(1).map((u,i)=>({key:"edge"+i,from:"0",to:u.id,type:"depends_on"}));
const widePoints=positions(wide,wideEdges,new Map(wide.map((u,i)=>[u.id,i?1:0])),"0");
for(let i=0;i<wide.length;i++)for(let j=i+1;j<wide.length;j++){
 const a=widePoints.get(wide[i].id),b=widePoints.get(wide[j].id);
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=dimensions(wide[i],"0").r+dimensions(wide[j],"0").r-4,"collision envelopes separated");
}
// A line through a third node is bent; overlapping label candidates are
// omitted rather than painted on top of node text.
const routeNodes=[{id:"a",name:"Left"},{id:"b",name:"Right"},{id:"c",name:"Middle"}],routePoints=new Map([["a",{x:-200,y:0}],["b",{x:200,y:0}],["c",{x:0,y:0}]]),routeEdges=[{key:"r",from:"a",to:"b",type:"depends_on"}];
const straight=edgePaths(routeEdges,routePoints),routed=edgePaths(routeEdges,routePoints,19,{nodes:routeNodes,centerId:"c",quality:true});
assert.notEqual(straight.get("r").d,routed.get("r").d,"obstacle avoidance selects a curved route");
assert.ok(Math.abs(routed.get("r").at(.5).y)>25);
const labels=labelPositions(routeEdges,straight,routeNodes,routePoints,"c");assert.ok(!labels.has("r")||Math.abs(labels.get("r").x)>35||Math.abs(labels.get("r").y)>35,"label avoids middle node");
assert.equal(labelPositions(routeEdges,straight,routeNodes,routePoints,"c",{dense:true}).size,0);
assert.deepEqual(model,before,"no model mutation");
const large={units:Array.from({length:380},(_,i)=>({id:String(i),name:"Example "+i,type:"Example"})),relations:Array.from({length:379},(_,i)=>({id:String(i),from:"0",to:String(i+1),type:"links"}))};
const all=topology(large,{centerId:"0",depth:2});
assert.equal(all.nodes.length,380,"large topology is not silently truncated");assert.equal(all.edges.length,379);
const largePoints=positions(all.nodes,all.edges,all.levels,"0");
assert.ok([...largePoints.values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
console.log("Unit Graph projection, depth, hierarchy, parallel edges, isolated and large neighborhood tests passed");

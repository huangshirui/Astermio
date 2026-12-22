// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import {createGraphRuntime} from "./graph-renderer.mjs";
const {topology,positions,edgePaths,tweenPoints,dragPoints}=createGraphRuntime();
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
// Visual motion derives fresh maps; the settled force arrangement, graph
// topology and saved layout never change during a temporary node drag.
const savedPoints=structuredClone(points),dragged=dragPoints(points,g.edges,"b",50,-25,"a");
assert.deepEqual(dragged.get("b"),{x:points.get("b").x+50,y:points.get("b").y-25});
assert.deepEqual(dragged.get("a"),points.get("a"),"center stays anchored while dragging neighbor");
assert.notDeepEqual(dragged.get("c"),points.get("c"),"connected units deflect");
assert.deepEqual(points,savedPoints);
assert.deepEqual(tweenPoints(dragged,points,0),dragged);
assert.deepEqual(tweenPoints(dragged,points,1),points);
assert.ok([...tweenPoints(dragged,points,.5).values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
assert.deepEqual(model,before,"no model mutation");
const large={units:Array.from({length:380},(_,i)=>({id:String(i),name:"Example "+i,type:"Example"})),relations:Array.from({length:379},(_,i)=>({id:String(i),from:"0",to:String(i+1),type:"links"}))};
const all=topology(large,{centerId:"0",depth:2});
assert.equal(all.nodes.length,380,"large topology is not silently truncated");assert.equal(all.edges.length,379);
const largePoints=positions(all.nodes,all.edges,all.levels,"0");
assert.ok([...largePoints.values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
console.log("Unit Graph projection, depth, hierarchy, parallel edges, isolated and large neighborhood tests passed");

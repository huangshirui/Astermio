// SPDX-License-Identifier: AGPL-3.0-or-later
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";
import {runtime} from "./frame-runtime.mjs";
import {emptyLayout,primaryId} from "./frame-domain.mjs";
const u=(id,parentId=null)=>({id,parentId,type:"Service",name:id,properties:{}});
const model={formatVersion:3,units:[u("a"),u("b","a"),u("c")],relations:[{id:"r",from:"b",to:"c",type:"calls",properties:{}}],schemas:[],views:[{id:"all",name:"All",types:[],relations:[],relatedOnly:false}]};
test("canonical editing map round-trips and maintains distinct visual endpoints",()=>{
 const data=runtime.unpack(emptyLayout());
 Object.assign(data,{"primary:b":{kind:"primary",unitId:"b",x:10,y:20},"ref:b":{kind:"reference",unitId:"b",x:200,y:50,parentFrameId:null},":frame:g":{kind:"visual",unitId:null,title:"Group",x:0,y:0},"primary:c":{kind:"primary",unitId:"c",parentFrameId:":frame:g",x:30,y:40},":edge:r":{fromFrameId:"ref:b",toFrameId:"primary:c",source:{side:1,offset:.5}}});
 const layout=runtime.pack(data,model);assert.deepEqual(runtime.unpack(layout),data);
 const p=runtime.projection(model,model.views[0],"",data);assert.equal(p.units.length,5);assert.equal(p.parents.get("primary:b"),"primary:a");assert.equal(p.parents.get("primary:c"),":frame:g");assert.equal(p.relations[0].from,"ref:b");assert.equal(p.relations[0].unitFrom,"b");
 assert.equal(runtime.projection(model,model.views[0],"a",data).relations.length,0);
 const hidden={...data,"primary:b":{...data["primary:b"],hidden:true}};assert.equal(runtime.projection(model,model.views[0],"",hidden).units.filter(x=>x.unitId==="b").length,1);
 const removed={...data,"ref:b":null};assert.equal(runtime.projection(model,model.views[0],"",removed).relations[0].from,"primary:b");
 assert.equal(runtime.pack(removed,model).edges.r.fromFrameId,undefined);
});
test("projection rejects a combined semantic and visual cycle",()=>{
 assert.throws(()=>runtime.projection(model,model.views[0],"",{"primary:a":{kind:"primary",unitId:"a",parentFrameId:"primary:b"}}),/cycle/);
});
test("removing parent frames preserves absolute position and leaves Unit data",()=>{
 const data={"primary:a":{kind:"primary",unitId:"a",x:100,y:200,parentFrameId:null},"primary:b":{kind:"primary",unitId:"b",x:30,y:40,parentFrameId:"primary:a"},"ref:b":{kind:"reference",unitId:"b",x:20,y:50,parentFrameId:"primary:b"},"primary:c":{kind:"primary",unitId:"c",x:900,y:500,parentFrameId:null},":edge:r":{fromFrameId:"ref:b",toFrameId:"primary:c"}};
 const removed=runtime.removeFrames(data,["primary:a","primary:b"],true);assert.equal(removed["primary:a"].hidden,true);assert.equal(removed["primary:b"].hidden,true);assert.equal(removed["ref:b"].parentFrameId,null);assert.equal(removed["ref:b"].x,150);assert.equal(removed["ref:b"].y,290);assert.deepEqual(removed["primary:c"],data["primary:c"]);assert.equal(runtime.projection(model,model.views[0],"",removed).units.filter(f=>f.unitId==="b").length,1);
 const next={...model,units:model.units.filter(u=>u.id!=="a").map(u=>({...u,parentId:null}))};const packed=runtime.pack(data,next);assert.equal(packed.frames["primary:b"].x,130);assert.equal(packed.frames["primary:b"].y,240);assert.equal(packed.frames["primary:b"].parentFrameId,null);
});
test("Relation occurrence projection follows visibility and matches the local containing occurrence",()=>{
 const x=structuredClone(model);x.units.find(u=>u.id==="c").parentId="a";
 const data={"ref:a":{kind:"reference",unitId:"a",parentFrameId:null}};
 const p=runtime.projection(x,x.views[0],"",data),b=p.units.find(u=>u.unitId==="b"&&p.parents.get(u.id)==="ref:a"),c=p.units.find(u=>u.unitId==="c"&&p.parents.get(u.id)==="ref:a");
 assert.ok(b&&c);const all=new Set(p.units.map(u=>u.id));
 const edges=runtime.relationInstances(p,all,data);assert.equal(edges.length,2);assert.ok(edges.some(e=>e.from===b.id&&e.to===c.id));
 const visible=new Set(["ref:a",b.id,c.id]);assert.deepEqual(runtime.relationInstances(p,visible,data).map(e=>[e.from,e.to]),[[b.id,c.id]]);
 assert.equal(runtime.relationInstances(p,new Set(["primary:a","primary:b","primary:c"]),data).length,1);
 // A Relation anchored explicitly to one occurrence does not suppress a second occurrence.
 const extra={"ref:b":{kind:"reference",unitId:"b",parentFrameId:null},":edge:r":{fromFrameId:"ref:b",toFrameId:"primary:c"}};
 const q=runtime.projection(model,model.views[0],"",extra);
 assert.deepEqual(runtime.relationInstances(q,new Set(q.units.map(u=>u.id)),extra).map(e=>e.from),["ref:b","primary:b"]);assert.equal(model.relations.length,1);
});
test("independent route geometry survives round trip and is pruned with deleted occurrences",()=>{
 const pair=JSON.stringify(["ref:b","primary:c"]),data={"ref:b":{kind:"reference",unitId:"b",parentFrameId:null},":edge:r":{routes:{[pair]:{fromFrameId:"ref:b",toFrameId:"primary:c",label:{x:8,y:12}}}}};
 const layout=runtime.pack(data,model);assert.deepEqual(runtime.unpack(layout),data);const p=runtime.projection(model,model.views[0],"",data),edges=runtime.relationInstances(p,new Set(p.units.map(u=>u.id)),data);
 assert.deepEqual(edges.find(e=>e.from==="ref:b").route.label,{x:8,y:12});assert.equal(edges.find(e=>e.from==="primary:b").route.label,undefined);
 assert.deepEqual(runtime.pack(runtime.removeFrames(data,["ref:b"],true),model).edges.r.routes,{});
});
test("removing a Unit occurrence hides its nested subtree without exposing implicit children",()=>{
 const x=structuredClone(model);x.units.find(u=>u.id==="c").parentId="b";
 const data={"primary:a":{kind:"primary",unitId:"a",x:10,y:20,collapsed:true},"primary:b":{kind:"primary",unitId:"b",parentFrameId:"primary:a",x:25,y:40},"ref:a":{kind:"reference",unitId:"a",parentFrameId:null},"independent:b":{kind:"reference",unitId:"b",parentFrameId:null}};
 const before=runtime.projection(x,x.views[0],"",data);
 const next=runtime.removeOccurrences(x,x.views[0],"",data,["primary:a"]);
 const p=runtime.projection(x,x.views[0],"",next);
 assert.equal(next["primary:a"].hidden,true);assert.deepEqual(next["primary:b"],data["primary:b"]);
 assert.ok(!p.units.some(f=>f.id==="primary:a"||f.id==="primary:b"||f.id==="primary:c"));
 assert.ok(p.units.some(f=>f.id==="independent:b")&&p.units.some(f=>f.id==="ref:a"));
 assert.ok(p.units.some(f=>f.unitId==="b"&&p.parents.get(f.id)==="ref:a"));
 const revealed=runtime.revealOccurrence(x,x.views[0],"",next,"b");assert.ok(revealed&&!revealed.hidden&&revealed.parentFrameId===null);assert.equal(x.units.find(u=>u.id==="b").parentId,"a");
 const both=runtime.removeOccurrences(x,x.views[0],"",next,["ref:a"]);
 const q=runtime.projection(x,x.views[0],"",both);
 assert.ok(!q.units.some(f=>f.id.startsWith("child:ref%3Aa")));
 assert.ok(q.units.some(f=>f.id==="independent:b"));
 const restored={...next,"primary:a":{...next["primary:a"],hidden:false}};
 assert.deepEqual(runtime.projection(x,x.views[0],"",restored).units.map(f=>f.id),before.units.map(f=>f.id));
});
test("permanent Unit deletion hides nested displays in active view but preserves independent child and model",()=>{
 const data={"primary:a":{kind:"primary",unitId:"a",x:100,y:100},"ref:b":{kind:"reference",unitId:"b",parentFrameId:null,x:300,y:200}};
 const next=runtime.prepareUnitDeletion(model,model.views[0],"",data,new Set(["a"]));
 const after={...model,units:model.units.filter(u=>u.id!=="a").map(u=>({...u,parentId:null}))};
 const p=runtime.projection(after,after.views[0],"",next);assert.ok(!p.units.some(f=>f.id==="primary:b"));assert.ok(p.units.some(f=>f.id==="ref:b"));
 assert.ok(after.units.some(u=>u.id==="b"));
});
function memory(initial={}){
 const store=new Map(Object.entries(initial).map(([k,v])=>[k,{etag:crypto.randomUUID(),body:JSON.stringify(v)}]));let writes=0;
 const env={DATA:{async get(k){const o=store.get(k);return o?{etag:o.etag,json:async()=>JSON.parse(o.body)}:null},async put(k,body,{onlyIf}={}){const prev=store.get(k);if(onlyIf?.etagMatches&&onlyIf.etagMatches!==prev?.etag||onlyIf?.etagDoesNotMatch==="*"&&prev)return null;writes++;const next={etag:crypto.randomUUID(),body};store.set(k,next);return {etag:next.etag}}}};
 return {env,store,writes:()=>writes};
}
const origin="https://example.com";
async function request(env,path,body){const response=await worker.fetch(new Request(origin+path,body===undefined?{}:{method:"PUT",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)}),env);return {status:response.status,body:await response.json()}}
const mp="/api/experience/model?workspace=example",lp="/api/experience/layout?workspace=example&view=all";
test("Worker serves canonical seed and independently stores validated frame layout",async()=>{
 const {env,store}=memory({"model.json":model});
 const m=await request(env,mp);assert.equal(m.status,200);assert.equal(m.body.model.formatVersion,3);
 const l=await request(env,lp);assert.equal(l.status,200);assert.deepEqual(l.body.layout,emptyLayout());
 const layout=runtime.pack({"ref:b":{kind:"reference",unitId:"b",x:22,y:33},":edge:r":{fromFrameId:"ref:b",toFrameId:"primary:c"}},model);
 const saved=await request(env,lp,{layout,version:l.body.version});assert.equal(saved.status,200);
 assert.deepEqual((await request(env,lp)).body.layout,layout);assert.deepEqual(JSON.parse(store.get("model.json").body),model);
 assert.equal((await request(env,lp,{layout,version:l.body.version})).status,409);
 const invalid=structuredClone(layout);invalid.edges.r.fromFrameId=primaryId("a");assert.equal((await request(env,lp,{layout:invalid,version:saved.body.version})).status,422);
 const bad=structuredClone(model);bad.units[0].parentId="b";assert.equal((await request(env,mp,{model:bad,version:m.body.version})).status,422);
 const updated=structuredClone(model);updated.units=updated.units.filter(u=>u.id!=="b");updated.relations=[];assert.equal((await request(env,mp,{model:updated,version:m.body.version})).status,200);assert.deepEqual((await request(env,lp)).body.layout,emptyLayout());
});
test("legacy storage refuses to mutate or silently migrate",async()=>{
 const legacy={...model};delete legacy.formatVersion;
 const {env,writes}=memory({"model.json":legacy});
 assert.equal((await request(env,mp)).status,409);assert.equal((await request(env,lp)).status,409);assert.equal((await request(env,mp,{model,version:null})).status,409);assert.equal(writes(),0);
});
test("Worker HTML includes executable shared domain and runtime",async()=>{
 const res=await worker.fetch(new Request(origin+"/"),{});const html=await res.text();const script=html.split("<script>")[1].split("</script>")[0];assert.doesNotThrow(()=>new Function(script));const prefix=script.slice(0,script.indexOf("function validate(m)"));const api=new Function(prefix+";return {validateModel,pack,unpack,projection,removeFrames}")();assert.equal(api.validateModel(model),true);assert.deepEqual(api.pack(api.unpack(emptyLayout()),model),emptyLayout());
});

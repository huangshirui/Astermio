// SPDX-License-Identifier: AGPL-3.0-or-later
// A single self-contained domain implementation shared by the Worker and browser.
export function createFrameDomain(){
// Canonical frame domain. Pure functions: no R2 or DOM writes.
const FORMAT = 3;
const clone = x => JSON.parse(JSON.stringify(x));
const own = (o,k) => Object.hasOwn(o,k);
const object = x => x && typeof x === "object" && !Array.isArray(x);
const idOk = x => typeof x === "string" && x.trim().length > 0;
const fail = message => { throw new Error(message); };
const index = (items,label) => {
  if (!Array.isArray(items)) fail("Invalid "+label);
  const out = new Map();
  for(const x of items) {
    if(!object(x)||!idOk(x.id)||out.has(x.id)) fail("Invalid/duplicate "+label+" ID");
    out.set(x.id,x);
  }
  return out;
};
const text = v => typeof v==="string"?v:v===null?"null":typeof v==="object"?JSON.stringify(v):String(v);
function assertParents(byId,parent,label){
  for(const [id,item] of byId){
    let p=parent(item),seen=new Set([id]);
    while(p!=null){
      if(!byId.has(p)) fail("Unknown "+label+" parent: "+p);
      if(seen.has(p)) fail(label+" cycle: "+id);
      seen.add(p);p=parent(byId.get(p));
    }
  }
}
function validateModel(m){
  if(!object(m)||m.formatVersion!==FORMAT) fail("Unsupported model format");
  const units=index(m.units,"Unit"),rels=index(m.relations,"Relation"),schemas=index(m.schemas,"Schema"),views=index(m.views,"View");
  if(!views.size) fail("At least one View required");
  for(const u of units.values()){
    if(!idOk(u.name)||!idOk(u.type)||!object(u.properties)||Object.values(u.properties).some(v=>typeof v!=="string")) fail("Invalid Unit: "+u.id);
    if(u.notes!==undefined&&typeof u.notes!=="string")fail("Invalid Unit notes: "+u.id);
    if(u.defaultColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(u.defaultColor))fail("Invalid Unit default color: "+u.id);
    if(u.parentId!==null&&!idOk(u.parentId)) fail("Invalid parentId: "+u.id);
    for(const [key,def] of Object.entries(schemas.get(u.type)?.fields||{}))
      if(def.required&&!own(u.properties,key)) fail("Required property: "+u.id+" / "+key);
  }
  assertParents(units,u=>u.parentId,"composition");
  const triples=new Set();
  for(const r of rels.values()){if(!units.has(r.from)||!units.has(r.to)||!idOk(r.type)||!object(r.properties)||Object.values(r.properties).some(v=>typeof v!=="string")) fail("Invalid Relation: "+r.id);const triple=JSON.stringify([r.from,r.to,r.type]);if(triples.has(triple))fail("Duplicate Relation: "+r.from+" → "+r.to+" · "+r.type);triples.add(triple)}
  for(const s of schemas.values()) if(!object(s.fields)||Object.values(s.fields).some(f=>!object(f)||f.type!=="Text")||s.defaultColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(s.defaultColor)) fail("Invalid Type: "+s.id);
  for(const v of views.values()){
    if(!idOk(v.name)||typeof v.relatedOnly!=="boolean") fail("Invalid View: "+v.id);
    for(const k of ["unitHierarchy","relationNone","showRelationLabels"])if(v[k]!==undefined&&typeof v[k]!=="boolean")fail("Invalid View "+k);
    for(const k of ["types","relations","hierarchy","displayFields","includeUnits"])
      if((["types","relations"].includes(k)||v[k]!==undefined)&&(!Array.isArray(v[k])||v[k].some(x=>!idOk(x)))) fail("Invalid View "+k);
    if(v.includeUnits?.some(id=>!units.has(id))) fail("Unknown View inclusion: "+v.id);
    if(v.frames!==undefined||v.hiddenFrames!==undefined||v.edgeFrames!==undefined||v.scopeViews!==undefined) fail("Presentation data belongs to Layout");
  }
  return true;
}
// Reports candidates; never guesses whether a legacy contains Relation is composition.
function auditModel(raw){
  const units=index(raw.units,"Unit"),relations=index(raw.relations,"Relation");
  const candidates=[...relations.values()].filter(r=>r.type==="contains").map(r=>({id:r.id,from:r.from,to:r.to,hasProperties:Object.keys(r.properties||{}).length>0}));
  const parents=new Map();
  for(const r of candidates){if(!parents.has(r.to))parents.set(r.to,new Set());parents.get(r.to).add(r.from)}
  return {format:raw.formatVersion??1,units:units.size,relations:relations.size,candidates,multipleParents:[...parents].filter(([,p])=>p.size>1).map(([id,p])=>({id,parents:[...p]})),legacyScopedViews:(raw.views||[]).flatMap(v=>Object.keys(v.scopeViews||{}).map(scope=>({viewId:v.id,scope})))};
}
function migrateModel(raw,decisions={}){
  if(raw.formatVersion===FORMAT){validateModel(raw);return {model:clone(raw),converted:[],legacyPresentations:[]}}
  if(![1,2].includes(raw.formatVersion??1)) fail("Unsupported legacy model format");
  const audit=auditModel(raw),m=clone(raw),converted=[],legacyPresentations=[];
  m.formatVersion=FORMAT;
  for(const u of m.units){u.parentId=u.parentId??null;u.properties=Object.fromEntries(Object.entries(u.properties||{}).map(([k,v])=>[k,text(v)]))}
  const byUnit=new Map(m.units.map(u=>[u.id,u]));
  const candidates=new Set(audit.candidates.map(r=>r.id));
  for(const id of Object.keys(decisions))if(!candidates.has(id))fail("Unknown containment decision: "+id);
  m.relations=m.relations.filter(r=>{
    r.properties=Object.fromEntries(Object.entries(r.properties||{}).map(([k,v])=>[k,text(v)]));
    if(r.type!=="contains") return true;
    const choice=decisions[r.id];
    if(choice==="relation")return true;
    if(choice!=="composition")fail("Explicit containment decision required: "+r.id);
    if(Object.keys(r.properties).length)fail("Containment has properties; retain Relation or resolve manually: "+r.id);
    const child=byUnit.get(r.to);
    if(!child||!byUnit.has(r.from))fail("Unknown containment endpoint");
    if(child.parentId!==null&&child.parentId!==r.from)fail("Multiple composition parents: "+r.to);
    child.parentId=r.from;converted.push(clone(r));return false;
  });
  for(const s of m.schemas)for(const f of Object.values(s.fields))f.type="Text";
  const remainingContains=m.relations.some(r=>r.type==="contains");
  for(const v of m.views){
    // Scope-specific rules from v2 may conflict with the now-agreed single View filter.
    // Return them for explicit review; never activate them implicitly.
    const extract=(src,scope)=>{
      const {frames,hiddenFrames,edgeFrames,scopeViews,...rules}=src;
      if(frames||hiddenFrames||edgeFrames||scope)legacyPresentations.push({viewId:v.id,scope,frames:clone(frames||[]),hiddenFrames:clone(hiddenFrames||[]),edgeFrames:clone(edgeFrames||{}),legacyRules:scope?clone(rules):null});
    };
    extract(v,"");for(const [scope,sv] of Object.entries(v.scopeViews||{}))extract(sv,scope);
    delete v.frames;delete v.hiddenFrames;delete v.edgeFrames;delete v.scopeViews;
    // Preserve the legacy View presentation when semantic containment moves out of Relation.
    const hierarchy=v.hierarchy??(v.id==="fields"?["defines_field"]:v.id==="all"?["contains"]:[]);
    v.unitHierarchy=v.unitHierarchy??((raw.formatVersion??1)===2||hierarchy.includes("contains"));
    v.hierarchy=remainingContains?hierarchy:hierarchy.filter(t=>t!=="contains");
    if(converted.length&&!remainingContains&&v.relations.includes("contains")){
      v.relations=v.relations.filter(t=>t!=="contains");
      if(!v.relations.length)v.relationNone=true;
    }
  }
  validateModel(m);return {model:m,converted,legacyPresentations};
}
function semanticDescendants(m,scope){
  if(!scope)return new Set(m.units.map(u=>u.id));
  if(!m.units.some(u=>u.id===scope))return new Set();
  const children=new Map();for(const u of m.units){if(!children.has(u.parentId))children.set(u.parentId,[]);children.get(u.parentId).push(u.id)}
  const seen=new Set([scope]),q=[scope];for(let i=0;i<q.length;i++)for(const id of children.get(q[i])||[])if(!seen.has(id)){seen.add(id);q.push(id)}
  seen.delete(scope);return seen;
}
function projectScope(m,v,scope=""){
  const descendants=semanticDescendants(m,scope),included=new Set(v.includeUnits||[]);
  let units=m.units.filter(u=>descendants.has(u.id)&&(included.has(u.id)||!v.types.length||v.types.includes(u.type)));
  const ids=new Set(units.map(u=>u.id));
  const relations=v.relationNone?[]:m.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!v.relations.length||v.relations.includes(r.type)));
  if(v.relatedOnly){
    const used=new Set(relations.flatMap(r=>[r.from,r.to]));
    if(v.unitHierarchy!==false)for(const u of units)if(ids.has(u.parentId)){used.add(u.id);used.add(u.parentId)}
    units=units.filter(u=>included.has(u.id)||used.has(u.id));
  }
  const retained=new Set(units.map(u=>u.id));
  return {units,relations:relations.filter(r=>retained.has(r.from)&&retained.has(r.to))};
}
function primaryId(unitId){return "primary:"+unitId}
function childFrameId(parentId,unitId){return (parentId.startsWith("child:")?parentId:"child:"+encodeURIComponent(parentId))+"/"+encodeURIComponent(unitId)}
function emptyLayout(){return {formatVersion:FORMAT,frames:{},edges:{}}}
function validateLayout(layout,model){
  if(!object(layout)||layout.formatVersion!==FORMAT||!object(layout.frames)||!object(layout.edges))fail("Invalid Layout");
  const units=new Map(model.units.map(u=>[u.id,u])),relations=new Map(model.relations.map(r=>[r.id,r])),frames=new Map(Object.entries(layout.frames));
  // Implicit primary frames need not be persisted.
  for(const u of units.values())if(!frames.has(primaryId(u.id)))frames.set(primaryId(u.id),{kind:"primary",unitId:u.id});
  for(const [id,f] of frames){
    if(!idOk(id)||!object(f)||!["primary","reference","visual"].includes(f.kind))fail("Invalid Frame: "+id);
    if(f.kind==="visual"){if(f.unitId!==null||!idOk(f.title))fail("Invalid visual Frame: "+id)}
    else if(!units.has(f.unitId)||f.kind==="primary"&&id!==primaryId(f.unitId)||f.kind==="reference"&&id.startsWith("primary:"))fail("Invalid Unit Frame: "+id);
    if(f.kind==="visual"&&id.startsWith("primary:"))fail("Reserved primary ID");
    for(const k of ["x","y","w","h","compactW","compactH"])if(f[k]!==undefined&&(!Number.isFinite(f[k])||(["w","h","compactW","compactH"].includes(k)&&f[k]<=0)))fail("Invalid Frame geometry: "+id);
    if((f.x===undefined)!==(f.y===undefined))fail("Incomplete Frame position: "+id);
    if(f.parentFrameId!==undefined&&f.parentFrameId!==null&&!idOk(f.parentFrameId))fail("Invalid visual parent");
    for(const k of ["collapsed","hidden"])if(f[k]!==undefined&&typeof f[k]!=="boolean")fail("Invalid Frame flag: "+id);
    if(f.color!==undefined&&(typeof f.color!=="string"||!/^#[0-9a-f]{6}$/i.test(f.color)))fail("Invalid Frame color: "+id);
  }
  assertParents(frames,f=>f.parentFrameId??null,"visual");
  for(const [id,e] of Object.entries(layout.edges)){
    const r=relations.get(id);if(!r||!object(e))fail("Unknown edge Relation: "+id);
    for(const [k,unitId] of [["fromFrameId",r.from],["toFrameId",r.to]])
      if(e[k]!=null&&frames.get(e[k])?.unitId!==unitId)fail("Wrong edge Frame endpoint: "+id);
    for(const k of ["source","target"])if(e[k]!=null&&(!Number.isInteger(e[k].side)||e[k].side<0||e[k].side>3||!Number.isFinite(e[k].offset)||e[k].offset<0||e[k].offset>1))fail("Invalid anchor: "+id);
    if(e.label!=null&&(!Number.isFinite(e.label.x)||!Number.isFinite(e.label.y)))fail("Invalid edge label: "+id);
  }
  return true;
}
// Legacy model/layout are left unchanged; callers must review discarded/orphaned records.
function migrateLayout(raw,model,presentation=null){
  if(raw.formatVersion===FORMAT){validateLayout(raw,model);return {layout:clone(raw),issues:[]}}
  const layout=emptyLayout(),issues=[],units=new Set(model.units.map(u=>u.id)),relations=new Set(model.relations.map(r=>r.id)),defs=new Map((presentation?.frames||[]).map(f=>[f.id,f]));
  const mapId=id=>units.has(id)?primaryId(id):id;
  const source=clone(raw);
  const frameIds=new Set([...Object.keys(source).filter(k=>!k.startsWith(":edge:")),...defs.keys(),...(presentation?.hiddenFrames||[])]);
  for(const id of frameIds){
    const d=source[id]||{},def=defs.get(id);let f;
    if(units.has(id))f={kind:"primary",unitId:id};
    else if(def?.unitId!=null&&units.has(def.unitId))f={kind:"reference",unitId:def.unitId};
    else if(id.startsWith(":frame:")||def&&def.unitId===null)f={kind:"visual",unitId:null,title:def?.title||d.name||"Group"};
    else {issues.push({kind:"unresolved-frame",id,record:d});continue}
    for(const k of ["x","y","w","h","compactW","compactH","color","collapsed"])if(own(d,k))f[k]=d[k];
    if(presentation?.hiddenFrames?.includes(id))f.hidden=true;
    const visual=d.visualParent||null;
    const par=visual||((def&&own(def,"parentFrameId"))?def.parentFrameId:own(d,"parent")?d.parent:undefined);
    if(par!==undefined)f.parentFrameId=par?mapId(par):null;
    // r6 visual group membership uses absolute member coordinates; canonical frame positions are parent-relative.
    if(visual&&Number.isFinite(d.x)&&Number.isFinite(d.y)){
      const g=source[visual];if(!g||!Number.isFinite(g.x)||!Number.isFinite(g.y)){issues.push({kind:"missing-visual-origin",id,parent:visual});continue}
      f.x=d.x-g.x;f.y=d.y-g.y;
    }
    const fid=mapId(id);if(own(layout.frames,fid)){issues.push({kind:"frame-id-collision",id,record:d});continue}Object.defineProperty(layout.frames,fid,{value:f,writable:true,enumerable:true,configurable:true});
  }
  for(const id of new Set([...Object.keys(source).filter(k=>k.startsWith(":edge:")).map(k=>k.slice(6)),...Object.keys(presentation?.edgeFrames||{})])){
    const d=source[":edge:"+id]||{},mapping=presentation?.edgeFrames?.[id]||{};
    if(!relations.has(id)){issues.push({kind:"unresolved-edge",id,record:d,mapping});continue}
    const e={};for(const k of ["source","target","label"])if(own(d,k))e[k]=d[k];
    for(const k of ["fromFrameId","toFrameId"])if(mapping[k])e[k]=mapId(mapping[k]);
    Object.defineProperty(layout.edges,id,{value:e,writable:true,enumerable:true,configurable:true});
  }
  if(!issues.length)validateLayout(layout,model);
  return {layout,issues};
}
function projectFrames(m,v,scope,layout){
  validateLayout(layout,m);
  const p=projectScope(m,v,scope),unitMap=new Map(p.units.map(u=>[u.id,u])),nodes=new Map();
  for(const u of p.units){
    const id=primaryId(u.id),f=layout.frames[id]||{};
    if(!f.hidden)nodes.set(id,{...f,id,kind:"primary",unitId:u.id,unit:u});
  }
  for(const [id,f] of Object.entries(layout.frames)){
    if(f.hidden||f.kind==="primary"||f.derivedFrom&&f.parentFrameId===f.derivedFrom)continue;
    if(f.kind==="visual")nodes.set(id,{...f,id});
    else if(unitMap.has(f.unitId))nodes.set(id,{...f,id,unit:unitMap.get(f.unitId)});
  }
  const parents=new Map();
  for(const f of nodes.values()){
    let par=f.parentFrameId;
    if(par===undefined&&f.kind==="primary"&&v.unitHierarchy!==false&&f.unit.parentId&&nodes.has(primaryId(f.unit.parentId)))par=primaryId(f.unit.parentId);
    if(par)parents.set(f.id,par);
  }
  // Explicit layout and semantic-parent cycles are invalid; optional relation hierarchy is best-effort.
  assertParents(nodes,f=>nodes.has(parents.get(f.id))?parents.get(f.id):null,"projected visual");
  for(const f of nodes.values()){
    if(f.kind!=="primary"||f.parentFrameId!==undefined||parents.has(f.id))continue;
    const candidates=[...new Set(p.relations.filter(r=>r.to===f.unitId&&r.from!==r.to&&(v.hierarchy||[]).includes(r.type)).map(r=>primaryId(r.from)).filter(id=>nodes.has(id)))];
    if(candidates.length!==1)continue;
    let cursor=candidates[0],cycle=false;while(cursor){if(cursor===f.id){cycle=true;break}cursor=parents.get(cursor)}
    if(!cycle)parents.set(f.id,candidates[0]);
  }
  // Each occurrence projects its semantic children. Generated child slots are
  // stable across renders and have independent layout/visibility records.
  if(v.unitHierarchy!==false){
    const semanticChildren=new Map(),direct=new Map();
    for(const u of p.units){if(!semanticChildren.has(u.parentId))semanticChildren.set(u.parentId,[]);semanticChildren.get(u.parentId).push(u)}
    for(const [id,parent] of parents){if(!direct.has(parent))direct.set(parent,new Set());direct.get(parent).add(nodes.get(id)?.unitId)}
    for(const parent of nodes.values()){
      if(!parent.unitId)continue;
      for(const child of semanticChildren.get(parent.unitId)||[]){
        if(direct.get(parent.id)?.has(child.id))continue;
        const id=childFrameId(parent.id,child.id),stored=layout.frames[id];
        if(stored?.hidden||stored&&stored.parentFrameId!==parent.id)continue;
        // A hidden default occurrence does not suppress children in other occurrences.
        if(parent.id===primaryId(parent.unitId)&&layout.frames[primaryId(child.id)]?.hidden&&!stored)continue;
        if(nodes.has(id))continue;
        nodes.set(id,{...stored,id,kind:"reference",unitId:child.id,unit:child,derivedFrom:parent.id,parentFrameId:parent.id});
        parents.set(id,parent.id);
      }
    }
  }
  for(const [id,parent] of parents)if(!nodes.has(parent))parents.delete(id);
  assertParents(nodes,f=>parents.get(f.id)??null,"projected visual");
  const byUnit=new Map();for(const f of nodes.values())if(f.unitId){if(!byUnit.has(f.unitId))byUnit.set(f.unitId,[]);byUnit.get(f.unitId).push(f.id)}
  const edges=[];
  for(const r of p.relations){
    const e=layout.edges[r.id]||{};
    const choose=(id,wanted)=>wanted&&nodes.get(wanted)?.unitId===id?wanted:byUnit.get(id)?.[0];
    const from=choose(r.from,e.fromFrameId),to=choose(r.to,e.toFrameId);
    if(from&&to)edges.push({...e,relation:r,relationId:r.id,fromFrameId:from,toFrameId:to});
  }
  return {frames:[...nodes.values()],parents,edges};
}


return {FORMAT,validateModel,auditModel,migrateModel,semanticDescendants,projectScope,primaryId,childFrameId,emptyLayout,validateLayout,migrateLayout,projectFrames};
}
export const {FORMAT,validateModel,auditModel,migrateModel,semanticDescendants,projectScope,primaryId,childFrameId,emptyLayout,validateLayout,migrateLayout,projectFrames}=createFrameDomain();

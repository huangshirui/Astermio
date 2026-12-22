// SPDX-License-Identifier: AGPL-3.0-or-later
// Git storage representation for the current Experience model (not a new domain).
const own = (o,k) => Object.hasOwn(o,k);
const sort = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const canonical = v => Array.isArray(v) ? v.map(canonical) : v && typeof v === "object"
  ? Object.fromEntries(Object.keys(v).sort(sort).map(k=>[k,canonical(v[k])])) : v;
const json = v => JSON.stringify(canonical(v),null,2)+"\n";
const segment = id => {
  if(typeof id!=="string" || !id.length)throw Error("Invalid storage ID");
  return encodeURIComponent(id);
};
export function workspacePath(path) {
  if(typeof path!=="string" || !path || path.length>300 || path.startsWith("/") || path.endsWith("/") ||
     path.split("/").some(p=>!p || p==="." || p===".." || /^\.git$/i.test(p) || /[\\\x00-\x1f]/.test(p)))
    throw Error("Invalid workspace directory");
  return path;
}
export function managedPath(p){
  return /^(workspace\.json|relations\.json|(?:units|schemas|views)\/[^/]+\.json|notes\/[^/]+\.md|layouts\/[^/]+\/(?:default|scopes\/[^/]+)\.json)$/.test(p);
}
export function serializeWorkspace(snapshot,name){
  const {units,relations,schemas,views,...model}=snapshot.model;
  const files=new Map([["workspace.json",json({storageVersion:1,name,model,viewOrder:views.map(x=>x.id)})],
    ["relations.json",json([...relations].sort((a,b)=>sort(a.id,b.id)))]]);
  for(const [kind,items] of [["units",units],["schemas",schemas],["views",views]])for(const item of items){
    const {notes,...data}=item;
    files.set(kind+"/"+segment(item.id)+".json",json(kind==="units"?data:item));
    if(kind==="units"&&notes!==undefined)files.set("notes/"+segment(item.id)+".md",notes);
  }
  for(const [k,layout] of Object.entries(snapshot.layouts)){
    const [view,scope]=JSON.parse(k);
    files.set("layouts/"+segment(view)+"/"+(scope?"scopes/"+segment(scope):"default")+".json",json(layout));
  }
  return files;
}
export function parseWorkspace(files){
  const parse = p=>{if(!files.has(p))throw Error("Missing "+p);try{return JSON.parse(files.get(p))}catch{throw Error("Invalid JSON: "+p)}};
  const meta=parse("workspace.json");
  if(meta.storageVersion!==1||typeof meta.name!=="string"||!meta.name.trim()||!meta.model||meta.model.formatVersion!==3||
    !Array.isArray(meta.viewOrder)||meta.viewOrder.some(x=>typeof x!=="string"||!x.trim())||new Set(meta.viewOrder).size!==meta.viewOrder.length||meta.name.length>100)throw Error("Unsupported GitHub workspace format");
  const model={...meta.model,units:[],relations:parse("relations.json"),schemas:[],views:[]},layouts=Object.create(null);
  const sorted=[...files.keys()].sort(sort);
  for(const p of sorted){
    const match=/^(units|schemas|views)\/([^/]+)\.json$/.exec(p);
    if(match){const data=parse(p);if(segment(data.id)!==match[2])throw Error("File ID mismatch: "+p);
      if(match[1]==="units"){if(own(data,"notes"))throw Error("Unit notes must be stored as Markdown");const note="notes/"+match[2]+".md";if(files.has(note))data.notes=files.get(note)}
      model[match[1]].push(data);continue}
    const layout=/^layouts\/([^/]+)\/(default|scopes\/([^/]+))\.json$/.exec(p);
    if(layout){const [v,s]=[decodeURIComponent(layout[1]),layout[3]?decodeURIComponent(layout[3]):""];
      if(segment(v)!==layout[1]||s&&segment(s)!==layout[3])throw Error("Noncanonical layout path");
      layouts[JSON.stringify([v,s])]=parse(p)}
  }
  for(const p of sorted.filter(p=>p.startsWith("notes/")))if(!files.has("units/"+p.slice(6,-3)+".json"))throw Error("Orphan notes: "+p);
  // Keep explicit View tab order; AI can add independent View files without editing manifest.
  const order=new Map(meta.viewOrder.map((v,i)=>[v,i]));
  model.views.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity)||sort(a.id,b.id));
  return {name:meta.name,model,layouts};
}
export function diffFiles(before,after){
  const additions=[],deletions=[];
  for(const [path,contents] of after)if(before.get(path)!==contents)additions.push({path,contents});
  for(const path of before.keys())if(!after.has(path))deletions.push({path});
  return {additions,deletions};
}
// Three-way merge by logical object/file, not by line. Independent relation IDs merge
// even though their physical storage is a single file.
export function mergeFiles(base,local,remote){
  const result=new Map(remote),conflicts=[];
  const mergeValue=(b,l,r,path)=>{
    if(l===b||l===r)return r;if(r===b)return l;
    conflicts.push(path);return r;
  };
  for(const path of new Set([...base.keys(),...local.keys(),...remote.keys()])){
    let value;
    if(path==="relations.json"&&[base,local,remote].every(m=>m.has(path))){
      const [b,l,r]=[base,local,remote].map(m=>new Map(JSON.parse(m.get(path)).map(x=>[x.id,json(x)])));
      const merged=[];
      for(const id of [...new Set([...b.keys(),...l.keys(),...r.keys()])].sort(sort)){
        const v=mergeValue(b.get(id),l.get(id),r.get(id),path+" / "+id);
        if(v!==undefined)merged.push(JSON.parse(v));
      }value=json(merged);
    }else value=mergeValue(base.get(path),local.get(path),remote.get(path),path);
    if(value===undefined)result.delete(path);else result.set(path,value);
  }
  return {files:result,conflicts};
}

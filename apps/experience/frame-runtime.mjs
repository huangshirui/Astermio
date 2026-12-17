// SPDX-License-Identifier: AGPL-3.0-or-later
import { createFrameDomain } from "./frame-domain.mjs";

// Flat editing keys allow per-frame history patches; persisted Layout is canonical.
export function createFrameRuntime(domain){
  const {primaryId,emptyLayout,validateLayout,projectFrames,projectRelationEdges}=domain;
  const edgeKey=id=>":edge:"+id;
  function unpack(layout){
    if(layout.formatVersion!==3)throw Error("Layout migration required before editing");
    return Object.fromEntries([...Object.entries(layout.frames),...Object.entries(layout.edges).map(([id,e])=>[edgeKey(id),e])]);
  }
  // Removing a display instance must not move its surviving descendants. Walk
  // removed ancestors, adding their relative offsets before reconnecting the child.
  function removeFrames(data,ids,hidePrimary=false){
    const removed=new Set(ids),next={...data};
    for(const [id,f] of Object.entries(data)){
      if(!f||id.startsWith(":edge:")||removed.has(id)||!removed.has(f.parentFrameId))continue;
      let parent=f.parentFrameId,x=f.x??0,y=f.y??0,seen=new Set();
      while(removed.has(parent)&&!seen.has(parent)){
        seen.add(parent);const p=data[parent];x+=p?.x??0;y+=p?.y??0;parent=p?.parentFrameId??null;
      }
      next[id]={...f,parentFrameId:removed.has(parent)?null:parent??null,x,y};
    }
    for(const id of removed){const f=data[id];if(hidePrimary&&(f?.kind==="primary"||f?.derivedFrom))next[id]={...f,hidden:true};else delete next[id]}
    for(const [key,e] of Object.entries(data)){
      if(!key.startsWith(":edge:")||!e)continue;const n={...e};let changed=false;
      for(const [k,anchor] of [["fromFrameId","source"],["toFrameId","target"]])if(removed.has(e[k])){delete n[k];delete n[anchor];changed=true}
      if(e.routes){const routes=Object.fromEntries(Object.entries(e.routes).filter(([,r])=>!removed.has(r.fromFrameId)&&!removed.has(r.toFrameId)));if(Object.keys(routes).length!==Object.keys(e.routes).length){n.routes=routes;changed=true}}
      if(changed)next[key]=n;
    }
    return next;
  }
  function pack(data,model){
    const layout=emptyLayout(),units=new Set(model.units.map(u=>u.id)),rels=new Map(model.relations.map(r=>[r.id,r]));
    const gone=Object.entries(data).filter(([id,f])=>f&&!id.startsWith(":edge:")&&f.kind!=="visual"&&!units.has(f.unitId)).map(([id])=>id);if(gone.length)data=removeFrames(data,gone);
    for(const [id,f] of Object.entries(data)){
      if(!f||id.startsWith(":edge:"))continue;
      if(f.kind==="visual"||units.has(f.unitId))layout.frames[id]={...f};
    }
    const frameUnit=id=>layout.frames[id]?.unitId??(id?.startsWith("primary:")&&units.has(id.slice(8))?id.slice(8):null);
    const exists=id=>Object.hasOwn(layout.frames,id)||!!frameUnit(id);
    for(const f of Object.values(layout.frames))if(f.parentFrameId&&!exists(f.parentFrameId))f.parentFrameId=null;
    for(const [key,e] of Object.entries(data)){
      if(!key.startsWith(":edge:")||!e)continue;
      const id=key.slice(6),r=rels.get(id);if(!r)continue;
      const copy={...e};
      for(const [k,u,a] of [["fromFrameId",r.from,"source"],["toFrameId",r.to,"target"]])
        if(copy[k]!=null&&frameUnit(copy[k])!==u){delete copy[k];delete copy[a];}
      if(copy.routes)copy.routes=Object.fromEntries(Object.entries(copy.routes).filter(([,route])=>frameUnit(route.fromFrameId)===r.from&&frameUnit(route.toFrameId)===r.to));
      layout.edges[id]=copy;
    }
    validateLayout(layout,model);return layout;
  }
  function projection(model,view,scope,data){
    const projected=projectFrames(model,view,scope,pack(data,model));
    const units=projected.frames.map(f=>({
      ...f.unit,id:f.id,unitId:f.unitId,
      name:f.unit?.name??f.title,type:f.unit?.type??"Group",
      properties:f.unit?.properties??{},frameKind:f.kind,derivedFrom:f.derivedFrom
    }));
    return {units,parents:projected.parents,semanticRelations:projected.relations,relations:projected.edges.map(edgeOccurrence)};
  }
  function edgeOccurrence(e){return {...e.relation,unitFrom:e.relation.from,unitTo:e.relation.to,from:e.fromFrameId,to:e.toFrameId,instanceKey:e.instanceKey,route:{source:e.source,target:e.target,label:e.label}}}
  function relationInstances(p,visible,data,distance){
    const layouts=Object.fromEntries(p.semanticRelations.map(r=>[r.id,data[edgeKey(r.id)]||{}]));
    return projectRelationEdges(p.semanticRelations,p.units,p.parents,layouts,visible,distance).map(edgeOccurrence);
  }
  function frameRecord(frame,old={},patch={}){
    return {...old,kind:frame.frameKind,unitId:frame.unitId,...(frame.derivedFrom?{derivedFrom:frame.derivedFrom}:{}),...(frame.frameKind==="visual"?{title:frame.name}:{}),...patch};
  }
  return {unpack,pack,projection,relationInstances,frameRecord,edgeKey,removeFrames};
}
export const runtime=createFrameRuntime(createFrameDomain());

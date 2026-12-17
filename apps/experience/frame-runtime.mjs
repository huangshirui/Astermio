// SPDX-License-Identifier: AGPL-3.0-or-later
import { createFrameDomain } from "./frame-domain.mjs";

// Flat editing keys allow per-frame history patches; persisted Layout is canonical.
export function createFrameRuntime(domain){
  const {primaryId,emptyLayout,validateLayout,projectFrames}=domain;
  const edgeKey=id=>":edge:"+id;
  function unpack(layout){
    if(layout.formatVersion!==3)throw Error("Layout migration required before editing");
    return Object.fromEntries([...Object.entries(layout.frames),...Object.entries(layout.edges).map(([id,e])=>[edgeKey(id),e])]);
  }
  function pack(data,model){
    const layout=emptyLayout(),units=new Set(model.units.map(u=>u.id)),rels=new Map(model.relations.map(r=>[r.id,r]));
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
      layout.edges[id]=copy;
    }
    validateLayout(layout,model);return layout;
  }
  function projection(model,view,scope,data){
    const projected=projectFrames(model,view,scope,pack(data,model));
    const units=projected.frames.map(f=>({
      ...f.unit,id:f.id,unitId:f.unitId,
      name:f.unit?.name??f.title,type:f.unit?.type??"Group",
      properties:f.unit?.properties??{},frameKind:f.kind
    }));
    return {units,parents:projected.parents,relations:projected.edges.map(e=>({...e.relation,unitFrom:e.relation.from,unitTo:e.relation.to,from:e.fromFrameId,to:e.toFrameId}))};
  }
  function frameRecord(frame,old={},patch={}){
    return {...old,kind:frame.frameKind,unitId:frame.unitId,...(frame.frameKind==="visual"?{title:frame.name}:{}),...patch};
  }
  return {unpack,pack,projection,frameRecord,edgeKey};
}
export const runtime=createFrameRuntime(createFrameDomain());

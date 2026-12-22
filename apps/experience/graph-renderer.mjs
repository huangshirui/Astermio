// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure projection/layout helpers for the semantic graph. No Canvas frames,
// persistence, DOM, or domain mutations are used by these functions.
export function createGraphRuntime(){
  const palette=["#4f46e5","#0f766e","#b45309","#9d174d","#0369a1","#7c3aed","#15803d","#be123c","#475569","#a16207","#0e7490","#9333ea"];
  const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0};
  const color=(value)=>palette[hash(value)%palette.length];
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  // Traverse incoming and outgoing relations equally when calculating hops;
  // the displayed edges retain their original direction and identity.
  function topology(model,{hierarchy=false,relationType="",centerId,depth=2}={}){
    const nodes=[...new Map(model.units.map(u=>[u.id,u])).values()],ids=new Set(nodes.map(n=>n.id));
    if(!ids.has(centerId))return {nodes:[],edges:[],levels:new Map()};
    const edges=model.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!relationType||r.type===relationType))
      .map(r=>({key:JSON.stringify(["relation",r.id]),id:r.id,from:r.from,to:r.to,type:r.type,hierarchy:false}));
    if(hierarchy)for(const u of nodes)if(ids.has(u.parentId))
      edges.push({key:JSON.stringify(["parent",u.id]),id:u.id,from:u.parentId,to:u.id,type:null,hierarchy:true});
    const adjacent=new Map(nodes.map(u=>[u.id,new Set()]));for(const e of edges){adjacent.get(e.from).add(e.to);adjacent.get(e.to).add(e.from)}
    const levels=new Map([[centerId,0]]);let frontier=[centerId];
    for(let i=0;i<clamp(Math.trunc(Number(depth)||2),2,5)&&frontier.length;i++){const next=[];for(const id of frontier)for(const other of adjacent.get(id))if(!levels.has(other)){levels.set(other,i+1);next.push(other)}frontier=next}
    return {nodes:nodes.filter(u=>levels.has(u.id)),edges:edges.filter(e=>levels.has(e.from)&&levels.has(e.to)),levels};
  }
  // A deterministic, bounded-iteration force layout. Nearby repulsive forces
  // use a spatial hash, so large projections avoid a full all-pairs scan.
  // Springs connect actual edges; changing a graph never changes model data.
  function positions(nodes,edges,levels,centerId){
    // Start each hop on a separate ring with room for labels; force refinement
    // brings connected nodes closer while preserving a pinned center.
    const layers=new Map();for(const u of nodes){const l=levels.get(u.id)||0;if(!layers.has(l))layers.set(l,[]);layers.get(l).push(u)}
    const list=[];let rad=0;
    for(const [level,items] of [...layers].sort((a,b)=>a[0]-b[0])){
      if(level===0){list.push({id:items[0].id,x:0,y:0,vx:0,vy:0,rad:0});continue}
      rad=Math.max(rad+135,items.length*90/(Math.PI*2));for(const [i,u] of items.entries()){const angle=i*2*Math.PI/items.length+level*.927;list.push({id:u.id,x:Math.cos(angle)*rad,y:Math.sin(angle)*rad,vx:0,vy:0,rad})}
    }
    const byId=new Map(list.map(n=>[n.id,n])),links=edges.map(e=>[byId.get(e.from),byId.get(e.to)]).filter(([a,b])=>a&&b&&a!==b);
    const cell=150,iterations=list.length>1000?24:list.length>350?50:100;
    for(let step=0;step<iterations;step++){
      const cooling=1-step/iterations;const bins=new Map();
      for(const n of list){n.vx*=.55;n.vy*=.55;const key=Math.floor(n.x/cell)+","+Math.floor(n.y/cell);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(n)}
      for(const a of list){
        const gx=Math.floor(a.x/cell),gy=Math.floor(a.y/cell);
        for(let x=gx-1;x<=gx+1;x++)for(let y=gy-1;y<=gy+1;y++)for(const b of bins.get(x+","+y)||[]){
          if(a===b)continue;const dx=a.x-b.x,dy=a.y-b.y,d=Math.max(.1,Math.hypot(dx,dy));if(d>240)continue;
          const f=5500/(d*d)+Math.max(0,100-d)*.13;a.vx+=dx/d*f;a.vy+=dy/d*f;
        }
      }
      for(const [a,b] of links){const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),f=clamp((d-150)*.018,-5,6);a.vx+=dx/d*f;a.vy+=dy/d*f;b.vx-=dx/d*f;b.vy-=dy/d*f}
      for(const n of list){if(n.id===centerId){n.x=n.y=n.vx=n.vy=0;continue}const r=Math.max(1,Math.hypot(n.x,n.y)),f=clamp((n.rad-r)*.009,-3,3);n.vx+=n.x/r*f;n.vy+=n.y/r*f;const speed=Math.max(1,Math.hypot(n.vx,n.vy)/18);n.x+=n.vx/speed*cooling;n.y+=n.vy/speed*cooling}
    }
    return new Map(list.map(n=>[n.id,{x:n.x,y:n.y}]));
  }
  // Parallel and reversed relations use distinct curved lanes. Self-relations
  // have their own visible loop. A hierarchy edge is never a fake Relation.
  function edgePaths(edges,points,radius=19){
    const groups=new Map();
    for(const e of edges){const pair=JSON.stringify([e.from,e.to].sort());if(!groups.has(pair))groups.set(pair,[]);groups.get(pair).push(e)}
    const result=new Map();
    for(const group of groups.values())group.forEach((e,i)=>{
      const a=points.get(e.from),b=points.get(e.to);if(!a||!b)return;
      if(e.from===e.to){const h=47+i*16;result.set(e.key,{d:`M ${a.x-12} ${a.y-15} C ${a.x-h} ${a.y-h*1.7} ${a.x+h} ${a.y-h*1.7} ${a.x+12} ${a.y-15}`,x:a.x,y:a.y-h*1.25});return}
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.1,Math.hypot(dx,dy)),ux=dx/d,uy=dy/d;
      const lane=(i-(group.length-1)/2)*30*(e.from<e.to?1:-1),cx=(a.x+b.x)/2-uy*lane,cy=(a.y+b.y)/2+ux*lane;
      const da=Math.max(1,Math.hypot(cx-a.x,cy-a.y)),db=Math.max(1,Math.hypot(cx-b.x,cy-b.y));
      const sx=a.x+(cx-a.x)/da*radius,sy=a.y+(cy-a.y)/da*radius,tx=b.x+(cx-b.x)/db*(radius+4),ty=b.y+(cy-b.y)/db*(radius+4);
      result.set(e.key,{d:`M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`,x:(sx+2*cx+tx)/4,y:(sy+2*cy+ty)/4-5});
    });
    return result;
  }
  function tweenPoints(from,to,fraction){
    return new Map([...to].map(([id,p])=>{const a=from.get(id)||{x:p.x*.65,y:p.y*.65};return [id,{x:a.x+(p.x-a.x)*fraction,y:a.y+(p.y-a.y)*fraction}]}));
  }
  function dragPoints(base,edges,id,dx,dy,centerId){
    const neighbors=new Set();for(const e of edges){if(e.from===id)neighbors.add(e.to);if(e.to===id)neighbors.add(e.from)}
    return new Map([...base].map(([key,p])=>{
      const strength=key===id?1:key!==centerId&&neighbors.has(key)?.24:0;
      return [key,{x:p.x+dx*strength,y:p.y+dy*strength}];
    }));
  }
  return {topology,positions,edgePaths,tweenPoints,dragPoints,color,clamp};
}

// The panel is mounted in the same workspace as Notes, not as a Renderer.
// All exploration state is transient, never part of the Model or Layout.
export function mountUnitGraph(runtime,{host,model,state,t,onCenter,guard}){
  const {topology,positions,edgePaths,tweenPoints,dragPoints,color,clamp}=runtime;
  const html=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
  const ns="http://www.w3.org/2000/svg",svg=(tag,attrs={})=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
  const button=(label,fn,id)=>{const b=html("button","",label);b.type="button";if(id)b.id=id;b.title=label;b.onclick=fn;return b};
  const choose=(id,items,value,label)=>{const el=html("select");el.id=id;el.title=label;el.setAttribute("aria-label",label);for(const [k,name] of items){const o=html("option","",name);o.value=k;el.append(o)}el.value=value;return el};
  const units=new Map(model.units.map(u=>[u.id,u])),types=[...new Set(model.relations.map(r=>r.type))].sort();
  if(state.relationType&&!types.includes(state.relationType))state.relationType="";
  if(!state.camera)state.camera={x:0,y:0,z:1};
  const root=html("section","unitGraphRoot"),tools=html("div","unitGraphTools");
  const depthLabel=html("label","unitGraphDepth",t("Depth")),depth=choose("graphDepth",[[2,t("2 hops")],[3,t("3 hops")],[4,t("4 hops")],[5,t("5 hops")]],state.depth,t("Depth"));depthLabel.append(depth);
  depth.onchange=()=>{state.depth=Number(depth.value);draw(true)};
  const relFilter=choose("graphRelationFilter",[["",t("All relation types")],...types.map(r=>[r,r])],state.relationType,t("Filter relation types"));relFilter.onchange=()=>{state.relationType=relFilter.value;draw(true)};
  const hierarchyLabel=html("label","unitGraphHierarchy"),hierarchy=html("input");hierarchy.type="checkbox";hierarchy.id="graphHierarchy";hierarchy.checked=state.hierarchy;hierarchy.onchange=()=>{state.hierarchy=hierarchy.checked;draw(true)};hierarchyLabel.append(hierarchy,document.createTextNode(t("Hierarchy")));
  const summary=html("span","unitGraphSummary");
  tools.append(depthLabel,relFilter,hierarchyLabel,summary);
  const stage=html("div","unitGraphStage"),paper=svg("svg",{class:"unitGraphPaper",role:"group","aria-label":t("Relationship graph")}),world=svg("g",{class:"unitGraphWorld"}),defs=svg("defs"),edgeLayer=svg("g",{class:"unitGraphEdges"}),nodeLayer=svg("g",{class:"unitGraphNodes"});
  world.append(edgeLayer,nodeLayer);paper.append(defs,world);
  const zoomControls=html("div","unitGraphZoom"),minus=button("−",()=>zoom(.8),"graphZoomOut"),zoomLabel=html("span","","100%"),plus=button("+",()=>zoom(1.25),"graphZoomIn"),fitButton=button(t("Fit"),()=>fit(),"graphFit");
  minus.title=t("Zoom out");minus.setAttribute("aria-label",minus.title);plus.title=t("Zoom in");plus.setAttribute("aria-label",plus.title);fitButton.title=t("Fit graph");fitButton.setAttribute("aria-label",fitButton.title);zoomControls.append(minus,zoomLabel,plus,fitButton);
  const legend=html("details","unitGraphLegend"),legendTitle=html("summary","",t("Legend")),legendItems=html("div","unitGraphLegendItems");legend.append(legendTitle,legendItems);
  const warning=html("div","unitGraphWarning"),warningText=html("p"),renderAnyway=button(t("Render graph"),()=>{state.approved=largeKey;draw(true)},"graphRenderAnyway");
  warning.append(warningText,renderAnyway);warning.hidden=true;
  stage.append(paper,zoomControls,legend,warning);root.append(tools,stage);host.append(root);
  let graph,points=new Map(),disposed=false,pan=null,pinch=null,largeKey="",pointers=new Map(),suppressClick=false;
  const nodeElements=new Map(),edgeElements=new Map();
  let animation=0,nodeDrag=null,hoverId=null;
  const reduceMotion=()=>window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true;
  // Keep the animation budget bounded for dense neighborhoods. All the
  // actual nodes and relations are still rendered; pan and zoom remain live.
  const motionSize=()=>!!graph&&graph.nodes.length<=250&&graph.edges.length<=750;
  const typeColor=u=>color("unit:"+u.type),edgeColor=e=>e.hierarchy?"#64748b":color("relation:"+e.type);
  function apply(){const c=state.camera;world.setAttribute("transform",`translate(${c.x} ${c.y}) scale(${c.z})`);zoomLabel.textContent=Math.round(c.z*100)+"%"}
  function paint(display){
    state.displayPoints=display;
    for(const [id,el] of nodeElements){const p=display.get(id);if(p)el.setAttribute("transform",`translate(${p.x} ${p.y})`)}
    const paths=edgePaths(graph.edges,display);
    for(const [key,el] of edgeElements){const p=paths.get(key);if(!p)continue;el.line.setAttribute("d",p.d);el.hit.setAttribute("d",p.d);if(el.label){el.label.setAttribute("x",p.x);el.label.setAttribute("y",p.y)}}
  }
  function stopMotion(settle=false){
    if(animation)cancelAnimationFrame(animation);animation=0;root.dataset.motion="idle";
    if(settle&&graph&&nodeElements.size&&state.displayPoints!==points)paint(points);
  }
  function animate(from,fromCamera,toCamera,duration=720){
    stopMotion();
    if(!motionSize()||reduceMotion()||points.size<2){paint(points);state.camera={...toCamera};apply();return}
    const started=performance.now();root.dataset.motion="settling";
    // A lightly damped response, not a perpetual simulation. Existing nodes
    // retain their last visible positions when changing depth/center.
    const frame=now=>{
      if(disposed)return;
      const p=clamp((now-started)/duration,0,1),f=p>=1?1:1-Math.exp(-7*p)*Math.cos(6*p);
      paint(tweenPoints(from,points,f));
      state.camera={x:fromCamera.x+(toCamera.x-fromCamera.x)*f,y:fromCamera.y+(toCamera.y-fromCamera.y)*f,z:clamp(fromCamera.z+(toCamera.z-fromCamera.z)*f,.015,4)};apply();
      if(p<1)animation=requestAnimationFrame(frame);else{paint(points);state.camera={...toCamera};apply();animation=0;root.dataset.motion="idle"}
    };
    paint(from);state.camera={...fromCamera};apply();animation=requestAnimationFrame(frame);
  }
  function fittedCamera(){
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return null;
    if(!points.size)return {x:w/2,y:h/2,z:1};
    let mx=70,my=62;for(const p of points.values()){mx=Math.max(mx,Math.abs(p.x)+80);my=Math.max(my,Math.abs(p.y)+55)}
    const z=clamp(Math.min((w-30)/(mx*2),(h-72)/(my*2)),.015,1.25);return {x:w/2,y:h/2,z};
  }
  function zoom(f,x=stage.clientWidth/2,y=stage.clientHeight/2){if(warning.hidden===false)return;stopMotion(true);const c=state.camera,z=clamp(c.z*f,.015,4),ratio=z/c.z;c.x=x-(x-c.x)*ratio;c.y=y-(y-c.y)*ratio;c.z=z;apply()}
  function fit(){
    if(!warning.hidden)return;stopMotion(true);const next=fittedCamera();if(next){state.camera=next;apply()}
  }
  function highlight(id){
    if(hoverId===id)return;hoverId=id;root.classList.toggle("unitGraphHasFocus",!!id);
    const connected=new Set([id]);for(const e of graph?.edges||[]){if(e.from===id)connected.add(e.to);if(e.to===id)connected.add(e.from)}
    for(const [key,el] of nodeElements){el.classList.toggle("unitGraphDim",!!id&&!connected.has(key));el.classList.toggle("unitGraphFocused",key===id)}
    for(const [key,el] of edgeElements)el.group.classList.toggle("unitGraphDim",!!id&&el.edge.from!==id&&el.edge.to!==id);
  }
  function addLegend(label,shade,dash=false,relation=false){const item=html("span","unitGraphLegendItem"),dot=html("i",relation?"unitGraphLegendLine":"unitGraphLegendDot");dot.style.color=shade;if(dash)dot.classList.add("dashed");item.append(dot,document.createTextNode(label));legendItems.append(item)}
  function draw(reframe=false){
    stopMotion();const previous=state.displayPoints,previousCamera={...state.camera};nodeDrag=null;hoverId=null;root.classList.remove("unitGraphHasFocus");nodeElements.clear();edgeElements.clear();graph=topology(model,state);
    const total=graph.nodes.length,relations=graph.edges.filter(e=>!e.hierarchy).length,parents=graph.edges.length-relations;
    summary.textContent=t("{units} Units · {relations} Relations",{units:total,relations})+(parents?" · "+t("{count} hierarchy links",{count:parents}):"");
    const signature=JSON.stringify([graph.nodes.map(u=>u.id),graph.edges.map(e=>[e.key,e.from,e.to]),state.centerId,state.depth,state.hierarchy,state.relationType]);
    largeKey=signature;edgeLayer.replaceChildren();nodeLayer.replaceChildren();defs.replaceChildren();legendItems.replaceChildren();
    // Don't silently drop neighbors. Large requests show exact counts and
    // require explicit continuation; lower depth or filter types to narrow.
    const large=total>350||graph.edges.length>1200;
    warning.hidden=!large||state.approved===signature;paper.toggleAttribute("hidden",!warning.hidden);legend.hidden=!warning.hidden;zoomControls.hidden=!warning.hidden;
    if(!warning.hidden){warningText.textContent=t("This neighborhood has {units} units and {edges} links. Rendering may be slow. Reduce depth or filter relation types, or render the full neighborhood.",{units:total,edges:graph.edges.length});return}
    const changed=state.signature!==signature;
    if(changed){state.signature=signature;state.points=positions(graph.nodes,graph.edges,graph.levels,state.centerId);reframe=true}
    root.classList.toggle("unitGraphCanDrag",motionSize());
    points=state.points||new Map();const paths=edgePaths(graph.edges,points),markerIds=new Map();
    function marker(shade){if(markerIds.has(shade))return markerIds.get(shade);const id="unitGraphArrow"+markerIds.size,m=svg("marker",{id,markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:"auto",viewBox:"0 0 7 7"});m.append(svg("path",{d:"M0 0 L7 3.5 L0 7 Z",fill:shade}));defs.append(m);markerIds.set(shade,id);return id}
    for(const e of graph.edges){
      const p=paths.get(e.key);if(!p)continue;const from=units.get(e.from),to=units.get(e.to),shade=edgeColor(e);
      const tip=e.hierarchy?t("Hierarchy: {parent} → {child}",{parent:from.name,child:to.name}):from.name+" → "+to.name+" · "+e.type;
      const g=svg("g",{class:"unitGraphEdge"+(e.hierarchy?" unitGraphParent":""),"data-graph-edge":e.key});if(!e.hierarchy)g.dataset.relation=e.id;else g.dataset.graphHierarchy=e.id;
      const title=svg("title"),line=svg("path",{class:"unitGraphEdgeLine",d:p.d,stroke:shade,"marker-end":`url(#${marker(shade)})`}),hit=svg("path",{class:"unitGraphEdgeHit",d:p.d});title.textContent=tip;g.append(line,hit,title);
      let label=null;if(!e.hierarchy&&graph.edges.length<65){label=svg("text",{class:"unitGraphEdgeLabel",x:p.x,y:p.y,fill:shade});label.textContent=e.type;g.append(label)}
      edgeElements.set(e.key,{group:g,edge:e,line,hit,label});edgeLayer.append(g);
    }
    for(const u of graph.nodes){
      const p=points.get(u.id);if(!p)continue;const isCenter=u.id===state.centerId,level=graph.levels.get(u.id);
      const g=svg("g",{class:"unitGraphNode"+(isCenter?" unitGraphCenter":""),transform:`translate(${p.x} ${p.y})`,tabindex:0,role:"button","aria-label":u.name+" · "+u.type+" · "+(isCenter?t("Center unit"):t("{count} hops",{count:level})),"aria-pressed":String(isCenter),"data-graph-unit":u.id,"data-graph-level":level}),title=svg("title");
      title.textContent=u.name+" · "+u.type;const label=svg("text",{class:"unitGraphNodeLabel",y:33});label.textContent=u.name.length>26?u.name.slice(0,25)+"…":u.name;
      g.append(svg("circle",{class:"unitGraphNodeHalo",r:24}),svg("circle",{class:"unitGraphNodeCircle",r:19,fill:typeColor(u)}),label,title);
      const action=()=>{if(!isCenter&&guard())onCenter(u.id)};g.onclick=action;g.onkeydown=ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();ev.stopPropagation();action()}};
      nodeElements.set(u.id,g);nodeLayer.append(g);
    }
    for(const type of [...new Set(graph.nodes.map(u=>u.type))].sort())addLegend(type,typeColor({type}));
    for(const type of [...new Set(graph.edges.filter(e=>!e.hierarchy).map(e=>e.type))].sort())addLegend(type,edgeColor({type}),false,true);
    if(parents)addLegend(t("Hierarchy"),"#64748b",true,true);
    if(changed){
      const targetCamera=fittedCamera()||previousCamera;
      if(motionSize()&&!reduceMotion()&&points.size>1){
        const start=new Map([...points].map(([id,p])=>[id,previous?.get(id)||{x:p.x*.65,y:p.y*.65}]));
        animate(start,previous?.size?previousCamera:targetCamera,targetCamera);
      }else{paint(points);state.camera=targetCamera;apply()}
    }else if(reframe)fit();else{paint(points);apply()}
  }
  // Desktop right-drag pans; left-click/tap recenters. A left-drag on a
  // node temporarily deflects that node and its direct neighbors instead of
  // changing Canvas positions or saving graph coordinates. Touch pan/pinch
  // remains unchanged.
  paper.addEventListener("pointerover",e=>{if(e.pointerType==="touch"||nodeDrag?.moved)return;const id=e.target.closest?.(".unitGraphNode")?.dataset.graphUnit;if(id)highlight(id)});
  paper.addEventListener("pointerout",e=>{if(nodeDrag?.moved)return;const from=e.target.closest?.(".unitGraphNode"),to=e.relatedTarget?.closest?.(".unitGraphNode");if(from&&from!==to)highlight(to?.dataset.graphUnit||null)});
  paper.addEventListener("focusin",e=>{const node=e.target.closest?.(".unitGraphNode");if(node?.matches(":focus-visible"))highlight(node.dataset.graphUnit)});
  paper.addEventListener("focusout",e=>{if(!e.relatedTarget?.closest?.(".unitGraphNode"))highlight(null)});
  paper.addEventListener("click",e=>{if(suppressClick){e.stopImmediatePropagation();suppressClick=false}},true);
  paper.addEventListener("contextmenu",e=>e.preventDefault());
  paper.addEventListener("wheel",e=>{e.preventDefault();const r=paper.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top)},{passive:false});
  paper.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="touch"&&e.button!==2){
      suppressClick=false;const id=e.target.closest?.(".unitGraphNode")?.dataset.graphUnit;
      if(e.button===0&&id&&motionSize())nodeDrag={id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,moved:false,base:null};
      return;
    }
    if(e.button===2)e.preventDefault();suppressClick=false;stopMotion(true);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=pointers.values(),r=paper.getBoundingClientRect();pinch={d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};pan=null;for(const id of pointers.keys())try{paper.setPointerCapture(id)}catch{};suppressClick=true;return}
    pan={id:e.pointerId,x:e.clientX,y:e.clientY,cx:state.camera.x,cy:state.camera.y,moved:false};if(e.button===2)paper.setPointerCapture(e.pointerId);
  });
  paper.addEventListener("pointermove",e=>{
    if(nodeDrag?.pointerId===e.pointerId){
      const dx=e.clientX-nodeDrag.x,dy=e.clientY-nodeDrag.y;if(!nodeDrag.moved&&Math.hypot(dx,dy)<4)return;
      if(!nodeDrag.moved){nodeDrag.moved=true;stopMotion(false);nodeDrag.base=state.displayPoints||points;paper.setPointerCapture(e.pointerId);highlight(nodeDrag.id);root.dataset.motion="dragging"}
      suppressClick=true;paint(dragPoints(nodeDrag.base,graph.edges,nodeDrag.id,dx/state.camera.z,dy/state.camera.z,state.centerId));return;
    }
    if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&pointers.size===2){const [a,b]=pointers.values(),r=paper.getBoundingClientRect(),x=(a.x+b.x)/2-r.left,y=(a.y+b.y)/2-r.top,d=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));state.camera.x+=x-pinch.x;state.camera.y+=y-pinch.y;zoom(d/pinch.d,x,y);pinch={d,x,y};return}
    if(!pan||pan.id!==e.pointerId)return;const dx=e.clientX-pan.x,dy=e.clientY-pan.y;if(!pan.moved&&Math.hypot(dx,dy)<4)return;
    pan.moved=true;suppressClick=true;try{paper.setPointerCapture(e.pointerId)}catch{};state.camera.x=pan.cx+dx;state.camera.y=pan.cy+dy;apply();paper.classList.add("unitGraphPanning");
  });
  function end(e){
    if(nodeDrag?.pointerId===e.pointerId){const moved=nodeDrag.moved;nodeDrag=null;
      if(moved){const from=state.displayPoints||points,camera={...state.camera};highlight(null);suppressClick=true;animate(from,camera,camera,560);setTimeout(()=>{suppressClick=false},200)}return;
    }
    pointers.delete(e.pointerId);if(!pointers.size){pinch=null;pan=null;paper.classList.remove("unitGraphPanning");setTimeout(()=>{suppressClick=false},200)}else if(pinch){pinch=null;pan=null}
  }
  paper.addEventListener("pointerup",end);paper.addEventListener("pointercancel",end);
  let lastSize={w:stage.clientWidth,h:stage.clientHeight};
  const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>{if(disposed)return;const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;if(!lastSize.w||!lastSize.h)fit();else if(lastSize.w!==w||lastSize.h!==h){if(animation)fit();else{state.camera.x+=(w-lastSize.w)/2;state.camera.y+=(h-lastSize.h)/2;apply()}}lastSize={w,h}}):null;
  ro?.observe(stage);draw(!state.signature);
  return {dispose(){disposed=true;stopMotion();ro?.disconnect()}};
}

export const UNIT_GRAPH_CSS=`
#graphPanel{position:absolute;z-index:1600;right:384px;top:60px;bottom:12px;width:min(1000px,calc(100% - 408px));background:white;border:1px solid #d9e0ec;border-radius:12px;box-shadow:0 12px 40px #22375022;display:flex;flex-direction:column;overflow:hidden}
#graphPanel[hidden],#graphPanel [hidden]{display:none!important}
.graphEntry{display:flex;align-items:center;gap:8px;width:100%;text-align:left;margin:10px 0;padding:11px;border:1px solid #dce2ec;border-radius:7px;background:white}
.graphEntry .noteOpen{margin-left:auto}
.unitGraphRoot{display:flex;flex:1;flex-direction:column;min-height:0;min-width:0}
.unitGraphTools{display:flex;gap:7px;align-items:center;flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid #e5e9f0;background:white}
.unitGraphTools select{max-width:180px}
.unitGraphDepth,.unitGraphHierarchy{display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:12px}
.unitGraphSummary{font-size:11px;color:#66758b;margin-left:auto;white-space:nowrap}
.unitGraphStage{flex:1;min-height:0;position:relative;overflow:hidden;background:#fff}
.unitGraphPaper{display:block;width:100%;height:100%;touch-action:none;user-select:none}
.unitGraphPanning{cursor:grabbing}
.unitGraphNode{cursor:pointer;outline:none;transition:opacity 150ms ease}
.unitGraphCanDrag .unitGraphNode{cursor:grab}
.unitGraphRoot[data-motion="dragging"] .unitGraphPaper,.unitGraphRoot[data-motion="dragging"] .unitGraphNode{cursor:grabbing}
.unitGraphEdge{transition:opacity 150ms ease}
.unitGraphHasFocus .unitGraphDim{opacity:.16}
.unitGraphHasFocus .unitGraphEdge:not(.unitGraphDim) .unitGraphEdgeLine{stroke-opacity:1;stroke-width:2.1}
.unitGraphFocused .unitGraphNodeHalo{stroke:#5754cb;stroke-width:2}
.unitGraphNodeHalo{fill:white;stroke:transparent;stroke-width:2}
.unitGraphCenter .unitGraphNodeHalo{stroke:#5754cb;stroke-width:3}
.unitGraphNode:focus-visible .unitGraphNodeHalo,.unitGraphNode:hover .unitGraphNodeHalo{stroke:#5754cb;stroke-width:2}
.unitGraphNodeCircle{stroke:white;stroke-width:1.5}
.unitGraphNodeLabel{font-size:12px;font-weight:500;fill:#253248;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round;pointer-events:none}
.unitGraphCenter .unitGraphNodeLabel{font-weight:700;font-size:14px}
.unitGraphEdgeLine{fill:none;stroke-width:1.45;stroke-opacity:.62;pointer-events:none}
.unitGraphParent .unitGraphEdgeLine{stroke-dasharray:5 4}
.unitGraphEdgeHit{fill:none;stroke:transparent;stroke-width:12;pointer-events:stroke}
.unitGraphEdge:hover .unitGraphEdgeLine{stroke-width:3;stroke-opacity:1}
.unitGraphEdgeLabel{font-size:10px;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round;pointer-events:none}
.unitGraphZoom{position:absolute;bottom:12px;right:12px;display:flex;gap:4px;align-items:center;border:1px solid #dbe2ef;border-radius:8px;padding:4px;background:white;box-shadow:0 4px 16px #23365314}
.unitGraphZoom button{border:0;padding:5px 8px}
.unitGraphZoom span{font-size:11px;color:#6b7890;min-width:36px;text-align:center}
.unitGraphLegend{position:absolute;bottom:12px;left:12px;border:1px solid #dbe2ef;border-radius:8px;background:white;padding:6px 10px;max-width:50%;box-shadow:0 4px 16px #23365314}
.unitGraphLegend summary{cursor:pointer;font-size:12px}
.unitGraphLegendItems{display:flex;gap:7px;flex-wrap:wrap;max-height:130px;overflow:auto;padding-top:6px}
.unitGraphLegendItem{display:inline-flex;gap:5px;align-items:center;font-size:11px;overflow-wrap:anywhere}
.unitGraphLegendDot{width:9px;height:9px;border-radius:50%;background:currentColor}
.unitGraphLegendLine{width:17px;border-bottom:2px solid currentColor}
.unitGraphLegendLine.dashed{border-bottom-style:dashed}
.unitGraphWarning{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);max-width:420px;width:90%;padding:18px;border:1px solid #d9e0ec;border-radius:10px;background:white;text-align:center;line-height:1.5}
.unitGraphWarning p{margin:0 0 12px}
@media(prefers-reduced-motion:reduce){.unitGraphNode,.unitGraphEdge{transition:none}}
@media(max-width:900px){
 #graphPanel{position:fixed;inset:0;width:100%;height:100dvh;border:0;border-radius:0;z-index:4000}
 .unitGraphTools{padding:8px;gap:6px}
 .unitGraphTools select{max-width:150px;min-height:38px}
 .unitGraphSummary{flex-basis:100%;margin-left:0}
 .unitGraphZoom button{min-width:38px;min-height:38px}
}
`;

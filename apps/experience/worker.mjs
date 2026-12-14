// SPDX-License-Identifier: AGPL-3.0-or-later
// V0.1 experimental workbench; synthetic fixtures only.
const SEED={
  "units": [
    {
      "id": "product",
      "name": "Example Platform",
      "type": "Product",
      "properties": {
        "description": "Synthetic example"
      }
    },
    {
      "id": "activity",
      "name": "Activity",
      "type": "Model",
      "properties": {
        "category": "Baseline",
        "origin": "Internal"
      }
    },
    {
      "id": "goal",
      "name": "Goal",
      "type": "Model",
      "properties": {
        "category": "Baseline",
        "origin": "Internal"
      }
    },
    {
      "id": "note",
      "name": "Note",
      "type": "Model",
      "properties": {
        "category": "Ordinary",
        "origin": "Internal"
      }
    },
    {
      "id": "calendarevent",
      "name": "CalendarEvent",
      "type": "Model",
      "properties": {
        "category": "Ordinary",
        "origin": "External"
      }
    },
    {
      "id": "title",
      "name": "title",
      "type": "Field",
      "properties": {
        "dataType": "Text"
      }
    },
    {
      "id": "target",
      "name": "target",
      "type": "Field",
      "properties": {
        "dataType": "Number"
      }
    },
    {
      "id": "created",
      "name": "created_at",
      "type": "Field",
      "properties": {
        "dataType": "DateTime",
        "shared": true
      }
    },
    {
      "id": "search",
      "name": "Search",
      "type": "Capability",
      "properties": {}
    },
    {
      "id": "provider",
      "name": "Calendar Provider",
      "type": "Provider",
      "properties": {}
    }
  ],
  "relations": [
    {
      "id": "r0",
      "from": "product",
      "to": "activity",
      "type": "contains",
      "properties": {}
    },
    {
      "id": "r1",
      "from": "product",
      "to": "goal",
      "type": "contains",
      "properties": {}
    },
    {
      "id": "r2",
      "from": "product",
      "to": "note",
      "type": "contains",
      "properties": {}
    },
    {
      "id": "r3",
      "from": "product",
      "to": "calendarevent",
      "type": "contains",
      "properties": {}
    },
    {
      "id": "r4",
      "from": "activity",
      "to": "title",
      "type": "defines_field",
      "properties": {}
    },
    {
      "id": "r5",
      "from": "goal",
      "to": "target",
      "type": "defines_field",
      "properties": {}
    },
    {
      "id": "r6",
      "from": "activity",
      "to": "created",
      "type": "uses_field",
      "properties": {}
    },
    {
      "id": "r7",
      "from": "goal",
      "to": "created",
      "type": "uses_field",
      "properties": {}
    },
    {
      "id": "r8",
      "from": "activity",
      "to": "goal",
      "type": "relates_to",
      "properties": {}
    },
    {
      "id": "r9",
      "from": "activity",
      "to": "search",
      "type": "supports",
      "properties": {}
    },
    {
      "id": "r10",
      "from": "goal",
      "to": "search",
      "type": "supports",
      "properties": {}
    },
    {
      "id": "r11",
      "from": "calendarevent",
      "to": "provider",
      "type": "provided_by",
      "properties": {}
    }
  ],
  "schemas": [
    {
      "id": "Model",
      "fields": {
        "category": {
          "type": "Text"
        },
        "origin": {
          "type": "Text"
        }
      }
    },
    {
      "id": "Field",
      "fields": {
        "dataType": {
          "type": "Text"
        },
        "shared": {
          "type": "Boolean"
        }
      }
    }
  ],
  "views": [
    {
      "id": "all",
      "name": "全景",
      "types": [],
      "relations": [],
      "relatedOnly": false
    },
    {
      "id": "fields",
      "name": "模型字段",
      "types": [
        "Model",
        "Field"
      ],
      "relations": [
        "defines_field",
        "uses_field"
      ],
      "relatedOnly": false
    },
    {
      "id": "relations",
      "name": "模型关联",
      "types": [
        "Model"
      ],
      "relations": [
        "relates_to"
      ],
      "relatedOnly": false
    },
    {
      "id": "shared",
      "name": "公共能力与字段",
      "types": [
        "Model",
        "Field",
        "Capability"
      ],
      "relations": [
        "uses_field",
        "supports"
      ],
      "relatedOnly": true
    },
    {
      "id": "category",
      "name": "模型分类",
      "types": [
        "Model"
      ],
      "relations": [],
      "relatedOnly": false
    },
    {
      "id": "external",
      "name": "外部 Provider",
      "types": [
        "Model",
        "Provider"
      ],
      "relations": [
        "provided_by"
      ],
      "relatedOnly": true
    }
  ]
};
function validate(m){const obj=x=>x&&typeof x==="object"&&!Array.isArray(x),str=x=>typeof x==="string"&&x.trim()!=="";if(!obj(m)||!["units","relations","schemas","views"].every(k=>Array.isArray(m[k])))return "Invalid model collections";if(!m.views.length)return "At least one view required";for(const k of ["units","relations","schemas","views"]){const ids=new Set();for(const x of m[k]){if(!obj(x)||!str(x.id)||ids.has(x.id)||(k==="views"&&!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)))return "Invalid or duplicate "+k+" id";ids.add(x.id)}}const ids=new Set(m.units.map(x=>x.id));const kinds=["Text","Number","Boolean","Date","DateTime","JSON"];for(const s of m.schemas){if(!obj(s.fields))return "Invalid schema fields";for(const f of Object.values(s.fields))if(!kinds.includes(f?.type))return "Unknown field type"}for(const u of m.units){if(!str(u.name)||!str(u.type)||!obj(u.properties))return "Invalid unit";for(const [k,f] of Object.entries(m.schemas.find(s=>s.id===u.type)?.fields||{})){const v=u.properties[k];if(v==null){if(f.required)return u.name+": "+k+" required";continue}if(!(f.type==="Text"?typeof v==="string":f.type==="Number"?typeof v==="number"&&Number.isFinite(v):f.type==="Boolean"?typeof v==="boolean":f.type==="Date"?typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v)):f.type==="DateTime"?typeof v==="string"&&!isNaN(Date.parse(v)):true))return u.name+": "+k+" type mismatch"}}for(const r of m.relations)if(!ids.has(r.from)||!ids.has(r.to)||!str(r.type)||!obj(r.properties))return "Invalid relation "+r.id;for(const v of m.views)if(!str(v.name)||!Array.isArray(v.types)||!v.types.every(str)||!Array.isArray(v.relations)||!v.relations.every(str)||typeof v.relatedOnly!=="boolean")return "Invalid view "+v.id;return null}
function project(m,v){let units=m.units.filter(u=>!v.types.length||v.types.includes(u.type));const ids=new Set(units.map(u=>u.id));const relations=m.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!v.relations.length||v.relations.includes(r.type)));if(v.relatedOnly){const used=new Set(relations.flatMap(r=>[r.from,r.to]));units=units.filter(u=>used.has(u.id))}return {units,relations}}
function selfTest(){let n=0;const a=(x,s)=>{if(!x)throw Error(s);n++};a(!validate(SEED),"seed");let m=JSON.parse(JSON.stringify(SEED));a(project(m,m.views[1]).relations.filter(r=>r.to==="created").length===2,"shared");a(project(m,m.views[5]).units.length===2,"provider");m.units.find(u=>u.id==="created").properties.dataType=5;a(!!validate(m),"type validation");m.units.find(u=>u.id==="created").properties.dataType="Date";a(!validate(m),"valid edit");m.units=m.units.filter(u=>u.id!=="created");a(!!validate(m),"dangling relation");return n}
const HTML="<!doctype html><html lang=\"zh\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Astermio 星图 V0.1</title><style>*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#172b42;font:14px system-ui,sans-serif}header{background:#fff;border-bottom:1px solid #dce4ee;padding:18px 24px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}header h1{font-size:22px;margin:0 auto 0 0}button{border:1px solid #c5d1df;border-radius:6px;padding:8px 10px;background:white;color:#24425e;cursor:pointer;text-align:left}button:hover,button.active{background:#d9e9ff;border-color:#75a4ec}button:disabled{opacity:.45;cursor:default}nav,.bar{padding:10px 20px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}nav{background:#fff}.bar{justify-content:space-between}#renderers{display:flex;gap:6px}main{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;padding:12px 20px}#work,#inspector{background:white;border:1px solid #dce4ee;border-radius:10px;padding:12px;min-height:500px;overflow:auto}#inspector button{display:block;margin:6px 0;width:100%}#inspector h3{margin:5px 0 15px}textarea{width:100%;height:300px;padding:10px;font:13px monospace;border:1px solid #c5d1df;border-radius:6px}.canvas{overflow:auto;max-height:70vh;background:radial-gradient(#ced8e6 1px,transparent 1px);background-size:17px 17px}.plane{position:relative}.plane svg{position:absolute;left:0;top:0;pointer-events:none}.node{position:absolute;width:170px;height:73px;border:1px solid #8faed1;border-radius:8px;background:#eaf3ff;padding:8px;display:flex;flex-direction:column;gap:3px;cursor:grab;touch-action:none;overflow:hidden}.node.selected{outline:2px solid #2879d9}.node small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#526a84}.treeitem{margin-left:18px;border-left:1px solid #ccd6e2;padding-left:8px}details{padding:6px}summary{cursor:pointer}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #e2e8f0;text-align:left;padding:10px;overflow-wrap:anywhere}tr:hover{background:#f1f5f9;cursor:pointer}.links{display:flex;gap:6px;flex-wrap:wrap;margin-top:20px}#status{font-size:12px;color:#23784a}.error{color:#b42318!important}footer{padding:0 20px 14px;color:#5a6b7e;font-size:12px}@media(max-width:800px){main{grid-template-columns:1fr}#inspector{min-height:200px}header,nav,.bar{padding:10px}main{padding:8px}}</style><header><h1>Astermio 星图 · V0.1</h1><span id=\"status\">正在读取…</span><button id=\"reload\">重新读取</button><button id=\"save\" disabled>保存语义变更</button><button id=\"export\">导出 JSON</button><label>导入 <input id=\"import\" type=\"file\" accept=\".json\" style=\"width:110px\"></label></header><nav id=\"views\"></nav><div class=\"bar\"><div id=\"renderers\"></div><span id=\"count\"></span><div><button id=\"newUnit\">+ Unit</button> <button id=\"newRelation\">+ Relation</button> <button id=\"newView\">+ View</button></div></div><main><section id=\"work\"></section><aside id=\"inspector\"></aside></main><footer>初始数据为合成示例 · 单一工作区 · 语义与布局分别持久化 · 保存草稿不代表实际业务系统变更</footer><script>function validate(m){const obj=x=>x&&typeof x===\"object\"&&!Array.isArray(x),str=x=>typeof x===\"string\"&&x.trim()!==\"\";if(!obj(m)||![\"units\",\"relations\",\"schemas\",\"views\"].every(k=>Array.isArray(m[k])))return \"Invalid model collections\";if(!m.views.length)return \"At least one view required\";for(const k of [\"units\",\"relations\",\"schemas\",\"views\"]){const ids=new Set();for(const x of m[k]){if(!obj(x)||!str(x.id)||ids.has(x.id))return \"Invalid or duplicate \"+k+\" id\";ids.add(x.id)}}const ids=new Set(m.units.map(x=>x.id));const kinds=[\"Text\",\"Number\",\"Boolean\",\"Date\",\"DateTime\",\"JSON\"];for(const s of m.schemas){if(!obj(s.fields))return \"Invalid schema fields\";for(const f of Object.values(s.fields))if(!kinds.includes(f?.type))return \"Unknown field type\"}for(const u of m.units){if(!str(u.name)||!str(u.type)||!obj(u.properties))return \"Invalid unit\";for(const [k,f] of Object.entries(m.schemas.find(s=>s.id===u.type)?.fields||{})){const v=u.properties[k];if(v==null){if(f.required)return u.name+\": \"+k+\" required\";continue}if(!(f.type===\"Text\"?typeof v===\"string\":f.type===\"Number\"?typeof v===\"number\"&&Number.isFinite(v):f.type===\"Boolean\"?typeof v===\"boolean\":f.type===\"Date\"?typeof v===\"string\"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(v)&&!isNaN(Date.parse(v)):f.type===\"DateTime\"?typeof v===\"string\"&&!isNaN(Date.parse(v)):true))return u.name+\": \"+k+\" type mismatch\"}}for(const r of m.relations)if(!ids.has(r.from)||!ids.has(r.to)||!str(r.type)||!obj(r.properties))return \"Invalid relation \"+r.id;for(const v of m.views)if(!str(v.name)||!Array.isArray(v.types)||!v.types.every(str)||!Array.isArray(v.relations)||!v.relations.every(str)||typeof v.relatedOnly!==\"boolean\")return \"Invalid view \"+v.id;return null}\nfunction project(m,v){let units=m.units.filter(u=>!v.types.length||v.types.includes(u.type));const ids=new Set(units.map(u=>u.id));const relations=m.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!v.relations.length||v.relations.includes(r.type)));if(v.relatedOnly){const used=new Set(relations.flatMap(r=>[r.from,r.to]));units=units.filter(u=>used.has(u.id))}return {units,relations}}\n(function client(){\nconst $=id=>document.getElementById(id), el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e},button=(t,fn)=>{const b=el(\"button\",\"\",t);b.onclick=fn;return b};let m,version,layout={},layoutVersion=null,viewId=localStorage.getItem(\"ast.view\")||\"all\",renderer=localStorage.getItem(\"ast.renderer\")||\"canvas\",selected=null,dirty=false,epoch=0;const status=(t,bad=false)=>{$(\"status\").textContent=t;$(\"status\").className=bad?\"error\":\"\"},view=()=>m.views.find(x=>x.id===viewId)||m.views[0],unit=id=>m.units.find(u=>u.id===id);async function api(path,body){const r=await fetch(\"/api/experience/\"+path,body===undefined?{}:{method:\"PUT\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error||r.statusText);return j}async function load(){if(dirty&&!confirm(\"放弃未保存的修改？\"))return;try{const r=await api(\"model\");m=r.model;version=r.version;dirty=false;viewId=view().id;selected=null;await loadLayout();render();status(\"已读取 · \"+r.mode)}catch(e){status(e.message,true)}}async function save(){try{const r=await api(\"model\",{model:m,version});version=r.version;dirty=false;render();status(\"语义数据已保存\")}catch(e){status(e.message,true)}}async function loadLayout(){const seq=++epoch;const r=await api(\"layout?view=\"+encodeURIComponent(viewId));if(seq===epoch){layout=r.layout;layoutVersion=r.version}}async function saveLayout(){const v=viewId,l=JSON.parse(JSON.stringify(layout)),ver=layoutVersion;try{const r=await api(\"layout?view=\"+encodeURIComponent(v),{layout:l,version:ver});if(viewId===v)layoutVersion=r.version;status(\"布局已保存（模型未改变）\")}catch(e){status(e.message,true)}}async function switchView(id){viewId=id;localStorage.setItem(\"ast.view\",id);try{await loadLayout();render()}catch(e){status(e.message,true)}}function mutate(fn){const copy=JSON.parse(JSON.stringify(m));fn(copy);const err=validate(copy);if(err){status(err,true);return}m=copy;dirty=true;render();status(\"未保存的语义变更\")}function pick(kind,id){selected={kind,id};render()}function render(){const v=view(),p=project(m,v);$(\"views\").replaceChildren(...m.views.map(x=>{const b=button(x.name,()=>switchView(x.id));if(x.id===v.id)b.className=\"active\";return b}));$(\"renderers\").replaceChildren(...[[\"canvas\",\"画布\"],[\"table\",\"表格\"],[\"tree\",\"树形\"]].map(([k,n])=>{const b=button(n,()=>{renderer=k;localStorage.setItem(\"ast.renderer\",k);render()});if(renderer===k)b.className=\"active\";return b}));$(\"count\").textContent=p.units.length+\" Units · \"+p.relations.length+\" Relations\";$(\"save\").disabled=!dirty;$(\"work\").replaceChildren();if(renderer===\"canvas\")canvas(p);else if(renderer===\"tree\")tree(p);else table(p);inspector()}\nfunction canvas(p){const wrap=el(\"div\",\"canvas\"),plane=el(\"div\",\"plane\"),svg=document.createElementNS(\"http://www.w3.org/2000/svg\",\"svg\");plane.append(svg);wrap.append(plane);$(\"work\").append(wrap);let pos={};p.units.forEach((u,i)=>{const x=layout[u.id]||{x:25+(i%3)*215,y:25+Math.floor(i/3)*105};pos[u.id]={x:x.x,y:x.y};const n=el(\"div\",\"node\"+(selected?.id===u.id?\" selected\":\"\"));n.append(el(\"small\",\"\",u.type),el(\"b\",\"\",u.name),el(\"small\",\"\",Object.entries(u.properties).slice(0,2).map(([k,v])=>k+\": \"+String(v)).join(\" · \")));n.style.left=x.x+\"px\";n.style.top=x.y+\"px\";plane.append(n);let start=null,drag=false;n.onpointerdown=e=>{if(e.button!==0)return;start={cx:e.clientX,cy:e.clientY,x:pos[u.id].x,y:pos[u.id].y};drag=false;n.setPointerCapture(e.pointerId)};n.onpointermove=e=>{if(!start)return;const dx=e.clientX-start.cx,dy=e.clientY-start.cy;if(Math.abs(dx)+Math.abs(dy)<4&&!drag)return;drag=true;pos[u.id]={x:Math.max(0,start.x+dx),y:Math.max(0,start.y+dy)};n.style.left=pos[u.id].x+\"px\";n.style.top=pos[u.id].y+\"px\";draw()};n.onpointerup=()=>{if(!start)return;start=null;if(drag){layout[u.id]=pos[u.id];saveLayout()}else pick(\"units\",u.id)};n.onpointercancel=()=>{start=null}});function draw(){const w=Math.max(680,...Object.values(pos).map(x=>x.x+210)),h=Math.max(480,...Object.values(pos).map(x=>x.y+100));plane.style.width=w+\"px\";plane.style.height=h+\"px\";svg.setAttribute(\"width\",w);svg.setAttribute(\"height\",h);svg.replaceChildren();const ns=\"http://www.w3.org/2000/svg\";const defs=document.createElementNS(ns,\"defs\"),marker=document.createElementNS(ns,\"marker\"),arrow=document.createElementNS(ns,\"path\");for(const [k,v] of Object.entries({id:\"arrow\",markerWidth:8,markerHeight:8,refX:7,refY:4,orient:\"auto\"}))marker.setAttribute(k,v);arrow.setAttribute(\"d\",\"M0 0 L8 4 L0 8 Z\");arrow.setAttribute(\"fill\",\"#8ca1b9\");marker.append(arrow);defs.append(marker);svg.append(defs);for(const r of p.relations){const a=pos[r.from],b=pos[r.to];if(!a||!b)continue;const line=document.createElementNS(ns,\"path\");const ax=a.x+85,ay=a.y+36,bx=b.x+85,by=b.y+36,dx=bx-ax,dy=by-ay,scale=Math.max(Math.abs(dx)/85,Math.abs(dy)/36,1);line.setAttribute(\"d\",r.from===r.to?`M${ax+85},${ay-15} C${ax+135},${ay-55} ${ax+135},${ay+55} ${ax+85},${ay+15}`:`M${ax+dx/scale},${ay+dy/scale} L${bx-dx/scale},${by-dy/scale}`);line.setAttribute(\"marker-end\",\"url(#arrow)\");line.setAttribute(\"stroke\",\"#8ca1b9\");line.setAttribute(\"stroke-width\",\"2\");line.setAttribute(\"fill\",\"none\");svg.append(line);const label=document.createElementNS(ns,\"text\");label.setAttribute(\"x\",(ax+bx)/2);label.setAttribute(\"y\",(ay+by)/2-5);label.setAttribute(\"font-size\",\"10\");label.setAttribute(\"fill\",\"#526a84\");label.setAttribute(\"text-anchor\",\"middle\");label.textContent=r.type;svg.append(label)}}draw()}\nfunction table(p){const t=el(\"table\"),head=el(\"tr\");[\"Unit\",\"类型\",\"属性\"].forEach(s=>head.append(el(\"th\",\"\",s)));t.append(head);for(const u of p.units){const tr=el(\"tr\");tr.append(el(\"td\",\"\",u.name),el(\"td\",\"\",u.type),el(\"td\",\"\",JSON.stringify(u.properties)));tr.onclick=()=>pick(\"units\",u.id);t.append(tr)}$(\"work\").append(t);const rt=el(\"div\",\"links\");for(const r of p.relations)rt.append(button(unit(r.from).name+\" → \"+unit(r.to).name+\" · \"+r.type,()=>pick(\"relations\",r.id)));$(\"work\").append(rt)}\nfunction tree(p){const used=new Set();function branch(u,anc){const d=el(\"details\");d.open=anc.length===0;const s=el(\"summary\",\"\",u.name+\" · \"+u.type);d.append(s,button(\"查看 / 编辑\",()=>pick(\"units\",u.id)));used.add(u.id);for(const r of p.relations.filter(r=>r.from===u.id)){const child=unit(r.to);if(used.has(child.id)||anc.includes(child.id)||child.id===u.id){d.append(el(\"div\",\"treeitem\",\"↪ \"+child.name+\"（引用）\"));continue}const next=branch(child,[...anc,u.id]);next.className=\"treeitem\";d.append(next)}return d}for(const u of p.units.filter(u=>!p.relations.some(r=>r.to===u.id)))$(\"work\").append(branch(u,[]));for(const u of p.units)if(!used.has(u.id))$(\"work\").append(branch(u,[]))}\nfunction editor(kind,obj,existing){const ins=$(\"inspector\");ins.replaceChildren(el(\"h3\",\"\",kind+\" · \"+(obj.name||obj.id)));const ta=el(\"textarea\");ta.value=JSON.stringify(obj,null,2);ins.append(ta,button(\"应用修改\",()=>{try{const x=JSON.parse(ta.value);if(existing&&x.id!==obj.id)throw Error(\"已有对象 ID 不可修改\");mutate(c=>{if(existing)c[kind]=c[kind].map(y=>y.id===obj.id?x:y);else c[kind].push(x)});selected={kind,id:x.id};render()}catch(e){status(e.message,true)}}));if(existing)ins.append(button(\"删除\",()=>{if(!confirm(\"删除 \"+obj.id+\"？引用关系须先移除。\"))return;mutate(c=>{c[kind]=c[kind].filter(x=>x.id!==obj.id)});selected=null;render()}));if(kind===\"units\"&&existing){ins.append(el(\"h4\",\"\",\"关联\"));for(const r of m.relations.filter(r=>r.from===obj.id||r.to===obj.id))ins.append(button(r.type+\" · \"+unit(r.from).name+\" → \"+unit(r.to).name,()=>pick(\"relations\",r.id)))}}\nfunction inspector(){const ins=$(\"inspector\");ins.replaceChildren(el(\"h3\",\"\",\"属性 / Schema\"));if(selected){const x=m[selected.kind].find(o=>o.id===selected.id);if(x){editor(selected.kind,x,true);return}}ins.append(el(\"p\",\"\",\"选择对象查看属性，或编辑当前视图。\"),button(\"编辑当前 View\",()=>pick(\"views\",view().id)));for(const s of m.schemas)ins.append(button(\"Schema · \"+s.id,()=>pick(\"schemas\",s.id)));ins.append(button(\"+ Schema\",()=>editor(\"schemas\",{id:\"Custom\"+Date.now(),fields:{}},false)))}\n$(\"newUnit\").onclick=()=>editor(\"units\",{id:crypto.randomUUID(),name:\"New Unit\",type:\"Custom\",properties:{}},false);$(\"newRelation\").onclick=()=>editor(\"relations\",{id:crypto.randomUUID(),from:m.units[0]?.id||\"\",to:m.units[1]?.id||\"\",type:\"relates_to\",properties:{}},false);$(\"newView\").onclick=()=>editor(\"views\",{id:crypto.randomUUID(),name:\"新视图\",types:[],relations:[],relatedOnly:false},false);$(\"save\").onclick=save;$(\"reload\").onclick=load;$(\"export\").onclick=()=>{const a=el(\"a\");a.href=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:\"application/json\"}));a.download=\"astermio-model.json\";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$(\"import\").onchange=async e=>{try{const x=JSON.parse(await e.target.files[0].text());const err=validate(x);if(err)throw Error(err);m=x;dirty=true;viewId=view().id;selected=null;await loadLayout();render();status(\"已导入草稿，尚未保存\")}catch(err){status(err.message,true)}e.target.value=\"\"};load()\n})();</script></html>";
async function handle(req,env){const url=new URL(req.url),p=url.pathname;const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});if(p==="/api/v1/health")return json({ok:true,service:"astermio-api",experience:"0.1",storage:!!env.DATA});if(p==="/"){return new Response(HTML,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"}})}if(!p.startsWith("/api/experience/"))return json({error:"Not found"},404);if(!env.DATA)return json({error:"Storage unavailable"},503);const isModel=p==="/api/experience/model",isLayout=p==="/api/experience/layout",isUnit=p==="/api/experience/unit";if(!isModel&&!isLayout&&!isUnit)return json({error:"Not found"},404);const vid=url.searchParams.get("view")||"all";if(!/^[a-zA-Z0-9_-]{1,100}$/.test(vid))return json({error:"Invalid view"},400);const key=isLayout?"layouts/"+vid+".json":"model.json";try{const stored=await env.DATA.get(key);const version=stored?.etag||null;const value=stored?await stored.json():isLayout?{}:SEED;if(req.method==="GET"){if(isUnit){const id=url.searchParams.get("id");const u=value.units.find(x=>x.id===id);return u?json({unit:u,relations:value.relations.filter(x=>x.from===id||x.to===id),schema:value.schemas.find(x=>x.id===u.type)||null}):json({error:"Unit not found"},404)}return json({[isLayout?"layout":"model"]:value,version,mode:"R2"})}if(req.method!=="PUT"||isUnit)return json({error:"Method not allowed"},405);if(req.headers.get("Origin")!==url.origin||!req.headers.get("Content-Type")?.startsWith("application/json"))return json({error:"Same-origin JSON required"},403);const raw=await req.text();if(raw.length>1000000)return json({error:"Payload too large"},413);let b;try{b=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}if(b.version!==version)return json({error:"版本冲突，请重新读取"},409);const v=isLayout?b.layout:b.model;const err=isLayout?(!v||typeof v!=="object"||Array.isArray(v)||Object.values(v).some(x=>!x||!Number.isFinite(x.x)||!Number.isFinite(x.y)||x.x<0||x.y<0)?"Invalid layout":null):validate(v);if(err)return json({error:err},422);const saved=await env.DATA.put(key,JSON.stringify(v),{onlyIf:version?{etagMatches:version}:{etagDoesNotMatch:"*"},httpMetadata:{contentType:"application/json"}});return saved?json({version:saved.etag}):json({error:"版本冲突，请重新读取"},409)}catch(e){return json({error:"Storage request failed"},500)}}
export {validate,project,selfTest};
export default {fetch:handle};

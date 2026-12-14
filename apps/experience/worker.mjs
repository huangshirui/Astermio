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
function validate(m){const obj=x=>x&&typeof x==="object"&&!Array.isArray(x),str=x=>typeof x==="string"&&x.trim()!=="";if(!obj(m)||!["units","relations","schemas","views"].every(k=>Array.isArray(m[k])))return "Invalid model collections";if(!m.views.length)return "At least one view required";for(const k of ["units","relations","schemas","views"]){const ids=new Set();for(const x of m[k]){if(!obj(x)||!str(x.id)||ids.has(x.id)||(k==="views"&&!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)))return "Invalid or duplicate "+k+" id";ids.add(x.id)}}const ids=new Set(m.units.map(x=>x.id));const kinds=["Text","Number","Boolean","Date","DateTime","JSON"];for(const s of m.schemas){if(!obj(s.fields))return "Invalid schema fields";for(const f of Object.values(s.fields))if(!kinds.includes(f?.type))return "Unknown field type"}for(const u of m.units){if(!str(u.name)||!str(u.type)||!obj(u.properties))return "Invalid unit";for(const [k,f] of Object.entries(m.schemas.find(s=>s.id===u.type)?.fields||{})){const v=u.properties[k];if(v==null){if(f.required)return u.name+": "+k+" required";continue}if(!(f.type==="Text"?typeof v==="string":f.type==="Number"?typeof v==="number"&&Number.isFinite(v):f.type==="Boolean"?typeof v==="boolean":f.type==="Date"?typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v)):f.type==="DateTime"?typeof v==="string"&&!isNaN(Date.parse(v)):true))return u.name+": "+k+" type mismatch"}}for(const r of m.relations)if(!ids.has(r.from)||!ids.has(r.to)||!str(r.type)||!obj(r.properties))return "Invalid relation "+r.id;for(const v of m.views)if(!str(v.name)||!Array.isArray(v.types)||!v.types.every(str)||!Array.isArray(v.relations)||!v.relations.every(str)||typeof v.relatedOnly!=="boolean")return "Invalid view "+v.id;if(m.views.some(v=>["hierarchy","displayFields"].some(k=>v[k]!==undefined&&(!Array.isArray(v[k])||!v[k].every(str)))))return "Invalid view configuration";return null}
function project(m,v){let units=m.units.filter(u=>!v.types.length||v.types.includes(u.type));const ids=new Set(units.map(u=>u.id));const relations=m.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!v.relations.length||v.relations.includes(r.type)));if(v.relatedOnly){const used=new Set(relations.flatMap(r=>[r.from,r.to]));units=units.filter(u=>used.has(u.id))}return {units,relations}}
function selfTest(){let n=0;const a=(x,s)=>{if(!x)throw Error(s);n++};a(!validate(SEED),"seed");let m=JSON.parse(JSON.stringify(SEED));a(project(m,m.views[1]).relations.filter(r=>r.to==="created").length===2,"shared");a(project(m,m.views[5]).units.length===2,"provider");m.units.find(u=>u.id==="created").properties.dataType=5;a(!!validate(m),"type validation");m.units.find(u=>u.id==="created").properties.dataType="Date";a(!validate(m),"valid edit");m.units=m.units.filter(u=>u.id!=="created");a(!!validate(m),"dangling relation");return n}
function hierarchy(v){return v.hierarchy??(v.id==="fields"?["defines_field"]:v.id==="all"?["contains"]:[])}
function scopedProject(m,v,scope){if(!scope)return project(m,v);const allowed=new Set([scope]),queue=[scope],types=new Set(["contains","defines_field",...hierarchy(v)]);for(let i=0;i<queue.length;i++)for(const r of m.relations)if(r.from===queue[i]&&types.has(r.type)&&!allowed.has(r.to)){allowed.add(r.to);queue.push(r.to)}const neighbors=new Set(allowed);for(const r of m.relations)if(!v.relations.length||v.relations.includes(r.type)){if(allowed.has(r.from))neighbors.add(r.to);if(allowed.has(r.to))neighbors.add(r.from)}return project({...m,units:m.units.filter(u=>neighbors.has(u.id))},v)}
function parentMap(p,v,scope){const ids=new Set(p.units.map(u=>u.id)),candidates=new Map(),parents=new Map();for(const r of p.relations)if(hierarchy(v).includes(r.type)&&r.from!==r.to&&r.to!==scope&&r.from!==scope&&ids.has(r.from)&&ids.has(r.to)){if(!candidates.has(r.to))candidates.set(r.to,new Set());candidates.get(r.to).add(r.from)}for(const [id,ps] of candidates)if(ps.size===1)parents.set(id,[...ps][0]);for(const id of parents.keys()){let x=id,seen=new Set();while(parents.has(x)){if(seen.has(x)){for(const y of seen)parents.delete(y);break}seen.add(x);x=parents.get(x)}}return parents}
const HTML="<!doctype html><html lang=\"zh\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Astermio 星图 V0.2</title><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{font:13px system-ui,-apple-system,\"Segoe UI\",sans-serif;color:#253248;background:#f6f8fc;display:flex;flex-direction:column}button,input,select,textarea{font:inherit}button{cursor:pointer;border:1px solid #d6deea;background:#fff;color:#34435b;border-radius:7px;padding:7px 10px;white-space:nowrap}button:hover{border-color:#919fd4;background:#f0f2ff}button.active{background:#eeefff;border-color:#aaa9ef;color:#4a47bb;font-weight:650}button:disabled{opacity:.45;cursor:default}.primary{background:#5754cb;color:#fff;border-color:#5754cb}.primary:hover{background:#4642b8;color:#fff}.danger{color:#b42318}.plain{border:0;background:transparent;padding:4px 7px}.wide{width:100%;text-align:left;margin:4px 0}header{display:flex;gap:9px;align-items:center;padding:10px 15px;background:#fff;border-bottom:1px solid #dce3ee;flex-wrap:wrap;z-index:10}.brand{display:flex;align-items:center;gap:9px;margin-right:auto;font-size:17px;font-weight:720;letter-spacing:-.3px}.mark{background:#5754cb;color:white;border-radius:9px;display:grid;place-items:center;width:32px;height:32px;font-weight:800}.draft{border:1px solid #e0d6b7;background:#fff9e8;color:#80601d;padding:4px 7px;border-radius:5px;font-size:11px}#status{font-size:11px;color:#627185;max-width:230px;overflow-wrap:anywhere}.error{color:#b42318!important}.context{display:flex;gap:8px;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid #dce3ee;flex-wrap:wrap;z-index:10}#crumbs{display:flex;gap:2px;align-items:center;min-width:60px;margin-right:auto}.crumbSep{color:#a3acb9}.selectGroup{display:flex;align-items:center;gap:5px}.selectGroup>span{font-size:11px;color:#7c899a}select,input,textarea{border:1px solid #d6deea;background:#fff;color:#29374b;border-radius:6px;padding:7px;min-width:0}#renderer{display:flex;gap:3px}#renderer button{padding:6px 10px}main{flex:1;min-height:0;position:relative}#work{width:100%;height:100%;overflow:auto}#work:has(.canvas){overflow:hidden}.canvas{height:100%;width:100%;position:relative;overflow:hidden;background-image:radial-gradient(#d6deeb 1px,transparent 1px);background-size:20px 20px;touch-action:none;cursor:grab}.plane{position:absolute;width:1px;height:1px;transform-origin:0 0;overflow:visible}.plane>svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:1000}.edgehit,.edgeLabel{pointer-events:stroke;cursor:pointer}.edgeLabel{pointer-events:auto;font-size:10px;fill:#576b87;paint-order:stroke;stroke:#f6f8fc;stroke-width:3px;stroke-linejoin:round}.node{position:absolute;background:#fff;border:1px solid #cbd6e6;border-radius:10px;box-shadow:0 4px 12px #243d6510;padding:9px 12px;cursor:grab;user-select:none;touch-action:none;overflow:visible}.node.group{background:#e8eefb99;border:1px solid #a9b8d6;box-shadow:none}.node.selected{outline:2px solid #6c63dc}.nodehead{display:flex;align-items:center;gap:3px}.type{font-size:10px;color:#615cc5;background:#eeedff;border-radius:4px;padding:2px 5px;margin-right:auto;overflow:hidden;text-overflow:ellipsis}.nodeAction{font-size:11px;border:0;background:transparent;padding:2px 5px;color:#64748b}.nodeName{display:block;margin:5px 0 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nodeprops{font-size:10px;color:#748297;line-height:1.45;max-height:64px;overflow:hidden}.nodeprops div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.connect{position:absolute;right:-8px;top:38px;background:#fff;border:1px solid #9aaacf;width:17px;height:17px;border-radius:50%;padding:0;display:grid;place-items:center;font-size:11px;color:#5855cb;touch-action:none}.resize{position:absolute;bottom:0;right:0;width:13px;height:13px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#a7b2c8 51%,#a7b2c8 62%,transparent 63%,transparent 73%,#a7b2c8 74%,#a7b2c8 86%,transparent 87%)}#canvasTools{position:absolute;left:14px;bottom:15px;display:flex;align-items:end;gap:8px;z-index:1200;pointer-events:none}#canvasTools[hidden]{display:none}.controls,#mini{pointer-events:auto;background:white;border:1px solid #dbe2ef;border-radius:8px;box-shadow:0 4px 16px #23365314}.controls{display:flex;gap:3px;align-items:center;padding:4px}.controls button{border:0;padding:5px 8px}.controls span{min-width:38px;text-align:center;font-size:11px;color:#6b7890}#mini{width:130px;height:82px;padding:5px;display:grid;place-items:center}#mini svg{width:100%;height:100%}#count{font-size:11px;color:#738197;margin-left:auto}.empty{position:absolute;top:35%;left:0;right:0;text-align:center;color:#7b879a}#inspector{position:absolute;z-index:1500;right:12px;top:12px;bottom:12px;width:min(360px,calc(100% - 24px));background:#fff;border:1px solid #d9e0ec;border-radius:12px;padding:15px;box-shadow:0 12px 40px #22375022;overflow:auto}#inspector[hidden]{display:none}.insHead{display:flex;justify-content:space-between;align-items:center;gap:8px}.insHead h2{font-size:17px;margin:0;overflow-wrap:anywhere}.close{font-size:21px;color:#66748a}.sub,.hint{font-size:11px;color:#8290a1;overflow-wrap:anywhere;margin:6px 0 14px}.field{display:flex;flex-direction:column;gap:5px;margin:10px 0}.field>span{font-size:11px;color:#6b788b;font-weight:600}.field input:not([type=checkbox]),.field select{width:100%}.field input[type=checkbox]{align-self:start}h3{font-size:12px;margin:18px 0 8px;color:#58677d}.property{display:grid;grid-template-columns:minmax(0,1fr) 91px 26px;gap:5px;padding:7px 0;border-bottom:1px solid #edf0f6}.property .value,.property>.field{grid-column:1/-1}.property .value>*{width:100%}.property .field{flex-direction:row;margin:0;align-items:center}.property textarea{height:74px}.actions{display:flex;gap:7px;margin:14px 0}.relrow{display:flex;justify-content:space-between;border-bottom:1px solid #edf0f6;gap:4px}.relrow button{max-width:65%;overflow:hidden;text-overflow:ellipsis}.advanced{margin-top:16px;color:#64748b}.advanced textarea{width:100%;height:200px;margin:8px 0;font:12px monospace}table{border-collapse:collapse;width:calc(100% - 24px);margin:12px;background:white;border:1px solid #dfe5ee}td,th{padding:12px;text-align:left;border-bottom:1px solid #e5eaf1;overflow-wrap:anywhere}th{position:sticky;top:0;background:#f1f4fa;font-size:11px;color:#637188}tr:hover td{background:#f3f5ff;cursor:pointer}#work>details{margin:10px 18px}#work details details{margin-left:22px;border-left:1px solid #d6deea;padding-left:10px}#work summary{padding:6px;cursor:pointer}#work summary span{margin-right:10px}.relationList{padding:10px 18px;display:flex;flex-wrap:wrap;gap:6px}.relationList button{background:#fff;border:1px solid #e0e6f0}footer{padding:4px 12px;color:#8a96a6;font-size:10px;background:#fff;border-top:1px solid #e2e8f0}label.import{font-size:11px;cursor:pointer}label.import input{display:none}@media(max-width:720px){header{padding:6px;gap:4px}.brand{font-size:14px}header button{font-size:11px;padding:5px}.context{padding:5px;gap:4px}#status{max-width:130px}.selectGroup>span{display:none}#mini{display:none}#inspector{width:min(340px,calc(100% - 24px))}}</style><header><div class=\"brand\"><span class=\"mark\">A</span>Astermio 星图 <small>V0.2</small></div><span class=\"draft\">工作草稿</span><span id=\"status\">正在读取…</span><button id=\"newUnit\">+ Unit</button><button id=\"newRelation\">+ Relation</button><button id=\"schemas\">Schema</button><button id=\"save\" class=\"primary\" disabled>保存草稿</button><button id=\"reload\">刷新</button><button id=\"export\">导出</button><label class=\"import\"><span>导入 JSON</span><input id=\"import\" type=\"file\" accept=\".json\"></label></header><div class=\"context\"><div id=\"crumbs\"></div><div class=\"selectGroup\"><span>View</span><select id=\"viewSelect\" aria-label=\"业务视图\"></select><button id=\"editView\" title=\"编辑 View\">⚙</button><button id=\"newView\" title=\"新 View\">＋</button></div><div id=\"renderer\"></div><select id=\"density\" aria-label=\"信息密度\"><option value=\"compact\">简洁</option><option value=\"standard\">标准</option><option value=\"detail\">详细</option></select><span id=\"count\"></span></div><main><section id=\"work\"></section><div id=\"canvasTools\" hidden><div class=\"controls\"><button id=\"zoomOut\">−</button><span id=\"zoomLabel\">100%</span><button id=\"zoomIn\">＋</button><button id=\"fit\">适应画布</button></div><div id=\"mini\"></div></div><aside id=\"inspector\" hidden></aside></main><footer>单一工作区 · 语义与布局独立保存 · 初始内容为合成示例 · 草稿不会改变外部系统</footer><script>function validate(m){const obj=x=>x&&typeof x===\"object\"&&!Array.isArray(x),str=x=>typeof x===\"string\"&&x.trim()!==\"\";if(!obj(m)||![\"units\",\"relations\",\"schemas\",\"views\"].every(k=>Array.isArray(m[k])))return \"Invalid model collections\";if(!m.views.length)return \"At least one view required\";for(const k of [\"units\",\"relations\",\"schemas\",\"views\"]){const ids=new Set();for(const x of m[k]){if(!obj(x)||!str(x.id)||ids.has(x.id)||(k===\"views\"&&!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)))return \"Invalid or duplicate \"+k+\" id\";ids.add(x.id)}}const ids=new Set(m.units.map(x=>x.id));const kinds=[\"Text\",\"Number\",\"Boolean\",\"Date\",\"DateTime\",\"JSON\"];for(const s of m.schemas){if(!obj(s.fields))return \"Invalid schema fields\";for(const f of Object.values(s.fields))if(!kinds.includes(f?.type))return \"Unknown field type\"}for(const u of m.units){if(!str(u.name)||!str(u.type)||!obj(u.properties))return \"Invalid unit\";for(const [k,f] of Object.entries(m.schemas.find(s=>s.id===u.type)?.fields||{})){const v=u.properties[k];if(v==null){if(f.required)return u.name+\": \"+k+\" required\";continue}if(!(f.type===\"Text\"?typeof v===\"string\":f.type===\"Number\"?typeof v===\"number\"&&Number.isFinite(v):f.type===\"Boolean\"?typeof v===\"boolean\":f.type===\"Date\"?typeof v===\"string\"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(v)&&!isNaN(Date.parse(v)):f.type===\"DateTime\"?typeof v===\"string\"&&!isNaN(Date.parse(v)):true))return u.name+\": \"+k+\" type mismatch\"}}for(const r of m.relations)if(!ids.has(r.from)||!ids.has(r.to)||!str(r.type)||!obj(r.properties))return \"Invalid relation \"+r.id;for(const v of m.views)if(!str(v.name)||!Array.isArray(v.types)||!v.types.every(str)||!Array.isArray(v.relations)||!v.relations.every(str)||typeof v.relatedOnly!==\"boolean\")return \"Invalid view \"+v.id;if(m.views.some(v=>[\"hierarchy\",\"displayFields\"].some(k=>v[k]!==undefined&&(!Array.isArray(v[k])||!v[k].every(str)))))return \"Invalid view configuration\";return null}\nfunction project(m,v){let units=m.units.filter(u=>!v.types.length||v.types.includes(u.type));const ids=new Set(units.map(u=>u.id));const relations=m.relations.filter(r=>ids.has(r.from)&&ids.has(r.to)&&(!v.relations.length||v.relations.includes(r.type)));if(v.relatedOnly){const used=new Set(relations.flatMap(r=>[r.from,r.to]));units=units.filter(u=>used.has(u.id))}return {units,relations}}\nfunction hierarchy(v){return v.hierarchy??(v.id===\"fields\"?[\"defines_field\"]:v.id===\"all\"?[\"contains\"]:[])}\nfunction scopedProject(m,v,scope){if(!scope)return project(m,v);const allowed=new Set([scope]),queue=[scope],types=new Set([\"contains\",\"defines_field\",...hierarchy(v)]);for(let i=0;i<queue.length;i++)for(const r of m.relations)if(r.from===queue[i]&&types.has(r.type)&&!allowed.has(r.to)){allowed.add(r.to);queue.push(r.to)}const neighbors=new Set(allowed);for(const r of m.relations)if(!v.relations.length||v.relations.includes(r.type)){if(allowed.has(r.from))neighbors.add(r.to);if(allowed.has(r.to))neighbors.add(r.from)}return project({...m,units:m.units.filter(u=>neighbors.has(u.id))},v)}\nfunction parentMap(p,v,scope){const ids=new Set(p.units.map(u=>u.id)),candidates=new Map(),parents=new Map();for(const r of p.relations)if(hierarchy(v).includes(r.type)&&r.from!==r.to&&r.to!==scope&&r.from!==scope&&ids.has(r.from)&&ids.has(r.to)){if(!candidates.has(r.to))candidates.set(r.to,new Set());candidates.get(r.to).add(r.from)}for(const [id,ps] of candidates)if(ps.size===1)parents.set(id,[...ps][0]);for(const id of parents.keys()){let x=id,seen=new Set();while(parents.has(x)){if(seen.has(x)){for(const y of seen)parents.delete(y);break}seen.add(x);x=parents.get(x)}}return parents}\n(function client(){\nconst $=id=>document.getElementById(id), E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}, B=(text,fn,cls=\"\")=>{const b=E(\"button\",cls,text);b.type=\"button\";b.onclick=fn;return b}, clone=x=>JSON.parse(JSON.stringify(x)), local=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(\"astermio.\"+key))??fallback}catch{return fallback}}, remember=(key,value)=>localStorage.setItem(\"astermio.\"+key,JSON.stringify(value));\nlet m,version,dirty=false,saving=false,editSeq=0,viewId=local(\"view\",localStorage.getItem(\"ast.view\")||\"all\"),renderer=local(\"renderer\",localStorage.getItem(\"ast.renderer\")||\"canvas\"),trail=local(\"trail\",[]),density=local(\"density\",\"standard\"),selected=null,editing=null,formDirty=false,readEpoch=0,layoutCache=new Map(),viewport=new Map(),canvasRender=null,connectFrom=null;\nconst unit=id=>m.units.find(u=>u.id===id), V=()=>m.views.find(v=>v.id===viewId)||m.views[0], scope=()=>trail.at(-1)||\"\", key=()=>JSON.stringify([viewId,scope()]), state=()=>layoutCache.get(key()), msg=(s,bad=false)=>{$(\"status\").textContent=s;$(\"status\").classList.toggle(\"error\",bad)}, names=()=>[...new Set([...m.units.map(u=>u.type),...m.schemas.map(s=>s.id)])].sort(), relTypes=()=>[...new Set([\"contains\",\"relates_to\",...m.relations.map(r=>r.type)])].sort(), kinds=[\"Text\",\"Number\",\"Boolean\",\"Date\",\"DateTime\",\"JSON\"];\nfunction layoutPath(v,s){return \"layout?view=\"+encodeURIComponent(v)+(s?\"&scope=\"+encodeURIComponent(s):\"\")}\nasync function api(path,body){const r=await fetch(\"/api/experience/\"+path,body===undefined?{}:{method:\"PUT\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error||r.statusText);return j}\nasync function getLayout(){const k=key();if(layoutCache.has(k))return;const path=layoutPath(viewId,scope());const data=await api(path);if(!layoutCache.has(k))layoutCache.set(k,{data:data.layout,version:data.version,path,queue:Promise.resolve()})}\nfunction putLayout(changes,st=state()){if(!st)return;Object.assign(st.data,changes);const snapshot=clone(st.data);st.queue=st.queue.catch(()=>{}).then(async()=>{const result=await api(st.path,{layout:snapshot,version:st.version});st.version=result.version;msg(\"布局已保存 · 语义不变\")}).catch(e=>{msg(\"布局保存失败：\"+e.message,true)})}\nfunction markDirty(){dirty=true;editSeq++;$(\"save\").disabled=saving;msg(\"有未保存的语义修改\")}\nfunction guard(){return !formDirty||confirm(\"放弃属性面板中尚未应用的修改？\")}\nfunction close(force=false){if(!force&&!guard())return false;selected=null;editing=null;formDirty=false;$(\"inspector\").hidden=true;return true}\nfunction syncTrail(){trail=trail.filter(id=>unit(id));remember(\"trail\",trail)}\nasync function load(){if(saving)return;if(!guard()||(dirty&&!confirm(\"放弃未保存的模型修改？\")))return;const token=++readEpoch;try{const r=await api(\"model\");if(token!==readEpoch)return;m=r.model;version=r.version;dirty=false;editSeq++;viewId=V().id;syncTrail();layoutCache.clear();close(true);await getLayout();if(token!==readEpoch)return;render();msg(\"已读取 · 工作草稿\")}catch(e){msg(e.message,true)}}\nasync function save(){if(!m||!dirty||saving)return;if(formDirty){msg(\"请先应用属性面板中的修改\",true);return}saving=true;$(\"save\").disabled=true;const seq=editSeq;try{const r=await api(\"model\",{model:clone(m),version});version=r.version;if(seq===editSeq){dirty=false;msg(\"工作草稿已保存\")}else msg(\"已保存前一批修改，仍有新修改\")}catch(e){msg(e.message,true)}finally{saving=false;$(\"save\").disabled=!dirty}}\nfunction mutate(fn){const c=clone(m);fn(c);const error=validate(c);if(error){msg(error,true);return false}m=c;markDirty();return true}\nasync function navigate(fn){if(!guard())return;close(true);connectFrom=null;fn();remember(\"view\",viewId);remember(\"trail\",trail);remember(\"renderer\",renderer);const token=++readEpoch;$(\"work\").inert=true;try{await getLayout();if(token===readEpoch)render()}catch(e){if(token===readEpoch){render();msg(e.message,true)}}finally{if(token===readEpoch)$(\"work\").inert=false}}\nfunction drill(id){if(!unit(id)||id===scope())return;navigate(()=>{const i=trail.indexOf(id);trail=i>=0?trail.slice(0,i+1):[...trail,id]})}\nfunction select(kind,id){if(!guard())return;selected={kind,id};editing=null;formDirty=false;renderInspector();if(canvasRender)canvasRender.highlight()}\nfunction newObject(kind,obj){if(!guard())return;selected=null;editing={kind,obj,existing:false};formDirty=false;renderInspector()}\nfunction createUnit(){if(!m)return;newObject(\"units\",{id:crypto.randomUUID(),name:\"\",type:\"Custom\",properties:{}})}\nfunction createRelation(from,to){if(!m)return;newObject(\"relations\",{id:crypto.randomUUID(),from:from||m.units[0]?.id||\"\",to:to||m.units[1]?.id||m.units[0]?.id||\"\",type:\"relates_to\",properties:{}})}\nfunction createView(){if(!m)return;newObject(\"views\",{id:crypto.randomUUID(),name:\"新视图\",types:[],relations:[],relatedOnly:false,hierarchy:[],displayFields:[]})}\nfunction render(){if(!m)return;const v=V(),p=scopedProject(m,v,scope());$(\"viewSelect\").replaceChildren(...m.views.map(x=>{const o=E(\"option\",\"\",x.name);o.value=x.id;return o}));$(\"viewSelect\").value=v.id;$(\"renderer\").replaceChildren(...[[\"canvas\",\"画布\"],[\"table\",\"表格\"],[\"tree\",\"树形\"]].map(([k,n])=>B(n,()=>{renderer=k;remember(\"renderer\",k);render()},renderer===k?\"active\":\"\")));$(\"crumbs\").replaceChildren(B(\"全局\",()=>navigate(()=>{trail=[]}),\"plain\"));trail.forEach((id,i)=>{ $(\"crumbs\").append(E(\"span\",\"crumbSep\",\"/\"),B(unit(id)?.name||id,()=>navigate(()=>{trail=trail.slice(0,i+1)}),\"plain\"))});$(\"density\").value=density;$(\"count\").textContent=p.units.length+\" Units · \"+p.relations.length+\" Relations\";$(\"save\").disabled=!dirty||saving;$(\"work\").replaceChildren();canvasRender=null;$(\"canvasTools\").hidden=renderer!==\"canvas\";if(renderer===\"canvas\")canvas(p,v);else if(renderer===\"tree\")tree(p,v);else table(p,v);if(selected||editing){if(!formDirty)renderInspector()}else $(\"inspector\").hidden=true}\nfunction valueText(x){return x===undefined?\"—\":typeof x===\"object\"?JSON.stringify(x):String(x)}\nfunction displayPairs(u,v){const a=Object.entries(u.properties);return v.displayFields?.length?v.displayFields.filter(k=>Object.hasOwn(u.properties,k)).map(k=>[k,u.properties[k]]):a}\nfunction canvas(p,v){\n const wrap=E(\"div\",\"canvas\"),plane=E(\"div\",\"plane\"),svg=document.createElementNS(\"http://www.w3.org/2000/svg\",\"svg\");plane.append(svg);wrap.append(plane);$(\"work\").append(wrap);\n const pm=parentMap(p,v,scope()),children=new Map();for(const u of p.units){const par=pm.get(u.id)||\"\";if(!children.has(par))children.set(par,[]);children.get(par).push(u)}const positions=new Map(),elements=new Map(),represent=new Map(),visible=new Set(),st=state(),data=st?.data||{},k=key(),camera=viewport.get(k)||{x:32,y:32,z:1};viewport.set(k,camera);\n const ns=\"http://www.w3.org/2000/svg\",N=(name,attrs={})=>{const n=document.createElementNS(ns,name);for(const [key,val]of Object.entries(attrs))n.setAttribute(key,val);return n};\n const collapsed=u=>data[u.id]?.collapsed===undefined?true:!!data[u.id].collapsed;\n const tileHeight=density===\"compact\"?65:density===\"detail\"?142:92,headerH=tileHeight+12;\n function hide(u,rep){represent.set(u.id,rep);for(const c of children.get(u.id)||[])hide(c,rep)}\n function place(u,x,y,depth,parent){const old=data[u.id];const same=old&&(old.parent??\"\")===parent;let px=same?old.x:x,py=same?old.y:y;const kids=children.get(u.id)||[],open=kids.length&&!collapsed(u),baseW=Math.max(180,same&&Number.isFinite(kids.length&&!open?old.compactW:old.w)?(kids.length&&!open?old.compactW:old.w):200),baseH=Math.max(tileHeight,same&&Number.isFinite(kids.length&&!open?old.compactH:old.h)?(kids.length&&!open?old.compactH:old.h):tileHeight);const pos={x:px,y:py,w:baseW,h:baseH,parent,depth,open};positions.set(u.id,pos);visible.add(u.id);represent.set(u.id,u.id);if(open){let cx=18,cy=headerH,rowsH=0,maxX=0,maxY=0;for(let i=0;i<kids.length;i++){const c=kids[i],cp=place(c,cx,cy,depth+1,u.id);maxX=Math.max(maxX,cp.x+cp.w);maxY=Math.max(maxY,cp.y+cp.h);rowsH=Math.max(rowsH,cp.h);cx=Math.max(cx,cp.x)+cp.w+22;if(i%2===1){cx=18;cy+=rowsH+22;rowsH=0}}pos.w=Math.max(baseW,maxX+18);pos.h=Math.max(baseH,maxY+18,headerH+20)}else for(const c of kids)hide(c,u.id);return pos}\n let rx=0,ry=0,rh=0;for(const [i,u] of (children.get(\"\")||[]).entries()){const a=place(u,rx,ry,0,\"\");rh=Math.max(rh,a.h);rx=Math.max(rx,a.x)+a.w+55;if(i%3===2){rx=0;ry+=rh+75;rh=0}}\n function abs(id){const a=positions.get(id);if(!a)return null;const parent=a.parent?abs(a.parent):null;return {...a,x:a.x+(parent?.x||0),y:a.y+(parent?.y||0)}}\n function applyCamera(){plane.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;$(\"zoomLabel\").textContent=Math.round(camera.z*100)+\"%\"}\n function updateNodes(){for(const [id,n] of elements){const a=abs(id);Object.assign(n.style,{left:a.x+\"px\",top:a.y+\"px\",width:a.w+\"px\",height:a.h+\"px\",zIndex:String(a.depth*2+2)})}drawEdges();mini()}\n function adjustAncestors(id){let par=positions.get(id)?.parent;while(par){const a=positions.get(par),kids=(children.get(par)||[]).filter(c=>visible.has(c.id)).map(c=>positions.get(c.id));a.w=Math.max(a.w,...kids.map(c=>c.x+c.w+18));a.h=Math.max(a.h,...kids.map(c=>c.y+c.h+18));par=a.parent}}\n function commitPos(id,resized=false){const a=positions.get(id),isCompact=(children.get(id)||[]).length&&!a.open;putLayout({[id]:{...data[id],x:a.x,y:a.y,parent:a.parent,...(resized?(isCompact?{compactW:a.w,compactH:a.h}:{w:a.w,h:a.h}):{})}},st)}\n function toggle(u){const a=positions.get(u.id);putLayout({[u.id]:{...data[u.id],x:a.x,y:a.y,parent:a.parent,collapsed:!collapsed(u)}},st);render()}\n for(const u of p.units.filter(u=>visible.has(u.id))){\n  const a=positions.get(u.id),kids=children.get(u.id)||[],n=E(\"div\",\"node\"+(a.open?\" group\":\"\"));n.dataset.unit=u.id;n.tabIndex=0;n.setAttribute(\"aria-label\",u.name);const top=E(\"div\",\"nodehead\"),type=E(\"span\",\"type\",u.type);top.append(type);if(kids.length)top.append(B(collapsed(u)?\"▸ \"+kids.length:\"▾ \"+kids.length,()=>toggle(u),\"nodeAction\"));top.append(B(\"↗\",()=>drill(u.id),\"nodeAction drill\"));n.append(top,E(\"strong\",\"nodeName\",u.name));if(density!==\"compact\"){const pairs=displayPairs(u,v).slice(0,density===\"detail\"?4:2);const props=E(\"div\",\"nodeprops\");for(const [label,val]of pairs)props.append(E(\"div\",\"\",label+\" · \"+valueText(val)));n.append(props)}\n  const handle=E(\"button\",\"connect\",\"＋\");handle.type=\"button\";handle.title=\"拖到另一节点建立关系，或点击选择目标\";handle.onpointerdown=e=>{e.stopPropagation();if(e.button!==0)return;connectFrom=u.id;handle.setPointerCapture(e.pointerId);const sx=e.clientX,sy=e.clientY;let moved=false;handle.onpointermove=ev=>{if(Math.hypot(ev.clientX-sx,ev.clientY-sy)>5)moved=true;};handle.onpointerup=ev=>{const target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest(\"[data-unit]\")?.dataset.unit;handle.onpointermove=null;handle.onpointerup=null;if(moved&&target&&target!==u.id){connectFrom=null;createRelation(u.id,target)}else msg(\"选择目标 Unit 建立关系\")};};n.append(handle);\n  const resize=E(\"span\",\"resize\");resize.title=\"调整大小\";resize.onpointerdown=e=>{e.stopPropagation();e.preventDefault();resize.setPointerCapture(e.pointerId);const sx=e.clientX,sy=e.clientY,ow=a.w,oh=a.h;resize.onpointermove=ev=>{const kids=(children.get(u.id)||[]).filter(c=>visible.has(c.id)).map(c=>positions.get(c.id));a.w=Math.max(180,ow+(ev.clientX-sx)/camera.z,...kids.map(c=>c.x+c.w+18));a.h=Math.max(tileHeight,oh+(ev.clientY-sy)/camera.z,...kids.map(c=>c.y+c.h+18));adjustAncestors(u.id);updateNodes()};resize.onpointerup=()=>{resize.onpointermove=null;commitPos(u.id,true)}};n.append(resize);\n  let drag=null,moved=false;n.onpointerdown=e=>{if(e.button!==0||e.target.closest(\"button\")||e.target===resize)return;if(e.target===n&&a.open)return;drag={x:e.clientX,y:e.clientY,px:a.x,py:a.y};moved=false;n.setPointerCapture(e.pointerId)};n.onpointermove=e=>{if(!drag)return;const dx=(e.clientX-drag.x)/camera.z,dy=(e.clientY-drag.y)/camera.z;if(!moved&&Math.abs(dx)+Math.abs(dy)<4)return;moved=true;a.x=Math.max(a.parent?12:0,drag.px+dx);a.y=Math.max(a.parent?headerH:0,drag.py+dy);adjustAncestors(u.id);updateNodes()};n.onpointerup=()=>{if(!drag)return;drag=null;if(moved)commitPos(u.id);else if(connectFrom&&connectFrom!==u.id){const from=connectFrom;connectFrom=null;createRelation(from,u.id)}else select(\"units\",u.id)};n.onpointercancel=()=>{drag=null};n.ondblclick=e=>{if(!e.target.closest(\"button\"))drill(u.id)};n.onkeydown=e=>{if(e.key===\"Enter\")select(\"units\",u.id)};plane.append(n);elements.set(u.id,n)\n }\n function drawEdges(){svg.replaceChildren();const defs=N(\"defs\"),marker=N(\"marker\",{id:\"arrow\",markerWidth:8,markerHeight:8,refX:7,refY:4,orient:\"auto\"});marker.append(N(\"path\",{d:\"M0 0 L8 4 L0 8 Z\",fill:\"#7185a0\"}));defs.append(marker);svg.append(defs);const grouped=new Map();for(const r of p.relations){const a=represent.get(r.from),b=represent.get(r.to);if(!a||!b||a===b&&r.from!==r.to)continue;if(pm.get(r.to)===r.from&&visible.has(r.to)&&hierarchy(v).includes(r.type))continue;const q=JSON.stringify([a,b]);if(!grouped.has(q))grouped.set(q,{a,b,rs:[]});grouped.get(q).rs.push(r)}for(const {a,b,rs} of grouped.values()){const x=abs(a),y=abs(b);if(!x||!y)continue;const ax=x.x+x.w/2,ay=x.y+Math.min(x.h/2,45),bx=y.x+y.w/2,by=y.y+Math.min(y.h/2,45),dx=bx-ax,dy=by-ay,s1=Math.max(Math.abs(dx)/(x.w/2),Math.abs(dy)/Math.min(x.h/2,45),1),s2=Math.max(Math.abs(dx)/(y.w/2),Math.abs(dy)/Math.min(y.h/2,45),1);const d=a===b?`M${x.x+x.w},${ay-12} C${x.x+x.w+52},${ay-45} ${x.x+x.w+52},${ay+45} ${x.x+x.w},${ay+12}`:`M${ax+dx/s1},${ay+dy/s1} L${bx-dx/s2},${by-dy/s2}`;const line=N(\"path\",{d,stroke:\"#7185a0\",\"stroke-width\":1.6,fill:\"none\",\"marker-end\":\"url(#arrow)\"}),hit=N(\"path\",{d,stroke:\"transparent\",\"stroke-width\":16,fill:\"none\",class:\"edgehit\"});const choose=()=>{if(rs.length===1)select(\"relations\",rs[0].id);else if(guard()){selected=null;editing=null;formDirty=false;const ins=$(\"inspector\");ins.hidden=false;ins.replaceChildren(heading(\"关联 · \"+rs.length+\" 条\"));for(const r of rs)ins.append(B(r.type+\" · \"+unit(r.from).name+\" → \"+unit(r.to).name,()=>select(\"relations\",r.id),\"wide\"))}};hit.onclick=choose;const text=N(\"text\",{x:(ax+bx)/2,y:(ay+by)/2-8,\"text-anchor\":\"middle\",class:\"edgeLabel\"});text.textContent=rs.length===1?rs[0].type:rs.length+\" relations\";text.onclick=choose;svg.append(line,hit,text)}}\n function mini(){const el=$(\"mini\");el.replaceChildren();const ps=[...visible].map(id=>abs(id));const w=Math.max(1,...ps.map(a=>a.x+a.w)),h=Math.max(1,...ps.map(a=>a.y+a.h));const ms=N(\"svg\",{viewBox:`0 0 ${w+20} ${h+20}`});for(const a of ps)ms.append(N(\"rect\",{x:a.x,y:a.y,width:a.w,height:a.h,rx:4,fill:a.open?\"#dce5f2\":\"#8fa8cc\",stroke:\"#7185a0\",\"stroke-width\":2}));ms.append(N(\"rect\",{x:-camera.x/camera.z,y:-camera.y/camera.z,width:wrap.clientWidth/camera.z,height:wrap.clientHeight/camera.z,fill:\"none\",stroke:\"#5855c8\",\"stroke-width\":Math.max(w/100,2)}));el.append(ms)}\n function zoom(f,cx=wrap.clientWidth/2,cy=wrap.clientHeight/2){const z=Math.max(.15,Math.min(3,camera.z*f));camera.x=cx-(cx-camera.x)*z/camera.z;camera.y=cy-(cy-camera.y)*z/camera.z;camera.z=z;applyCamera();mini()}\n function fit(){const ps=[...visible].map(id=>abs(id));const w=Math.max(200,...ps.map(a=>a.x+a.w)),h=Math.max(120,...ps.map(a=>a.y+a.h));camera.z=Math.max(.15,Math.min(1.4,(wrap.clientWidth-80)/w,(wrap.clientHeight-80)/h));camera.x=(wrap.clientWidth-w*camera.z)/2;camera.y=(wrap.clientHeight-h*camera.z)/2;applyCamera();mini()}\n let pan=null;wrap.onpointerdown=e=>{if(e.button!==0||e.target.closest(\".node,.edgehit,.edgeLabel\"))return;pan={x:e.clientX,y:e.clientY,px:camera.x,py:camera.y};wrap.setPointerCapture(e.pointerId)};wrap.onpointermove=e=>{if(!pan)return;camera.x=pan.px+e.clientX-pan.x;camera.y=pan.py+e.clientY-pan.y;applyCamera();mini()};wrap.onpointerup=e=>{if(pan&&Math.hypot(e.clientX-pan.x,e.clientY-pan.y)<4){connectFrom=null;close()}pan=null};wrap.onpointercancel=()=>pan=null;wrap.addEventListener(\"wheel\",e=>{e.preventDefault();const a=wrap.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-a.left,e.clientY-a.top)},{passive:false});\n canvasRender={zoom,fit,highlight(){for(const [id,n]of elements)n.classList.toggle(\"selected\",selected?.kind===\"units\"&&selected.id===id)}};updateNodes();applyCamera();canvasRender.highlight();if(!camera.initialized){camera.initialized=true;requestAnimationFrame(()=>{if(canvasRender?.fit===fit)fit()})}if(!p.units.length)wrap.append(E(\"div\",\"empty\",\"此范围内没有符合当前 View 的对象\"))\n}\nfunction table(p,v){const t=E(\"table\"),head=E(\"tr\");const fields=v.displayFields?.length?v.displayFields:[...new Set(p.units.flatMap(u=>Object.keys(u.properties)))].slice(0,8);[\"名称\",\"类型\",...fields,\"关联\"].forEach(s=>head.append(E(\"th\",\"\",s)));t.append(head);for(const u of p.units){const tr=E(\"tr\");tr.append(E(\"td\",\"\",u.name),E(\"td\",\"\",u.type),...fields.map(f=>E(\"td\",\"\",valueText(u.properties[f]))),E(\"td\",\"\",String(p.relations.filter(r=>r.from===u.id||r.to===u.id).length)));tr.onclick=()=>select(\"units\",u.id);t.append(tr)}$(\"work\").append(t);const list=E(\"div\",\"relationList\");for(const r of p.relations)list.append(B(unit(r.from).name+\" → \"+unit(r.to).name+\" · \"+r.type,()=>select(\"relations\",r.id),\"plain\"));$(\"work\").append(list)}\nfunction tree(p,v){const pm=parentMap(p,v,scope()),used=new Set();function branch(u){const d=E(\"details\");d.open=true;const s=E(\"summary\");s.append(E(\"span\",\"\",u.name+\" · \"+u.type),B(\"查看\",()=>select(\"units\",u.id),\"plain\"),B(\"↗\",()=>drill(u.id),\"plain\"));d.append(s);used.add(u.id);for(const c of p.units.filter(x=>pm.get(x.id)===u.id))d.append(branch(c));return d}for(const u of p.units.filter(u=>!pm.has(u.id)))$(\"work\").append(branch(u));for(const u of p.units)if(!used.has(u.id))$(\"work\").append(branch(u));const list=E(\"div\",\"relationList\");for(const r of p.relations)if(pm.get(r.to)!==r.from)list.append(B(unit(r.from).name+\" → \"+unit(r.to).name+\" · \"+r.type,()=>select(\"relations\",r.id),\"plain\"));$(\"work\").append(list)}\nfunction heading(title){const h=E(\"div\",\"insHead\");h.append(E(\"h2\",\"\",title),B(\"×\",()=>close(),\"plain close\"));return h}\nfunction field(label,control){const l=E(\"label\",\"field\");l.append(E(\"span\",\"\",label),control);return l}\nfunction input(value,type=\"text\"){const x=E(\"input\");x.type=type;x.value=value??\"\";return x}\nfunction dropdown(values,value){const x=E(\"select\");for(const item of values){const [v,label]=Array.isArray(item)?item:[item,item];const o=E(\"option\",\"\",label);o.value=v;x.append(o)}x.value=value;return x}\nfunction guess(v){return typeof v===\"number\"?\"Number\":typeof v===\"boolean\"?\"Boolean\":typeof v===\"object\"?\"JSON\":\"Text\"}\nfunction propertyEditor(obj,defs){const box=E(\"div\",\"properties\"),rows=[];function add(k,value,def){const row=E(\"div\",\"property\"),name=input(k),type=dropdown(kinds,def?.type||guess(value)),val=E(\"div\",\"value\");name.disabled=!!def;type.disabled=!!def;const required=!!def?.required;let c,original=value,previous=type.value;function control(v){val.replaceChildren();const t=type.value;c=t===\"Boolean\"?dropdown([[\"\",\"—\"],[\"true\",\"true\"],[\"false\",\"false\"]],v===undefined?\"\":String(v)):t===\"JSON\"?E(\"textarea\"):input(v,t===\"Number\"?\"number\":t===\"Date\"?\"date\":\"text\");if(t===\"JSON\")c.value=v===undefined?\"\":JSON.stringify(v,null,2);if(t===\"Number\")c.step=\"any\";if(t===\"DateTime\")c.placeholder=\"ISO 日期时间\";val.append(c)}control(value);type.onchange=()=>{const val=c.value;let v;try{v=previous===\"Number\"&&val!==\"\"?Number(val):previous===\"Boolean\"&&val!==\"\"?val===\"true\":previous===\"JSON\"&&val!==\"\"?JSON.parse(val):val}catch{v=val}previous=type.value;control(v)};const del=B(\"×\",()=>{if(def){c.value=\"\";formDirty=true}else{rows.splice(rows.indexOf(item),1);row.remove();formDirty=true}},\"plain\");del.disabled=required;const item={name,type,read(){const raw=c.value;if(raw===\"\"&&type.value!==\"Text\")return undefined;if(type.value===\"Text\"&&raw===\"\"&&original===undefined&&!required)return undefined;if(type.value===\"Number\"){const n=Number(raw);if(!Number.isFinite(n))throw Error(\"无效数字\");return n}if(type.value===\"Boolean\")return raw===\"true\";if(type.value===\"JSON\")return JSON.parse(raw);return raw}};rows.push(item);row.append(name,type,del,val);box.append(row)}\n for(const [k,d]of Object.entries(defs||{}))add(k,obj[k],d);for(const [k,val]of Object.entries(obj||{}))if(!Object.hasOwn(defs||{},k))add(k,val,null);const plus=B(\"+ 自定义属性\",()=>{add(\"\",undefined,null);formDirty=true},\"wide\");return {box,plus,read(){const result=Object.create(null);for(const r of rows){const k=r.name.value.trim();if(!k)throw Error(\"属性名不能为空\");if(Object.hasOwn(result,k))throw Error(\"重复属性 \"+k);const val=r.read();if(val!==undefined)result[k]=val}return result}}}\nfunction renderInspector(){const ins=$(\"inspector\");if(!selected&&!editing){ins.hidden=true;return}ins.hidden=false;let kind,obj,existing;if(editing){({kind,obj,existing}=editing)}else{kind=selected.kind;obj=m[kind].find(x=>x.id===selected.id);existing=true}if(!obj){close(true);return}ins.replaceChildren(heading((existing?\"\":\"新增 · \")+(obj.name||obj.id||kind)),E(\"div\",\"sub\",kind+\" · \"+(existing?obj.id:\"草稿\")));const form=E(\"div\",\"form\");let read;const add=(label,el)=>{form.append(field(label,el));return el},properties=(defs={})=>{const editor=propertyEditor(obj.properties||{},defs);form.append(E(\"h3\",\"\",\"属性\"),editor.box,editor.plus);return editor};\n if(kind===\"units\"){const name=add(\"名称\",input(obj.name)),type=add(\"类型 / Schema\",input(obj.type));const datalist=E(\"datalist\");datalist.id=\"unitTypes\";for(const n of names()){const o=E(\"option\");o.value=n;datalist.append(o)}type.setAttribute(\"list\",\"unitTypes\");form.append(datalist);const schema=m.schemas.find(s=>s.id===obj.type),props=properties(schema?.fields||{});read=()=>({...obj,name:name.value.trim(),type:type.value.trim(),properties:props.read()});form.append(E(\"div\",\"hint\",\"修改类型后应用，再按新 Schema 编辑；未定义属性会保留。\"))}\n else if(kind===\"relations\"){const opts=m.units.map(u=>[u.id,u.name+\" · \"+u.type]);const from=add(\"起点\",dropdown(opts,obj.from)),to=add(\"终点\",dropdown(opts,obj.to)),type=add(\"关系类型\",input(obj.type));const dl=E(\"datalist\");dl.id=\"relationTypes\";for(const n of relTypes()){const o=E(\"option\");o.value=n;dl.append(o)}type.setAttribute(\"list\",\"relationTypes\");form.append(dl);const props=properties();read=()=>({...obj,from:from.value,to:to.value,type:type.value.trim(),properties:props.read()})}\n else if(kind===\"views\"){const name=add(\"名称\",input(obj.name));const types=add(\"对象类型（逗号分隔；空表示全部）\",input(obj.types.join(\", \"))),relations=add(\"关系类型（逗号分隔；空表示全部）\",input(obj.relations.join(\", \"))),h=add(\"用于展开层级的关系类型\",input(hierarchy(obj).join(\", \"))),fields=add(\"显示属性（空表示自动）\",input((obj.displayFields||[]).join(\", \"))),related=E(\"input\");related.type=\"checkbox\";related.checked=obj.relatedOnly;form.append(field(\"仅显示存在关联的对象\",related));const split=s=>[...new Set(s.split(\",\").map(x=>x.trim()).filter(Boolean))];read=()=>({...obj,name:name.value.trim(),types:split(types.value),relations:split(relations.value),hierarchy:split(h.value),displayFields:split(fields.value),relatedOnly:related.checked})}\n else{const id=add(\"Schema / Unit 类型\",input(obj.id));id.disabled=existing;const rows=E(\"div\",\"properties\"),entries=[];const addRow=(k,d)=>{const row=E(\"div\",\"property\"),name=input(k),type=dropdown(kinds,d.type),required=E(\"input\");required.type=\"checkbox\";required.checked=!!d.required;const item={name,type,required};entries.push(item);row.append(name,type,B(\"×\",()=>{entries.splice(entries.indexOf(item),1);row.remove();formDirty=true},\"plain\"),field(\"必填\",required));rows.append(row)};for(const [k,d]of Object.entries(obj.fields))addRow(k,d);form.append(rows,B(\"+ 字段定义\",()=>{addRow(\"\",{type:\"Text\"});formDirty=true},\"wide\"));read=()=>{const fields=Object.create(null);for(const r of entries){const n=r.name.value.trim();if(!n||Object.hasOwn(fields,n))throw Error(\"字段名不能为空或重复\");fields[n]={type:r.type.value,required:r.required.checked}}return {...obj,id:id.value.trim(),fields}}}\n form.addEventListener(\"input\",()=>{formDirty=true});form.addEventListener(\"change\",()=>{formDirty=true});ins.append(form);\n const apply=x=>{try{if(existing&&x.id!==obj.id)throw Error(\"已有 ID 不可修改\");if(!mutate(c=>{if(existing)c[kind]=c[kind].map(y=>y.id===obj.id?x:y);else c[kind].push(x)}))return;selected={kind,id:x.id};editing=null;formDirty=false;render();msg(\"已应用到工作草稿 · 请保存\")}catch(e){msg(e.message,true)}};\n const actions=E(\"div\",\"actions\");actions.append(B(\"应用修改\",()=>{try{apply(read())}catch(e){msg(e.message,true)}},\"primary\"));if(existing)actions.append(B(\"删除\",()=>{if(!confirm(\"删除 \"+(obj.name||obj.id)+\"？对象引用须先移除。\"))return;if(mutate(c=>{c[kind]=c[kind].filter(x=>x.id!==obj.id)})){close(true);syncTrail();if(viewId!==V().id)navigate(()=>{viewId=V().id});else render()}},\"danger\"));ins.append(actions);\n if(kind===\"units\"&&existing){const rel=m.relations.filter(r=>r.from===obj.id||r.to===obj.id);ins.append(E(\"h3\",\"\",\"关联 · \"+rel.length),B(\"进入内部 ↗\",()=>drill(obj.id),\"wide\"),B(\"+ Relation\",()=>createRelation(obj.id),\"wide\"));for(const r of rel){const other=unit(r.from===obj.id?r.to:r.from);const row=E(\"div\",\"relrow\");row.append(B((r.from===obj.id?\"→ \":\"← \")+other.name,()=>select(\"units\",other.id),\"plain\"),B(r.type,()=>select(\"relations\",r.id),\"plain\"));ins.append(row)}}\n const advanced=E(\"details\",\"advanced\");advanced.append(E(\"summary\",\"\",\"高级 JSON 编辑\"));const ta=E(\"textarea\");ta.value=JSON.stringify(obj,null,2);ta.oninput=()=>{formDirty=true};advanced.append(ta,B(\"应用 JSON\",()=>{try{apply(JSON.parse(ta.value))}catch(e){msg(e.message,true)}}));ins.append(advanced)\n}\n$(\"viewSelect\").onchange=e=>{const id=e.target.value;navigate(()=>{viewId=id});$(\"viewSelect\").value=viewId};$(\"density\").onchange=e=>{density=e.target.value;remember(\"density\",density);render()};$(\"zoomIn\").onclick=()=>canvasRender?.zoom(1.25);$(\"zoomOut\").onclick=()=>canvasRender?.zoom(.8);$(\"fit\").onclick=()=>canvasRender?.fit();$(\"newUnit\").onclick=createUnit;$(\"newRelation\").onclick=()=>createRelation();$(\"newView\").onclick=createView;$(\"editView\").onclick=()=>{if(m)select(\"views\",V().id)};$(\"schemas\").onclick=()=>{if(!m||!guard())return;selected=null;editing=null;formDirty=false;const ins=$(\"inspector\");ins.hidden=false;ins.replaceChildren(heading(\"Schema\"));for(const s of m.schemas)ins.append(B(s.id,()=>select(\"schemas\",s.id),\"wide\"));ins.append(B(\"+ Schema\",()=>newObject(\"schemas\",{id:\"Custom\",fields:{}},false),\"wide\"))};$(\"save\").onclick=save;$(\"reload\").onclick=load;$(\"export\").onclick=()=>{if(!m)return;const a=E(\"a\");a.href=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:\"application/json\"}));a.download=\"astermio-model.json\";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$(\"import\").onchange=async e=>{try{if(!guard())return;const x=JSON.parse(await e.target.files[0].text()),err=validate(x);if(err)throw Error(err);m=x;markDirty();viewId=V().id;syncTrail();close(true);await getLayout();render()}catch(err){msg(err.message,true)}finally{e.target.value=\"\"}};window.addEventListener(\"beforeunload\",e=>{if(dirty||formDirty){e.preventDefault();e.returnValue=\"\"}});load()\n})();</script></html>";
async function handle(req,env){const url=new URL(req.url),p=url.pathname;const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});if(p==="/api/v1/health")return json({ok:true,service:"astermio-api",experience:"0.2",storage:!!env.DATA});if(p==="/"){return new Response(HTML,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"}})}if(!p.startsWith("/api/experience/"))return json({error:"Not found"},404);if(!env.DATA)return json({error:"Storage unavailable"},503);const isModel=p==="/api/experience/model",isLayout=p==="/api/experience/layout",isUnit=p==="/api/experience/unit";if(!isModel&&!isLayout&&!isUnit)return json({error:"Not found"},404);const vid=url.searchParams.get("view")||"all";if(!/^[a-zA-Z0-9_-]{1,100}$/.test(vid))return json({error:"Invalid view"},400);const scopeId=url.searchParams.get("scope")||"";if(scopeId.length>300)return json({error:"Invalid scope"},400);const key=isLayout?(scopeId?"layouts/"+vid+"/scopes/"+encodeURIComponent(scopeId)+".json":"layouts/"+vid+".json"):"model.json";try{const stored=await env.DATA.get(key);const version=stored?.etag||null;const value=stored?await stored.json():isLayout?{}:SEED;if(req.method==="GET"){if(isUnit){const id=url.searchParams.get("id");const u=value.units.find(x=>x.id===id);return u?json({unit:u,relations:value.relations.filter(x=>x.from===id||x.to===id),schema:value.schemas.find(x=>x.id===u.type)||null}):json({error:"Unit not found"},404)}return json({[isLayout?"layout":"model"]:value,version,mode:"R2"})}if(req.method!=="PUT"||isUnit)return json({error:"Method not allowed"},405);if(req.headers.get("Origin")!==url.origin||!req.headers.get("Content-Type")?.startsWith("application/json"))return json({error:"Same-origin JSON required"},403);const raw=await req.text();if(raw.length>1000000)return json({error:"Payload too large"},413);let b;try{b=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}if(b.version!==version)return json({error:"版本冲突，请重新读取"},409);const v=isLayout?b.layout:b.model;const err=isLayout?(!v||typeof v!=="object"||Array.isArray(v)||Object.values(v).some(x=>!x||!Number.isFinite(x.x)||!Number.isFinite(x.y)||x.x<0||x.y<0||["w","h","compactW","compactH"].some(k=>x[k]!==undefined&&(!Number.isFinite(x[k])||x[k]<=0))||(x.parent!==undefined&&typeof x.parent!=="string")||(x.collapsed!==undefined&&typeof x.collapsed!=="boolean"))?"Invalid layout":null):validate(v);if(err)return json({error:err},422);const saved=await env.DATA.put(key,JSON.stringify(v),{onlyIf:version?{etagMatches:version}:{etagDoesNotMatch:"*"},httpMetadata:{contentType:"application/json"}});return saved?json({version:saved.etag}):json({error:"版本冲突，请重新读取"},409)}catch(e){return json({error:"Storage request failed"},500)}}
export {validate,project,selfTest,hierarchy,scopedProject,parentMap};
export default {fetch:handle};

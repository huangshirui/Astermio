// SPDX-License-Identifier: AGPL-3.0-or-later
// Generate the self-contained browser-local preview from the actual workbench.
import {buildGraphAsset} from "./build-graph-asset.mjs";
import {buildMermaidAsset} from "./build-mermaid-asset.mjs";
import {writeFile} from "node:fs/promises";

await buildGraphAsset();
const mermaidAsset=await buildMermaidAsset();
const {default:worker}=await import("./worker.mjs");
const base="https://example.com";
const page=await worker.fetch(new Request(base+"/"),{});
if(!page.ok)throw Error("Unable to render workbench");
let html=await page.text();
const seedResponse=await worker.fetch(new Request(base+"/api/experience/model?workspace=example"),{DATA:{get:async()=>null}});
if(!seedResponse.ok)throw Error("Unable to load synthetic fixture");
const {model}=await seedResponse.json();
const seed=JSON.stringify(model).replace(/</g,"\\u003c");
const previewApi=String.raw`const previewSeed=`+seed+String.raw`;
const previewPrefix="astermio-preview-v3:";
async function api(path,body){
 const registryKey=previewPrefix+"workspaces";
 const registry=local(registryKey,{workspaces:[{id:"example",name:"Example",deleted:false}],version:null});
 if(path==="workspaces"){
  if(body===undefined)return clone(registry);
  if(body.version!==registry.version)throw Error("Workspace registry conflict");
  const error=validateWorkspaces(body.workspaces,registry.workspaces);if(error)throw Error(error);
  const next={workspaces:clone(body.workspaces),version:crypto.randomUUID()};remember(registryKey,next);return {version:next.version};
 }
 if(!registry.workspaces.some(w=>w.id===workspace&&!w.deleted))throw Error("Unknown workspace");
 const draftKey=previewPrefix+workspace+":workspace-v1",saved=local(draftKey,null);
 if(path==="workspace-revision")return {version:saved?.version??null};
 if(path==="workspace"&&body===undefined){
  if(saved)return clone(saved);
  const model=local(previewPrefix+workspace+":model",null)?.model??(workspace==="example"?previewSeed:{formatVersion:3,units:[],relations:[],schemas:[],views:[{id:"all",name:"Overview",types:[],relations:[],relatedOnly:false}]});
  const layouts={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i),prefix="astermio."+previewPrefix+workspace+":layout?";if(!k?.startsWith(prefix))continue;const q=new URLSearchParams(k.slice(prefix.length)),entry=JSON.parse(localStorage.getItem(k));if(entry?.layout)layouts[JSON.stringify([q.get("view")||"all",q.get("scope")||""])]=entry.layout}
  return {model,layouts,version:null};
 }
 if(path==="workspace"){
  const commit=()=>{const current=local(draftKey,null);if((current?.version??null)!==body.version){const error=Error("Online version updated — reload before saving");error.status=409;throw error}
   const err=validate(body.model);if(err)throw Error(err);for(const [k,l] of Object.entries(body.layouts)){const [view,scope]=JSON.parse(k);frameDomain.validateLayout(l,body.model);frameDomain.projectFrames(body.model,body.model.views.find(v=>v.id===view),scope,l)}
   const next={version:crypto.randomUUID(),model:clone(body.model),layouts:clone(body.layouts)};remember(draftKey,next);return {version:next.version}};
  return navigator.locks?navigator.locks.request(draftKey,commit):commit();
 }
 const modelKey=previewPrefix+workspace+":model",empty={formatVersion:3,units:[],relations:[],schemas:[],views:[{id:"all",name:"Overview",types:[],relations:[],relatedOnly:false}]};
 const current=local(modelKey,null)?.model??(workspace==="example"?previewSeed:empty);
 const isLayout=path.startsWith("layout?");if(path!=="model"&&!isLayout)throw Error("Unknown preview path");
 const k=previewPrefix+workspace+":"+path,stored=local(k,null),field=isLayout?"layout":"model";
 if(body===undefined){
  if(isLayout)return {layout:pack(unpack(stored?.layout??frameDomain.emptyLayout()),current),version:stored?.version??null,mode:"Local preview"};
  return {model:clone(current),version:stored?.version??null,mode:"Local preview"};
 }
 if((stored?.version??null)!==body.version)throw Error("Preview version conflict — reload");
 if(isLayout){
  frameDomain.validateLayout(body.layout,current);
  const q=new URLSearchParams(path.slice(path.indexOf("?")+1)),v=current.views.find(v=>v.id===q.get("view"));if(!v)throw Error("Unknown view");
  const scope=q.get("scope")??"";if(scope&&!current.units.some(u=>u.id===scope))throw Error("Unknown scope");
  frameDomain.projectFrames(current,v,scope,body.layout);
 }else{const error=validate(body.model);if(error)throw Error(error)}
 const next={version:crypto.randomUUID(),[field]:clone(body[field])};remember(k,next);return {version:next.version};
}
`;
const start=html.indexOf("async function api(path,body)");
const end=html.indexOf("\nlet activeDialog=",start);
if(start<0||end<0)throw Error("Unable to find preview API insertion point");
html=html.slice(0,start)+previewApi+html.slice(end);
html=html.replace("const gh=makeGitHubClient();","const gh=makeGitHubClient(true);");
const workerSource=`// SPDX-License-Identifier: AGPL-3.0-or-later
const HTML=${JSON.stringify(html)};
const MERMAID_ASSET=${JSON.stringify(mermaidAsset)};
export default {fetch(req){const u=new URL(req.url);if(u.pathname==="/assets/mermaid.min.js"&&req.method==="GET")return new Response(MERMAID_ASSET,{headers:{"content-type":"application/javascript; charset=utf-8","cache-control":"public, max-age=3600","x-content-type-options":"nosniff"}});if(u.pathname==="/api/v1/health")return Response.json({ok:true,mode:"local-example-preview",formatVersion:3});if(u.pathname!=="/")return new Response("Not found",{status:404});return new Response(HTML,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'"}})}};
`;
const output=process.argv[2]??"preview-worker.mjs";await writeFile(output,workerSource);
console.log("Generated browser-local preview",output);


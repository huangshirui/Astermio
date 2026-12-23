// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {serializeWorkspace,parseWorkspace,mergeFiles,diffFiles,workspacePath} from "./github-format.mjs";
import {GitHubStorage} from "./github-storage.mjs";
import {validateModel,validateLayout,projectFrames,emptyLayout} from "./frame-domain.mjs";
import worker from "./worker.mjs";

const unit=id=>({id,name:id,type:"service",parentId:null,properties:{}});
const snapshot={model:{formatVersion:3,units:[{...unit("a"),notes:"中文\n\n```mermaid\ngraph TD\nA-->B\n```\n"},unit("b")],relations:[{id:"r",from:"a",to:"b",type:"calls",properties:{}}],schemas:[],views:[{id:"all",name:"Overview",types:[],relations:[],relatedOnly:false}]},layouts:{"[\"all\",\"\"]":emptyLayout()}};
function validate(s){validateModel(s.model);for(const [k,l] of Object.entries(s.layouts)){const [v,id]=JSON.parse(k);validateLayout(l,s.model);projectFrames(s.model,s.model.views.find(x=>x.id===v),id,l)}}
const base=serializeWorkspace(snapshot,"Synthetic Example");
assert.deepEqual(JSON.parse(JSON.stringify(parseWorkspace(base))),{name:"Synthetic Example",...snapshot});
assert(!base.get("units/a.json").includes("notes"));assert(base.get("notes/a.md").includes("mermaid"));
assert.throws(()=>workspacePath("../test"));assert.throws(()=>workspacePath(".git/test"));
const local=structuredClone(snapshot);local.model.units[0].name="Local";
const remote=structuredClone(snapshot);remote.model.units[1].name="Remote";remote.model.units.push(unit("c"));
const merged=mergeFiles(base,serializeWorkspace(local,"Synthetic Example"),serializeWorkspace(remote,"Synthetic Example"));
assert.deepEqual(merged.conflicts,[]);const combined=parseWorkspace(merged.files);validate(combined);
assert.deepEqual(combined.model.units.map(u=>u.name),["Local","Remote","c"]);
const conflicting=structuredClone(remote);conflicting.model.units[0].name="Conflict";
assert.deepEqual(mergeFiles(base,serializeWorkspace(local,"Synthetic Example"),serializeWorkspace(conflicting,"Synthetic Example")).conflicts,["units/a.json"]);
const rel1=structuredClone(snapshot),rel2=structuredClone(snapshot);
rel1.model.relations.push({id:"r1",from:"b",to:"a",type:"calls",properties:{}});
rel2.model.relations.push({id:"r2",from:"b",to:"a",type:"reads",properties:{}});
assert.equal(parseWorkspace(mergeFiles(base,serializeWorkspace(rel1,"Synthetic Example"),serializeWorkspace(rel2,"Synthetic Example")).files).model.relations.length,3);
const note=structuredClone(snapshot);note.model.units[0].notes="changed";assert.deepEqual(diffFiles(base,serializeWorkspace(note,"Synthetic Example")).additions.map(x=>x.path),["notes/a.md"]);

// Simulated GitHub with immutable trees and expectedHeadOid. No network or real repo data.
const repo={id:42,full_name:"example-owner/example-repo",owner:{login:"example-owner"},private:true,permissions:{push:true},default_branch:"main",writable:true,anonymous:false};
const hash=x=>createHash("sha1").update(x).digest("hex"),trees=new Map(),commits=new Map(),refs=new Map(),blobs=new Map();
function buildTree(files){
  const dirs=new Map(),entries=[];
  for(const [path,content] of files){
    const index=path.indexOf("/");
    if(index<0){const sha=hash(content);blobs.set(sha,content);entries.push({path,type:"blob",mode:"100644",sha,size:Buffer.byteLength(content)})}
    else{const dir=path.slice(0,index);if(!dirs.has(dir))dirs.set(dir,new Map());dirs.get(dir).set(path.slice(index+1),content)}
  }
  for(const [path,f] of dirs)entries.push({path,type:"tree",mode:"040000",sha:buildTree(f)});
  const oid=hash(JSON.stringify(entries.sort((a,b)=>a.path.localeCompare(b.path))));trees.set(oid,entries);return oid
}
function commit(files,parent="",message=""){const tree=buildTree(files),oid=hash(tree+parent);commits.set(oid,{tree:{sha:tree},files,message,parents:parent?[{sha:parent}]:[]});return oid}
const files=new Map([...base].map(([path,content])=>[".astermio/"+path,content]));files.set("src/example.js","export const example = 1;");files.set(".astermio/README.md","Keep this");
const first=commit(files);refs.set("main",first);
let lastInput=null,commitCount=0,protectedBranch=false;
const reply=(value,status=200)=>Response.json(value,{status});
async function mockFetch(raw,init={}){
  const url=new URL(raw),path=url.pathname,body=init.body&&JSON.parse(init.body);
  if(path==="/repos/"+repo.full_name||path==="/repositories/42")return reply(repo);
  if(path.endsWith("/branches"))return reply([...refs.keys()].map(name=>({name})));
  if(path.endsWith("/git/ref/heads/main"))return refs.has("main")?reply({object:{sha:refs.get("main")}}):reply({},404);
  if(path.includes("/contents/")&&init.method==="PUT"){
    assert(!refs.size,"bootstrap only an empty repository");
    assert.equal(body.branch,undefined,"use the repository default branch");
    const file=decodeURIComponent(path.split("/contents/")[1]);
    const oid=commit(new Map([[file,Buffer.from(body.content,"base64").toString("utf8")]]),"",body.message);
    refs.set("main",oid);commitCount++;return reply({commit:{sha:oid}},201)
  }
  if(path.includes("/git/commits/")){const c=commits.get(path.split("/").at(-1));return c?reply({tree:c.tree,message:c.message,parents:c.parents}):reply({},404)}
  if(path.includes("/git/trees/")){
    const oid=path.split("/").at(-1);const flatten=(id,prefix="")=>trees.get(id).flatMap(e=>[{...e,path:prefix+e.path},...(e.type==="tree"?flatten(e.sha,prefix+e.path+"/"):[])]);
    return reply({tree:url.searchParams.has("recursive")?flatten(oid):trees.get(oid),truncated:false})
  }
  if(path==="/graphql"&&body.query.startsWith("query")){
    const data={};for(const [k,v] of Object.entries(body.variables))if(/^p\d+$/.test(k)){const idx=v.indexOf(":"),c=commits.get(v.slice(0,idx)),text=c.files.get(v.slice(idx+1));data["b"+k.slice(1)]={text,isBinary:false,isTruncated:false}}return reply({data:{repository:data}})
  }
  if(path==="/graphql"&&body.query.startsWith("mutation")){
    const input=body.variables.input;lastInput=input;
    assert.deepEqual(input.branch,{repositoryNameWithOwner:repo.full_name,branchName:"main"},"GitHub CommittableBranch schema uses branchName, not refName");
    if(protectedBranch)return reply({errors:[{message:"Branch protection requires pull request"}]});
    const head=refs.get("main");if(input.expectedHeadOid!==head)return reply({errors:[{message:"Expected head oid mismatch"}]});
    const next=new Map(commits.get(head).files);
    for(const f of input.fileChanges.additions)next.set(f.path,Buffer.from(f.contents,"base64").toString("utf8"));
    for(const f of input.fileChanges.deletions)next.delete(f.path);
    const oid=commit(next,head);refs.set("main",oid);commitCount++;return reply({data:{createCommitOnBranch:{commit:{oid}}}})
  }
  throw Error("Unexpected mock request "+path)
}
const gh=new GitHubStorage("synthetic",mockFetch);
const loaded=await gh.load(repo,"main",".astermio",validate);
const newSource=new Map(commits.get(first).files);newSource.set("src/example.js","export const example = 2;");const codeOnly=commit(newSource,first);refs.set("main",codeOnly);
const rev=await gh.revision(repo,"main",".astermio");assert.equal(rev.tree,loaded.version.split(":")[1]);
const saved=await gh.save(repo,"main",".astermio",{...local,version:loaded.version,message:"Rename a"},validate);
assert.equal(lastInput.expectedHeadOid,codeOnly);assert.equal(commitCount,1);
assert.equal(lastInput.fileChanges.additions.length,1);assert.equal(lastInput.fileChanges.additions[0].path,".astermio/units/a.json");
assert.equal(commits.get(refs.get("main")).files.get("src/example.js"),newSource.get("src/example.js"));
assert.equal(commits.get(refs.get("main")).files.get(".astermio/README.md"),"Keep this");
const automatic=await gh.save(repo,"main",".astermio",{...remote,version:loaded.version},validate);
assert.deepEqual(automatic.model.units.map(u=>u.name),["Local","Remote","c"]);assert.equal(commitCount,2);
await assert.rejects(gh.save(repo,"main",".astermio",{...conflicting,version:loaded.version},validate),e=>e.status===409&&e.message.includes("units/a.json"));
const invalid=structuredClone(snapshot);invalid.model.units=invalid.model.units.filter(u=>u.id!=="a");invalid.model.relations=[];
const remoteRelation=structuredClone(automatic);remoteRelation.model.relations.push({id:"added",from:"b",to:"a",type:"reads",properties:{}});
const beforeRelation=await gh.save(repo,"main",".astermio",{...remoteRelation,version:automatic.version},validate);
await assert.rejects(gh.save(repo,"main",".astermio",{...invalid,version:automatic.version},validate));
protectedBranch=true;const back=structuredClone(beforeRelation);back.model.units[0].name="Another change";
await assert.rejects(gh.save(repo,"main",".astermio",back,validate),e=>e.status===403);
await assert.rejects(gh.save({...repo,writable:false},"main",".astermio",back,validate),e=>e.status===403);
assert.equal(commitCount,3);
protectedBranch=false;
const newCommit=await gh.initialize(repo,"main","new-workspace",snapshot,"Synthetic new workspace",validate);
assert.equal(refs.get("main"),newCommit);
assert.equal(commitCount,4);
assert.equal((await gh.load(repo,"main","new-workspace",validate)).name,"Synthetic new workspace");
// Empty repositories use the Contents API for the first managed file and the
// usual expected-HEAD commit for the remaining files. No README is introduced.
refs.clear();
await assert.rejects(gh.initialize({...repo,writable:false},"main",".astermio",snapshot,"Synthetic bootstrap",validate,true),e=>e.status===403);
await assert.rejects(gh.initialize(repo,"other",".astermio",snapshot,"Synthetic bootstrap",validate,true),e=>e.status===422);
assert.equal(refs.size,0);
const countBeforeBootstrap=commitCount;
protectedBranch=true;
await assert.rejects(gh.initialize(repo,"main",".astermio",snapshot,"Synthetic bootstrap",validate,true),e=>e.status===403);
assert.equal(commitCount,countBeforeBootstrap+1);
assert.deepEqual([...commits.get(refs.get("main")).files.keys()],[".astermio/relations.json"]);
protectedBranch=false;
const completedBootstrap=await gh.initialize(repo,"main",".astermio",snapshot,"Synthetic bootstrap",validate);
assert.equal(commitCount,countBeforeBootstrap+2);
assert.deepEqual((await gh.load(repo,"main",".astermio",validate)).model,snapshot.model);
assert.equal(commits.get(completedBootstrap).files.size,base.size);
await assert.rejects(gh.initialize(repo,"main",".astermio",snapshot,"Synthetic bootstrap",validate,true),e=>e.status===409);
assert.equal(commitCount,countBeforeBootstrap+2);
// Restore the original repository for the following OAuth/API tests.
refs.set("main",newCommit);


// Disabled integration preserves existing Cloud behavior; authenticated actions
// require a session before any repository lookup, even if an ID is supplied.
const env={DATA:{get:async()=>null},GITHUB_APP_SLUG:"example-app",GITHUB_CLIENT_ID:"synthetic",GITHUB_CLIENT_SECRET:"synthetic",GITHUB_SESSION_SECRET:"synthetic"};
const start="https://example.com/api/experience/github/";
const status=await worker.fetch(new Request(start+"status"),{});assert.deepEqual(await status.json(),{enabled:false,connected:false,links:[]});
assert.equal((await worker.fetch(new Request(start+"workspace?workspace=gh-unknown"),env)).status,401);
const html=await (await worker.fetch(new Request("https://example.com/"),{})).text();const script=html.match(/<script>([\s\S]*)<\/script>/)[1];assert.doesNotThrow(()=>new Function(script));
// The injected GitHub client shares the editor's lexical scope, not window globals.
const iife=script.indexOf("(function client(){"),factory=script.indexOf("const makeGitHubClient="),startup=script.indexOf("const gh=makeGitHubClient();");
assert(iife>=0&&factory>iife&&startup>factory,"GitHub client factory must be defined inside the editor closure");
console.log("GitHub format, independent edits, relation merge, atomic commit, protected/read-only branches, source isolation, and authorization gate passed");

// Exercise the actual authorization callback and per-user registry routing
// using synthetic GitHub responses and conditional R2 storage.
const objects=new Map();let sequence=0,identity=101;
const DATA={
 async get(k){const row=objects.get(k);return row?{etag:row.etag,json:async()=>JSON.parse(row.body)}:null},
 async put(k,body,{onlyIf}={}){const row=objects.get(k);if(onlyIf?.etagMatches!==undefined&&onlyIf.etagMatches!==row?.etag||onlyIf?.etagDoesNotMatch==="*"&&row)return null;const next={body,etag:String(++sequence)};objects.set(k,next);return next},
 async delete(k){objects.delete(k)}
};
const configured={...env,DATA};
const realFetch=globalThis.fetch;let tokenFailure=null;
globalThis.fetch=async function(raw,init){
 assert(this===undefined,"fetch must not be invoked with the storage instance as receiver");
 assert.equal(init.headers["User-Agent"],"Astermio");
 const url=new URL(raw);
 if(url.hostname==="github.com"&&url.pathname==="/login/oauth/access_token"){assert.equal(init.redirect,"manual");assert(new URLSearchParams(init.body).get("code_verifier"));if(tokenFailure)return tokenFailure();return reply({access_token:"synthetic-user-token",expires_in:3600})}
 if(url.pathname==="/user")return reply({id:identity,login:"example-user-"+identity});
 return mockFetch(raw,init)
};
try{
 async function login(){
   const startResponse=await worker.fetch(new Request(start+"authorize"),configured);
   assert.equal(startResponse.status,303);
   const authorization=new URL(startResponse.headers.get("Location")),state=authorization.searchParams.get("state");
   assert.equal(authorization.searchParams.get("code_challenge_method"),"S256");
   const stateCookie=startResponse.headers.getSetCookie()[0].split(";")[0];
   const cb=await worker.fetch(new Request(start+"callback?code=synthetic&state="+state,{headers:{Cookie:stateCookie}}),configured);
   assert.equal(cb.status,303);
   const sessionCookie=cb.headers.getSetCookie()[0];assert(sessionCookie.includes("HttpOnly")&&sessionCookie.includes("Secure")&&sessionCookie.includes("SameSite=Lax"));
   assert(!sessionCookie.includes("synthetic-user-token"));return sessionCookie.split(";")[0]
 }
 async function call(action,cookie,body,origin="https://example.com"){
   const request=new Request(start+action,{headers:{Cookie:cookie,...(body?{Origin:origin,"Content-Type":"application/json"}:{})},...(body?{method:"PUT",body:JSON.stringify(body)}:{})});
   const r=await worker.fetch(request,configured);return {status:r.status,...await r.json()}
 }
 async function rejectedLogin(failure,message,status){
   tokenFailure=failure;
   const a=await worker.fetch(new Request(start+"authorize"),configured);
   const state=new URL(a.headers.get("Location")).searchParams.get("state");
   const cb=await worker.fetch(new Request(start+"callback?code=synthetic&state="+state,{headers:{Cookie:a.headers.getSetCookie()[0].split(";")[0]}}),configured);
   assert.equal(cb.status,status);assert.deepEqual(await cb.json(),{error:message});assert.equal(cb.headers.get("Set-Cookie"),null);tokenFailure=null;
 }
 await rejectedLogin(()=>new Response(null,{status:302,headers:{Location:"https://example.invalid/"}}),"GitHub token exchange returned an unexpected redirect",502);
 await rejectedLogin(()=>reply({error:"bad_verification_code"}),"Authorization code is invalid or expired; reconnect",401);
 const alice=await login();
 assert.equal((await call("status",alice)).user.id,101);
 assert.equal((await call("link",alice,{repository:repo.full_name,directory:".astermio",branch:"main",create:false},"https://other.example")).status,403);
 const linked=await call("link",alice,{repository:repo.full_name,directory:".astermio",branch:"main",create:false});
 assert.equal(linked.status,200);assert.equal((await call("status",alice)).links.length,1);
 const id=linked.link.id;
 assert.equal((await call("workspace?workspace="+id,alice)).status,200);
 assert.equal((await call("copy-cloud?workspace="+id,alice,{name:"Synthetic cloud copy",confirmCloud:false})).status,422);
 const copied=await call("copy-cloud?workspace="+id,alice,{name:"Synthetic cloud copy",confirmCloud:true});
 assert.equal(copied.status,200);
 const cloud=await worker.fetch(new Request("https://example.com/api/experience/workspace?workspace="+copied.id),configured);
 assert.equal(cloud.status,200);assert.deepEqual((await cloud.json()).model,(await gh.load(repo,"main",".astermio",validate)).model);
 repo.private=false;
 const countBefore=commitCount;
 assert.equal((await call("link",alice,{repository:repo.full_name,directory:"new-directory",branch:"main",create:true,name:"Public example"})).status,422);
 assert.equal(commitCount,countBefore);
 repo.private=true;
 identity=202;const bob=await login();
 assert.equal((await call("status",bob)).links.length,0);
 assert.equal((await call("workspace?workspace="+id,bob)).status,404);
 assert.equal((await call("unlink?workspace="+id,bob,{})).status,404);
 assert(!JSON.stringify([...objects.values()]).includes("synthetic-user-token"),"server token encrypted");
 assert.equal((await call("unlink?workspace="+id,alice,{})).status,200);
 assert.equal((await call("status",alice)).links.length,0);
 assert(commits.get(refs.get("main")).files.has(".astermio/workspace.json"),"unlink does not delete repository data");
 assert.equal((await call("disconnect",alice,{})).status,200);
 assert.equal((await call("status",alice)).connected,false);
 const newSession=await login();refs.clear();
 const picked=await call("repository?repository="+encodeURIComponent(repo.full_name),newSession);
 assert.equal(picked.status,200);assert.deepEqual(picked.branches,[]);assert.equal(picked.repository.defaultBranch,"main");
 const fresh={repository:repo.full_name,directory:".astermio",branch:"main",create:true,name:"Empty repository example",initializeEmpty:true};
 repo.private=false;assert.equal((await call("link",newSession,fresh)).status,422);assert.equal(refs.size,0);repo.private=true;
 const boot=await call("link",newSession,fresh);assert.equal(boot.status,200);assert.equal(boot.branch,"main");
 assert.equal((await call("workspace?workspace="+boot.link.id,newSession)).status,200)
}finally{globalThis.fetch=realFetch}
console.log("OAuth PKCE, encrypted server sessions, CSRF, account isolation, and safe unlink passed");

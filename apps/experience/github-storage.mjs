// SPDX-License-Identifier: AGPL-3.0-or-later
import {workspacePath,managedPath,serializeWorkspace,parseWorkspace,diffFiles,mergeFiles} from "./github-format.mjs";
export class GitHubError extends Error {constructor(message,status=502){super(message);this.status=status}}
const fail=(message,status)=>{throw new GitHubError(message,status)};
const enc=encodeURIComponent,shaOk=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const utf8=new TextEncoder(),decode=new TextDecoder("utf-8",{fatal:true});
export const base64=bytes=>{let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
export const unbase64=s=>Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0));
const fileContent=s=>base64(utf8.encode(s));
const repoName=s=>{if(typeof s!=="string"||!/^[-\w.]+\/[-\w.]+$/.test(s)||s.split("/").some(p=>p==="."||p===".."))fail("Enter owner/repository",422);return s};
const branchName=s=>{if(typeof s!=="string"||!s||s.length>250||s.startsWith("-")||s.startsWith("/")||s.endsWith("/")||s.endsWith(".")||s.includes("..")||s.includes("@{")||/[\s~^:?*\[\\\x00-\x1f]/.test(s)||s.split("/").some(p=>!p||p.startsWith(".")||p.endsWith(".lock")))fail("Invalid branch name",422);return s};
export class GitHubStorage {
  constructor(token,fetcher=fetch){this.token=token;this.fetcher=(...args)=>fetcher(...args)}
  async request(path,body,anonymous=false,method){
    const response=await this.fetcher("https://api.github.com"+path,{method:method||(body===undefined?"GET":"POST"),headers:{
      Accept:"application/vnd.github+json","User-Agent":"Astermio","X-GitHub-Api-Version":"2022-11-28",
      ...(anonymous?{}:{Authorization:"Bearer "+this.token}),...(body===undefined?{}:{"Content-Type":"application/json"})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual"});
    if(response.status>=300&&response.status<400)fail("GitHub returned an unexpected redirect",502);
    let result;try{result=await response.json()}catch{fail("GitHub returned an invalid response",502)}
    if(!response.ok)fail(response.status===401?"Reconnect GitHub":response.status===404?"Repository, branch or file unavailable":response.status===403?"GitHub access denied or rate limit reached":response.status===422?"GitHub rejected the requested change":"GitHub request failed",response.status);
    return result;
  }
  async graphql(query,variables){
    const r=await this.request("/graphql",{query,variables});
    if(r.errors?.length){
      const message=r.errors.map(e=>e.message).join("; ");
      // Never echo upstream errors (which can contain access details).
      if(/expected|head.*changed|stale/i.test(message))fail("Branch changed during commit. Retry Save.",409);
      if(/protect|rule|pull request|permission|not permitted|denied|not accessible/i.test(message))fail("Branch protection or repository permissions prevent this commit. Create a working branch.",403);
      fail("GitHub rejected the operation",422)
    }return r.data;
  }
  async repo(name){
    const path="/repos/"+repoName(name);
    try{const r=await this.request(path);return {...r,anonymous:false,writable:!!r.permissions?.push}}
    catch(e){if(![403,404].includes(e.status))throw e;const r=await this.request(path,undefined,true);if(r.private||r.visibility!=="public")fail("Repository unavailable",404);return {...r,anonymous:true,writable:false}}
  }
  async repositoryId(id,fallback){
    if(!Number.isSafeInteger(id))fail("Invalid repository identity",422);
    try{const r=await this.request("/repositories/"+id);return {...r,anonymous:false,writable:!!r.permissions?.push}}
    catch(e){if(![403,404].includes(e.status))throw e;return this.repo(fallback)}
  }
  async ref(repo,branch){return this.request("/repos/"+repo.full_name+"/git/ref/heads/"+branchName(branch).split("/").map(enc).join("/"),undefined,repo.anonymous)}
  async head(repo,branch){const r=await this.ref(repo,branch);if(!shaOk(r.object?.sha))fail("Invalid branch HEAD");return r.object.sha}
  async tree(repo,oid){return this.request("/repos/"+repo.full_name+"/git/trees/"+oid,undefined,repo.anonymous)}
  async locate(repo,commit,dir){
    if(!shaOk(commit))fail("Invalid revision",422);
    const c=await this.request("/repos/"+repo.full_name+"/git/commits/"+commit,undefined,repo.anonymous);
    let tree=c.tree.sha;
    for(const part of workspacePath(dir).split("/")){
      const t=await this.tree(repo,tree);if(t.truncated)fail("Repository tree too large");
      const entry=t.tree.find(x=>x.path===part);if(!entry)return null;
      if(entry.type!=="tree")fail("Workspace directory is occupied by a file",409);tree=entry.sha
    }return tree
  }
  async revision(repo,branch,dir){const head=await this.head(repo,branch),tree=await this.locate(repo,head,dir);return {head,tree,version:head+":"+(tree||"-")}}
  async entries(repo,tree){
    if(!tree)return [];
    const r=await this.request("/repos/"+repo.full_name+"/git/trees/"+tree+"?recursive=1",undefined,repo.anonymous);
    if(r.truncated)fail("Workspace tree too large");
    const entries=r.tree.filter(e=>managedPath(e.path));
    if(entries.some(e=>e.type!=="blob"||e.mode!=="100644"))fail("Workspace contains unsupported managed entries");
    if(entries.length>10000||entries.reduce((n,e)=>n+(e.size||0),0)>16*1024*1024)fail("Workspace too large",413);
    return entries;
  }
  async files(repo,commit,dir,tree){
    const entries=await this.entries(repo,tree),out=new Map();
    if(!repo.anonymous){
      // Fetch many files per GraphQL request without downloading the source repository.
      for(let i=0;i<entries.length;i+=40){
        const batch=entries.slice(i,i+40),[owner,name]=repo.full_name.split("/");
        const variables={owner,name,...Object.fromEntries(batch.map((e,j)=>["p"+j,commit+":"+dir+"/"+e.path]))};
        const query="query($owner:String!,$name:String!,"+batch.map((_,j)=>"$p"+j+":String!").join(",")+"){repository(owner:$owner,name:$name){"+batch.map((_,j)=>"b"+j+":object(expression:$p"+j+"){... on Blob{text isBinary isTruncated}}").join(" ")+"}}";
        const data=await this.graphql(query,variables);
        batch.forEach((e,j)=>{const file=data.repository?.["b"+j];if(!file||file.isBinary||file.isTruncated||typeof file.text!=="string")fail("Unable to read workspace file: "+e.path);out.set(e.path,file.text)})
      }
    }else{
      for(let i=0;i<entries.length;i+=8)await Promise.all(entries.slice(i,i+8).map(async e=>{
        const b=await this.request("/repos/"+repo.full_name+"/git/blobs/"+e.sha,undefined,true);
        if(b.encoding!=="base64")fail("Unsupported file encoding");out.set(e.path,decode.decode(unbase64(b.content)))
      }))
    }return out;
  }
  async load(repo,branch,dir,validate){
    const rev=await this.revision(repo,branch,dir);
    const snapshot=parseWorkspace(await this.files(repo,rev.head,dir,rev.tree));validate(snapshot);
    return {...snapshot,version:rev.version,head:rev.head,writable:repo.writable,public:!repo.private}
  }
  async commit(repo,branch,dir,head,before,after,message){
    if(!repo.writable)fail("Repository is read-only",403);
    const {additions,deletions}=diffFiles(before,after);
    if(!additions.length&&!deletions.length)return head;
    const input={branch:{repositoryNameWithOwner:repo.full_name,branchName:branchName(branch)},expectedHeadOid:head,message:{headline:message.slice(0,200)},fileChanges:{
      additions:additions.map(f=>({path:dir+"/"+f.path,contents:fileContent(f.contents)})),
      deletions:deletions.map(f=>({path:dir+"/"+f.path}))}};
    const data=await this.graphql("mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}",{input});
    const oid=data.createCommitOnBranch?.commit?.oid;if(!shaOk(oid))fail("Commit result unavailable");return oid
  }
  async save(repo,branch,dir,body,validate){
    if(!repo.writable)fail("Repository is read-only",403);
    validate(body);
    const rev=await this.revision(repo,branch,dir);
    const match=/^([a-f0-9]{40}):([a-f0-9]{40}|-)$/.exec(body.version||"");if(!match)fail("Missing base revision",409);
    const baseHead=match[1],baseTree=match[2]==="-"?null:match[2];
    if(baseTree===null||!rev.tree)fail("Workspace no longer exists; keep your draft",409);
    const remoteRaw=await this.files(repo,rev.head,dir,rev.tree);
    const remote=parseWorkspace(remoteRaw);validate(remote);
    const remoteFiles=serializeWorkspace(remote,remote.name);
    let baseFiles=remoteFiles,base=remote;
    if(baseTree!==rev.tree){
      if(await this.locate(repo,baseHead,dir)!==baseTree)fail("Base revision unavailable",409);
      base=parseWorkspace(await this.files(repo,baseHead,dir,baseTree));validate(base);
      baseFiles=serializeWorkspace(base,base.name);
    }
    const localFiles=serializeWorkspace(body,body.name||base.name);
    const merged=mergeFiles(baseFiles,localFiles,remoteFiles);
    if(merged.conflicts.length)fail("Conflicting changes: "+merged.conflicts.slice(0,10).join(", "),409);
    const snapshot=parseWorkspace(merged.files);
    try{validate(snapshot)}catch(e){fail("Merged model is invalid: "+e.message,409)}
    // Apply only semantic changes relative to remote, preserving formatting of untouched files.
    const next=new Map(remoteRaw),changes=diffFiles(remoteFiles,merged.files);
    for(const f of changes.additions)next.set(f.path,f.contents);
    for(const f of changes.deletions)next.delete(f.path);
    const message=typeof body.message==="string"&&body.message.trim()?body.message.trim():"Update workspace ("+(changes.additions.length+changes.deletions.length)+" files)";
    const oid=await this.commit(repo,branch,dir,rev.head,remoteRaw,next,message);
    const tree=await this.locate(repo,oid,dir);
    return {...snapshot,version:oid+":"+tree,head:oid,writable:true,public:!repo.private}
  }
  async initialize(repo,branch,dir,snapshot,name,validate,initializeEmpty=false){
    if(!repo.writable)fail("Repository is read-only",403);
    validate(snapshot);workspacePath(dir);branchName(branch);
    const after=serializeWorkspace(snapshot,name),starter=new Map([["relations.json","[]\n"]]);
    const initialMessage="Initialize Astermio workspace repository";
    if(initializeEmpty){
      // Contents API can create the first commit; Git refs and createCommitOnBranch cannot.
      if(branch!==(repo.default_branch||"main"))fail("Select the repository default branch",422);
      if(!(await this.branches(repo)).length){
        await this.request("/repos/"+repo.full_name+"/contents/"+(dir+"/relations.json").split("/").map(enc).join("/"),{
          message:initialMessage,content:fileContent(starter.get("relations.json"))
        },false,"PUT");
      }
    }
    const rev=await this.revision(repo,branch,dir);let before=new Map();
    if(rev.tree){
      // Resume only our exact first commit, never overwrite an existing workspace.
      const c=await this.request("/repos/"+repo.full_name+"/git/commits/"+rev.head);
      const t=await this.tree(repo,rev.tree);
      const entries=t.tree;
      if(c.message!==initialMessage||!Array.isArray(c.parents)||c.parents.length!==0||t.truncated||
         entries.length!==1||entries[0].path!=="relations.json"||entries[0].type!=="blob"||entries[0].mode!=="100644")
        fail("Directory already exists. Open it instead or choose a new directory.",409);
      before=await this.files(repo,rev.head,dir,rev.tree);
      if(before.size!==1||before.get("relations.json")!==starter.get("relations.json"))
        fail("Directory already exists. Open it instead or choose a new directory.",409);
    }
    return this.commit(repo,branch,dir,rev.head,before,after,"Create Astermio workspace")
  }
  async deleteData(repo,branch,dir,version){
    const rev=await this.revision(repo,branch,dir);
    if(rev.version!==version||!rev.tree)fail("Workspace changed. Reload before deleting.",409);
    const before=await this.files(repo,rev.head,dir,rev.tree);
    return this.commit(repo,branch,dir,rev.head,before,new Map(),"Remove Astermio workspace")
  }
  async branches(repo){return this.pages("/repos/"+repo.full_name+"/branches",repo.anonymous)}
  async pages(path,anonymous=false,key=null){
    const out=[];for(let page=1;page<=30;page++){const r=await this.request(path+(path.includes("?")?"&":"?")+"per_page=100&page="+page,undefined,anonymous),items=key?r[key]:r;if(!Array.isArray(items))fail("Unexpected GitHub list");out.push(...items);if(items.length<100)return out}fail("Too many results; specify a repository directly",422)
  }
  async repositories(){const installations=await this.pages("/user/installations",false,"installations"),out=new Map();for(const i of installations)for(const r of await this.pages("/user/installations/"+i.id+"/repositories",false,"repositories"))out.set(r.id,r);return [...out.values()]}
  async createBranch(repo,branch,from,baseVersion=null,dir=null){
    if(!repo.writable)fail("Repository is read-only",403);
    let sha;
    if(baseVersion){
      const match=/^([a-f0-9]{40}):([a-f0-9]{40})$/.exec(baseVersion);
      if(!match||await this.locate(repo,match[1],dir)!==match[2])fail("Draft base revision unavailable",409);
      sha=match[1]
    }else sha=await this.head(repo,from);
    return this.request("/repos/"+repo.full_name+"/git/refs",{ref:"refs/heads/"+branchName(branch),sha})
  }
  async createPR(repo,head,base,title,description){if(!repo.writable)fail("Repository is read-only",403);if(head===base||!title?.trim())fail("Select different branches and enter a title",422);return this.request("/repos/"+repo.full_name+"/pulls",{head:branchName(head),base:branchName(base),title:title.slice(0,200),body:String(description||"").slice(0,20000)})}
  async pullRequests(repo,branch){return this.request("/repos/"+repo.full_name+"/pulls?state=all&per_page=20&sort=updated&direction=desc&head="+enc(repo.owner.login+":"+branchName(branch)),undefined,repo.anonymous)}
}

// SPDX-License-Identifier: AGPL-3.0-or-later
import {GitHubStorage,GitHubError,base64,unbase64} from "./github-storage.mjs";
import {workspacePath} from "./github-format.mjs";
const PREFIX="/api/experience/github/",SESSION="__Host-astermio-gh",OAUTH="__Host-astermio-gh-state";
const enc=new TextEncoder(),dec=new TextDecoder();
const random=()=>base64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store",...headers}});
const cookie=(name,value,age)=>name+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+age;
const readCookie=(req,name)=>req.headers.get("Cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1);
const enabled=env=>!!(env.GITHUB_CLIENT_ID&&env.GITHUB_CLIENT_SECRET&&env.GITHUB_SESSION_SECRET&&env.GITHUB_APP_SLUG&&env.DATA);
const key=async env=>crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",enc.encode(env.GITHUB_SESSION_SECRET)),{name:"AES-GCM"},false,["encrypt","decrypt"]);
async function seal(env,value){const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(env),enc.encode(JSON.stringify(value)));return {iv:base64(iv),cipher:base64(new Uint8Array(cipher))}}
async function unseal(env,value){try{return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unbase64(value.iv)},await key(env),unbase64(value.cipher))))}catch{return null}}
const stateKey=id=>"github-auth/state/"+id,sessionKey=id=>"github-auth/session/"+id,registryKey=id=>"github-workspaces/"+id+".json";
const idOk=id=>typeof id==="string"&&/^[\w-]{43}$/.test(id);
async function session(req,env){const id=readCookie(req,SESSION);if(!idOk(id))return null;const row=await env.DATA.get(sessionKey(id));if(!row)return null;const s=await unseal(env,await row.json());if(!s||s.expires<=Date.now())return null;return {...s,sessionId:id}}
function requireSession(s){if(!s)throw new GitHubError("Connect or reconnect GitHub",401)}
async function registry(env,s){const obj=await env.DATA.get(registryKey(s.user.id));return {links:obj?await obj.json():[],version:obj?.etag??null}}
async function changeRegistry(env,s,change){
  for(let attempt=0;attempt<4;attempt++){
    const {links,version}=await registry(env,s),next=change(links);
    const r=await env.DATA.put(registryKey(s.user.id),JSON.stringify(next),{onlyIf:version?{etagMatches:version}:{etagDoesNotMatch:"*"}});
    if(r)return next
  }throw new GitHubError("Workspace list changed; retry",409)
}
function redirect(url,cookies=[]){const headers=new Headers({"Location":url,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"});cookies.forEach(c=>headers.append("Set-Cookie",c));return new Response(null,{status:303,headers})}
const info=r=>({id:r.id,name:r.full_name,defaultBranch:r.default_branch,private:r.private,writable:!!r.writable});
const safePR=p=>({number:p.number,title:p.title,url:p.html_url,state:p.state,draft:!!p.draft,merged:!!p.merged_at,base:p.base?.ref,head:p.head?.ref});
const validName=name=>typeof name==="string"&&name.trim()&&name.length<=100;
const emptySnapshot=()=>({model:{formatVersion:3,units:[],relations:[],schemas:[],views:[{id:"all",name:"Overview",types:[],relations:[],relatedOnly:false}]},layouts:{}});
async function body(req,url){
  if(req.headers.get("Origin")!==url.origin||!req.headers.get("Content-Type")?.startsWith("application/json"))throw new GitHubError("Same-origin JSON required",403);
  const raw=await req.text();if(raw.length>16*1024*1024)throw new GitHubError("Workspace too large",413);
  try{return JSON.parse(raw)}catch{throw new GitHubError("Invalid JSON",400)}
}
const linkFor=(links,id)=>{const l=links.find(x=>x.id===id);if(!l)throw new GitHubError("Unknown GitHub workspace",404);return l};
export async function githubEndpoint(req,env,validateSnapshot,copyToCloud){
  const validate=snapshot=>{try{validateSnapshot(snapshot)}catch(e){throw new GitHubError(e.message,422)}};
  const url=new URL(req.url),action=url.pathname.slice(PREFIX.length);
  const method=req.method,fetcher=(...args)=>fetch(...args);
  let stage="";
  try{
    if(action==="status"&&method==="GET"){
      if(!enabled(env))return json({enabled:false,connected:false,links:[]});
      const s=await session(req,env);return json({enabled:true,connected:!!s,user:s?.user,links:s?(await registry(env,s)).links:[],installUrl:"https://github.com/apps/"+encodeURIComponent(env.GITHUB_APP_SLUG)+"/installations/new"})
    }
    if(!enabled(env))return json({error:"GitHub integration is not configured"},503);
    if(action==="authorize"&&method==="GET"){
      const state=random(),verifier=random(),challenge=base64(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(verifier)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
      await env.DATA.put(stateKey(state),JSON.stringify(await seal(env,{verifier,expires:Date.now()+600000})),{onlyIf:{etagDoesNotMatch:"*"}});
      const authorize=new URL("https://github.com/login/oauth/authorize");
      authorize.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:url.origin+PREFIX+"callback",state,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"}).toString();
      return redirect(authorize.href,[cookie(OAUTH,state,600)])
    }
    if(action==="callback"&&method==="GET"){
      const state=url.searchParams.get("state"),code=url.searchParams.get("code");
      if(!idOk(state)||state!==readCookie(req,OAUTH)||!code)throw new GitHubError("Invalid authorization state",400);
      stage="state lookup";
      const obj=await env.DATA.get(stateKey(state)),d=obj&&await unseal(env,await obj.json());
      if(!d||d.expires<=Date.now())throw new GitHubError("Authorization expired; reconnect",400);
      await env.DATA.delete(stateKey(state));
      stage="token exchange";
      const tokenResponse=await fetcher("https://github.com/login/oauth/access_token",{method:"POST",headers:{Accept:"application/json","User-Agent":"Astermio","Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,redirect_uri:url.origin+PREFIX+"callback",code_verifier:d.verifier}).toString(),redirect:"manual"});
      if(tokenResponse.status>=300&&tokenResponse.status<400)throw new GitHubError("GitHub token exchange returned an unexpected redirect",502);
      let t;try{t=await tokenResponse.json()}catch{throw new GitHubError("GitHub token exchange returned a non-JSON response ("+tokenResponse.status+")",502)};
      if(!tokenResponse.ok||!t.access_token){
        const known={bad_verification_code:"Authorization code is invalid or expired; reconnect",incorrect_client_credentials:"GitHub App client credentials rejected; check deployment configuration",redirect_uri_mismatch:"GitHub App callback URL mismatch",bad_code_verifier:"GitHub PKCE verification failed; reconnect"};
        throw new GitHubError(Object.hasOwn(known,t.error)?known[t.error]:"GitHub authorization failed",401);
      }
      stage="identity lookup";
      const user=await new GitHubStorage(t.access_token,fetcher).request("/user");
      if(!Number.isSafeInteger(user.id)||typeof user.login!=="string")throw new GitHubError("GitHub identity unavailable",401);
      // Never return a GitHub token to the browser. Reauthorization is required after expiry.
      stage="session storage";
      const id=random(),age=Math.min(28800,t.expires_in||28800);
      await env.DATA.put(sessionKey(id),JSON.stringify(await seal(env,{token:t.access_token,user:{id:user.id,login:user.login},expires:Date.now()+age*1000})),{onlyIf:{etagDoesNotMatch:"*"}});
      const prior=readCookie(req,SESSION);if(idOk(prior))await env.DATA.delete(sessionKey(prior));
      return redirect("/?github=connected",[cookie(SESSION,id,age),cookie(OAUTH,"",0)])
    }
    const s=await session(req,env);requireSession(s);
    const gh=new GitHubStorage(s.token,fetcher),{links}=await registry(env,s);
    if(action==="repositories"&&method==="GET")return json({repositories:(await gh.repositories()).map(r=>info({...r,writable:!!r.permissions?.push}))});
    if(action==="repository"&&method==="GET"){
      const r=await gh.repo(url.searchParams.get("repository"));
      const branches=await gh.branches(r);return json({repository:info(r),branches:branches.map(b=>({name:b.name,protected:!!b.protected}))})
    }
    if(action==="discover"&&method==="GET"){
      const r=await gh.repo(url.searchParams.get("repository")),branch=url.searchParams.get("branch");
      const head=await gh.head(r,branch),commit=await gh.request("/repos/"+r.full_name+"/git/commits/"+head,undefined,r.anonymous);
      const tree=await gh.request("/repos/"+r.full_name+"/git/trees/"+commit.tree.sha+"?recursive=1",undefined,r.anonymous);
      if(tree.truncated)return json({directories:[],truncated:true});
      // A workspace marker is identified by directory and format on actual Open.
      return json({directories:tree.tree.filter(e=>e.type==="blob"&&e.path.endsWith("/workspace.json")).map(e=>e.path.slice(0,-15)).slice(0,100)})
    }
    if(method!=="GET"&&method!=="PUT")return json({error:"Method not allowed"},405);
    const b=method==="PUT"?await body(req,url):null;
    if(action==="disconnect"&&method==="PUT"){
      await env.DATA.delete(sessionKey(s.sessionId));return json({ok:true},200,{"Set-Cookie":cookie(SESSION,"",0)})
    }
    if(action==="link"&&method==="PUT"){
      const repo=await gh.repo(b.repository),dir=workspacePath(b.directory),branch=b.branch||repo.default_branch;
      if(!validName(b.name)&&b.create)throw new GitHubError("Enter a workspace name",422);
      if(b.create){
        if(!repo.private&&b.confirmPublic!==true)throw new GitHubError("Confirm public publication explicitly",422);
        await gh.initialize(repo,branch,dir,b.snapshot||emptySnapshot(),b.name.trim(),validate,b.initializeEmpty===true)
      }
      const snapshot=await gh.load(repo,branch,dir,validate);
      const existing=links.find(l=>l.repositoryId===repo.id&&l.directory===dir);
      if(existing)return json({link:existing,branch});
      const link={id:"gh-"+crypto.randomUUID(),repositoryId:repo.id,repository:repo.full_name,directory:dir,name:snapshot.name,branch};
      const next=await changeRegistry(env,s,items=>items.some(x=>x.repositoryId===repo.id&&x.directory===dir)?items:[...items,link]);
      return json({link:next.find(l=>l.repositoryId===repo.id&&l.directory===dir),branch})
    }
    const link=linkFor(links,url.searchParams.get("workspace")||b?.workspace);
    if(action==="unlink"&&method==="PUT"){await changeRegistry(env,s,items=>items.filter(x=>x.id!==link.id));return json({ok:true})}
    const repo=await gh.repositoryId(link.repositoryId,link.repository);
    if(repo.id!==link.repositoryId)throw new GitHubError("Repository identity changed. Reopen the workspace.",409);
    const branch=url.searchParams.get("branch")||link.branch,dir=link.directory;
    if(action==="workspace-revision"&&method==="GET")return json({...await gh.revision(repo,branch,dir),writable:repo.writable,public:!repo.private});
    if(action==="workspace"&&method==="GET")return json(await gh.load(repo,branch,dir,validate));
    if(action==="workspace"&&method==="PUT")return json(await gh.save(repo,branch,dir,b,validate));
    if(action==="copy-cloud"&&method==="PUT"){
      if(!validName(b.name)||b.confirmCloud!==true)throw new GitHubError("Confirm cloud copy and enter a name",422);
      const saved=await gh.load(repo,branch,dir,validate);
      return json(await copyToCloud(env,saved,b.name.trim()))
    }
    if(action==="rename"&&method==="PUT"){
      if(!validName(b.name))throw new GitHubError("Enter a workspace name",422);
      const saved=await gh.load(repo,branch,dir,validate);
      const renamed=await gh.save(repo,branch,dir,{...saved,name:b.name.trim(),message:"Rename workspace"},validate);
      await changeRegistry(env,s,items=>items.map(x=>x.id===link.id?{...x,name:renamed.name}:x));
      return json(renamed)
    }
    if(action==="delete-data"&&method==="PUT"){
      const saved=await gh.load(repo,branch,dir,validate);
      if(b.confirm!==saved.name||b.version!==saved.version)throw new GitHubError("Workspace changed or confirmation does not match",409);
      await gh.deleteData(repo,branch,dir,saved.version);
      await changeRegistry(env,s,items=>items.filter(x=>x.id!==link.id));
      return json({ok:true})
    }
    if(action==="branches"&&method==="GET")return json({branches:(await gh.branches(repo)).map(x=>({name:x.name,protected:!!x.protected})),defaultBranch:repo.default_branch});
    if(action==="create-branch"&&method==="PUT"){await gh.createBranch(repo,b.name,branch,b.baseVersion,dir);return json({branch:b.name})}
    if(action==="remember-branch"&&method==="PUT"){await gh.head(repo,b.branch);await changeRegistry(env,s,items=>items.map(x=>x.id===link.id?{...x,branch:b.branch}:x));return json({ok:true})}
    if(action==="pull-requests"&&method==="GET")return json({pullRequests:(await gh.pullRequests(repo,branch)).map(safePR)});
    if(action==="create-pr"&&method==="PUT")return json({pullRequest:safePR(await gh.createPR(repo,branch,b.base,b.title,b.description))});
    if(action==="history"&&method==="GET"){
      const list=await gh.request("/repos/"+repo.full_name+"/commits?sha="+encodeURIComponent(branch)+"&path="+encodeURIComponent(dir)+"&per_page=30",undefined,repo.anonymous);
      return json({commits:list.map(c=>({sha:c.sha,message:c.commit.message,date:c.commit.author?.date,url:c.html_url}))})
    }
    return json({error:"Not found"},404)
  }catch(e){return json({error:e instanceof GitHubError?e.message:stage?"GitHub authorization failed during "+stage+"; reconnect":"GitHub workspace operation failed"},e instanceof GitHubError?e.status:500)}
}

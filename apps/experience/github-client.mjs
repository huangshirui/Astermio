// SPDX-License-Identifier: AGPL-3.0-or-later
// Injected into the workbench. The existing editor remains the working copy.
export function createGitHubClient(localOnly=false){
  let status={enabled:false,connected:false,links:[]},branch=new URLSearchParams(location.search).get("branch")||"",writable=false,publicRepo=false,name="",commit="",review=false;
  const tr=trText;
  const current=()=>status.links.find(l=>l.id===workspace);
  const isGitHub=()=>!!current();
  const request=async(action,params={},body)=>{
    const q=new URLSearchParams(params);const r=await fetch("/api/experience/github/"+action+"?"+q,body===undefined?{}:{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const result=await r.json();if(!r.ok){const e=Error(result.error||r.statusText);e.status=r.status;throw e}return result
  };
  const call=(action,body)=>request(action,{workspace,branch},body);
  const cacheKey=()=>"github-cache:"+workspace+":"+encodeURIComponent(branch);
  async function cache(snapshot){try{if(draftDb)await dbRequest("readwrite",store=>store.put({key:cacheKey(),cache:true,updated:Date.now(),snapshot:clone(snapshot)}))}catch{}}
  async function workspaceApi(body){
    if(body!==undefined){const saved=await call("workspace",body);await cache(saved);return saved}
    let cached;try{if(draftDb)cached=(await dbRequest("readonly",s=>s.get(cacheKey())))?.snapshot}catch{}
    if(cached){const rev=await call("workspace-revision");if(rev.tree&&cached.version?.split(":")[1]===rev.tree){
      const snapshot={...cached,version:rev.version,head:rev.head,writable:rev.writable,public:rev.public};await cache(snapshot);return snapshot
    }}
    const snapshot=await call("workspace");await cache(snapshot);return snapshot
  }
  async function init(){if(!localOnly)try{status=await request("status")}catch{}if(isGitHub())branch=branch||current().branch;else branch="";updateHeader()}
  function resume(){const url=new URL(location.href);if(!["connected","installed"].includes(url.searchParams.get("github")))return;for(const key of ["github","installation_id","setup_action","state"])url.searchParams.delete(key);history.replaceState(null,"",url.href);manageWorkspaces()}
  function list(){return status.links.map(l=>({...l,deleted:false,github:true}))}
  function updateHeader(){const b=$("githubTools");if(!b)return;b.hidden=!isGitHub();b.textContent="⑂ "+(branch||"");b.title=tr("GitHub branch and collaboration");b.setAttribute("aria-label",b.title);}
  function install(r){writable=!!r.writable;publicRepo=!!r.public;name=r.name||current()?.name||"";commit=r.head||"";if(current())current().name=name;updateHeader();workspaceOptions()}
  function nav(target,targetBranch=""){const url=new URL(location.href);url.searchParams.set("workspace",target);url.searchParams.delete("github");if(targetBranch)url.searchParams.set("branch",targetBranch);else url.searchParams.delete("branch");remember("workspace",target);location.href=url.href}
  async function preserve(){if(formDirty){await notice(tr("Invalid field"),tr("Correct invalid fields before saving"));return false}
    if(workspaceDirty()&&!await ask(tr("Unsaved changes"),tr("Keep the current draft locally and switch?"),tr("Keep draft & switch")))return false;
    if(workspaceDirty()||modelUndo.length||modelRedo.length){await persistDraft();if(!draftReady||draftFailed){await notice(tr("Workspace error"),tr("Local draft could not be saved"));return false}}
    return true
  }
  async function changeBranch(target){if(target===branch||!await preserve())return;await call("remember-branch",{branch:target});nav(workspace,target)}
  function panel(title){
    const overlay=E("div","workspaceDialog"),p=E("div");overlay.append(p);document.body.append(overlay);
    const close=()=>overlay.remove();const header=E("div","insHead");header.append(E("h2","",tr(title)),B("×",close,"plain",tr("Close")));p.append(header);return {p,close}
  }
  function button(parent,label,fn,cls=""){const b=B(tr(label),async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(e){msg(e.message,true);await notice(tr("GitHub"),e.message)}finally{b.disabled=false}},cls);parent.append(b);return b}
  async function manage(parent,close){
    const section=E("section","workspaceSection"),head=E("div","workspaceSectionHead");
    head.append(E("h3","","GitHub"));section.append(head);parent.append(section);
    if(!status.enabled){
      head.append(E("span","workspaceState",tr("Unavailable")));
      section.append(E("p","workspaceHelp",tr("GitHub integration is not configured")));return
    }
    if(!status.connected){
      head.append(E("span","workspaceState",tr("Not connected")));
      section.append(E("p","workspaceHelp",tr("Connect GitHub to open and save workspaces in public or private repositories.")));
      button(section,"Connect GitHub",async()=>{if(await preserve())location.href="/api/experience/github/authorize"},"primary wide");return
    }
    head.append(E("span","workspaceState connected",tr("Connected")));
    const account=E("p","workspaceAccount",status.user.login);section.append(account);
    const links=E("div","workspaceList");section.append(links);
    if(!list().length)links.append(E("p","workspaceHelp",tr("No linked GitHub workspaces")));
    for(const link of list()){
      const row=E("div","workspaceRow githubWorkspaceRow"),identity=E("div","workspaceIdentity"),title=E("div","workspaceTitle"),actions=E("div","workspaceActions");
      title.append(E("strong","",link.name));if(link.id===workspace)title.append(E("span","workspaceCurrent",tr("Current")));
      const meta=E("div","workspaceMeta",link.repository+" · "+link.branch);meta.title=link.repository+" · "+link.branch;
      identity.append(title,meta);row.append(identity,actions);
      if(link.id!==workspace)button(actions,"Open",async()=>{if(await preserve())nav(link.id,link.branch)},"plain");
      button(actions,"Remove",async()=>{if(link.id===workspace&&workspaceDirty())return notice(tr("Unsaved changes"),tr("Save or cancel current changes first."));if(!await ask(tr("Remove workspace"),tr("Remove this link? Repository files will not be deleted."),tr("Remove")))return;await request("unlink",{workspace:link.id},{});status.links=status.links.filter(l=>l.id!==link.id);if(workspace===link.id)nav(registry.find(w=>!w.deleted).id);else{close();workspaceOptions();manageWorkspaces()}},"danger");
      links.append(row)
    }
    const access=E("div","workspaceAccess"),accessNote=E("p","workspaceHelp",tr("Loading repositories…")),accessActions=E("div","workspaceActionGrid");
    access.append(accessNote,accessActions);section.append(access);access.hidden=true;
    let accessChecking=false;
    const checkAccess=async()=>{if(accessChecking||!section.isConnected)return;accessChecking=true;try{const r=await request("repositories");accessNote.textContent=r.repositories.length?"":tr("Authorize repositories to open or create GitHub workspaces.");access.hidden=!!r.repositories.length}catch(e){accessNote.textContent=e.message;access.hidden=false}finally{accessChecking=false}};
    button(accessActions,"Authorize repositories",()=>window.open(status.installUrl,"_blank","noopener,noreferrer"),"primary");
    button(accessActions,"Refresh repositories",checkAccess);
    const refreshAccess=()=>{if(!section.isConnected){window.removeEventListener("focus",refreshAccess);return}checkAccess()};
    window.addEventListener("focus",refreshAccess);checkAccess();
    const mainActions=E("div","workspaceActionGrid");section.append(mainActions);
    button(mainActions,"Open from GitHub",()=>{close();openDialog(false)});
    button(mainActions,"New GitHub Workspace",()=>{close();openDialog(true)},"primary");
    const copyActions=E("div","workspaceActionGrid workspaceCopyActions");
    if(m){button(copyActions,"Copy to GitHub",()=>{close();openDialog(true,true)});if(isGitHub())button(copyActions,"Copy to Astermio Cloud",()=>{close();copyCloud()});section.append(copyActions)}
    const settings=E("div","workspaceSettings");section.append(settings);
    button(settings,"Create repository on GitHub",()=>window.open("https://github.com/new","_blank","noopener,noreferrer"));
    button(settings,"Manage GitHub repository access",()=>window.open(status.installUrl,"_blank","noopener,noreferrer"));
    button(settings,"Disconnect GitHub",async()=>{if(!await ask(tr("Disconnect GitHub"),tr("Disconnect this session? GitHub repositories and workspace files will not be deleted."),tr("Disconnect GitHub"),true))return;if(!await preserve())return;const target=isGitHub()?registry.find(w=>!w.deleted).id:workspace;await request("disconnect",{},{});nav(target)},"danger");
  }
  async function openDialog(create,copy=false){
    const {p,close}=panel(copy?"Copy to GitHub":create?"New GitHub Workspace":"Open from GitHub");
    const repoInput=input(""),branchSelect=dropdown([],""),directory=input(".astermio"),workspaceName=input(copy?(name||registry.find(w=>w.id===workspace)?.name||"Workspace")+" copy":"");
    const search=input(""),repoList=E("div","githubRepoList"),repoNote=E("p","",""),pick=E("div"),manual=E("div");
    search.placeholder=tr("Search repositories");search.setAttribute("aria-label",tr("Search repositories"));
    repoList.style.cssText="max-height:190px;overflow:auto;display:flex;flex-direction:column;gap:4px";
    pick.append(field(tr("Repository"),search),repoNote,repoList);
    const access=E("div","workspaceActionGrid pickerAccess");pick.append(access);
    button(access,"Authorize repositories",()=>window.open(status.installUrl,"_blank","noopener,noreferrer"));
    button(access,"Refresh repositories",refresh);
    access.hidden=true;
    repoInput.placeholder="owner/repository";manual.append(field(tr("Public repository address"),repoInput));manual.hidden=true;
    p.append(pick,manual);
    const toggle=button(p,"Enter public repository address",()=>{manual.hidden=!manual.hidden;pick.hidden=!manual.hidden;toggle.textContent=tr(manual.hidden?"Enter public repository address":"Choose an authorized repository");resetSelection();if(!manual.hidden)repoInput.focus();else{search.focus();renderRepos()}},"plain");
    let emptyRepo=false,chosen=null,requested="",repos=[],repoSeq=0,dirSeq=0,loadingRepos=false,submit;
    const branchField=field(tr("Branch"),branchSelect),discovery=dropdown([["",tr("Select a workspace directory")]],""),visibility=E("p",""),selectionNote=E("p","");
    function updateSubmit(){if(submit)submit.disabled=!chosen||!branchSelect.value||(create&&!chosen.writable)}
    function resetSelection(){repoSeq++;dirSeq++;emptyRepo=false;chosen=null;requested="";branchSelect.replaceChildren();discovery.replaceChildren(new Option(tr("Select a workspace directory"),""));visibility.textContent="";selectionNote.textContent="";branchSelect.disabled=true;discovery.disabled=true;directory.value=".astermio";updateSubmit()}
    function renderRepos(){
      repoList.replaceChildren();const q=search.value.trim().toLowerCase(),matches=repos.filter(r=>r.name.toLowerCase().includes(q));
      if(!loadingRepos)repoNote.textContent=repos.length?matches.length?"":tr("No matching repositories"):tr("No authorized repositories. Authorize repositories on GitHub, then return here.");
      for(const repo of matches){const b=button(repoList,repo.name+" · "+tr(repo.private?"Private":"Public"),()=>lookup(repo.name), "wide");b.style.cssText="text-align:left;white-space:normal;overflow-wrap:anywhere";b.setAttribute("aria-pressed",String(requested===repo.name));}
    }
    async function refresh(){if(loadingRepos||!p.isConnected)return;loadingRepos=true;repoNote.textContent=tr("Loading repositories…");try{const r=await request("repositories");repos=r.repositories.sort((a,b)=>a.name.localeCompare(b.name));access.hidden=false;loadingRepos=false;renderRepos()}catch(e){loadingRepos=false;repoNote.textContent=e.message;access.hidden=false}}
    function onFocus(){if(!p.isConnected){window.removeEventListener("focus",onFocus);return}refresh()}
    window.addEventListener("focus",onFocus);
    search.oninput=renderRepos;
    async function lookup(repository){
      resetSelection();const seq=repoSeq;requested=repository.trim();renderRepos();selectionNote.textContent=tr("Loading repository…");
      try{
        const result=await request("repository",{repository:requested});if(seq!==repoSeq)return;
        chosen=result.repository;visibility.textContent=chosen.name+" · "+tr(chosen.private?"Private":"Public")+" · "+tr(chosen.writable?"Writable":"Read-only");
        for(const br of result.branches)branchSelect.append(new Option(br.name+(br.protected?" · "+tr("Protected"):""),br.name));
        branchSelect.value=chosen.defaultBranch;if(!branchSelect.value&&branchSelect.options.length)branchSelect.selectedIndex=0;
        emptyRepo=result.branches.length===0;
        if(emptyRepo&&create&&chosen.writable){
          const target=chosen.defaultBranch||"main";
          branchSelect.append(new Option(target+" · "+tr("New default branch"),target));branchSelect.value=target;
          selectionNote.textContent=tr("Empty repository. Creating the workspace will initialize its default branch and commit the files.");
        }else selectionNote.textContent=emptyRepo?tr("This repository is empty. Create a workspace first."): "";
        branchSelect.disabled=emptyRepo||!branchSelect.options.length;updateSubmit();
        if(!create&&!emptyRepo)await discover()
      }catch(e){if(seq===repoSeq){chosen=null;selectionNote.textContent=e.message;updateSubmit()}}
    }
    async function discover(){const seq=++dirSeq;if(!chosen||!branchSelect.value)return;discovery.disabled=true;discovery.replaceChildren(new Option(tr("Select a workspace directory"),""));directory.value=".astermio";try{const r=await request("discover",{repository:chosen.name,branch:branchSelect.value});if(seq!==dirSeq)return;for(const value of r.directories)discovery.append(new Option(value,value));if(r.directories.length===1){directory.value=r.directories[0];discovery.value=directory.value}discovery.disabled=!r.directories.length;selectionNote.textContent=r.directories.length?"":tr("No workspace directories found")}catch(e){if(seq===dirSeq)selectionNote.textContent=e.message}}
    repoInput.oninput=resetSelection;repoInput.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();lookup(repoInput.value)}};
    button(manual,"Load repository",()=>lookup(repoInput.value),"wide");
    branchSelect.onchange=()=>{updateSubmit();if(!create)discover()};discovery.onchange=()=>{if(discovery.value)directory.value=discovery.value};
    p.append(visibility,selectionNote,branchField);if(!create)p.append(discovery);p.append(field(tr("Workspace directory"),directory));if(create)p.append(field(tr("Workspace name"),workspaceName));
    submit=button(p,create?"Create Workspace":"Open Workspace",async()=>{
      if(!chosen||!branchSelect.value)throw Error(tr("Select a branch"));
      if(!await preserve())return;
      if(create&&!chosen.writable)throw Error(tr("Repository is read-only"));
      let confirmPublic=false;
      if(create&&!chosen.private){confirmPublic=!!await ask(tr("Public repository"),tr("Workspace data will be publicly visible in Git history. Continue only if it is safe to publish."),tr("Publish to public repository"),true);if(!confirmPublic)return}
      if(copy&&!await ask(tr("Copy saved workspace"),tr("Only the saved snapshot will be copied. Any unsaved draft remains in its original workspace."),tr("Copy")))return;
      const snapshot=copy?await api("workspace"):undefined;
      const result=await request("link",{}, {repository:chosen.name,branch:branchSelect.value,directory:directory.value.trim(),name:workspaceName.value.trim(),create,confirmPublic,initializeEmpty:emptyRepo&&create,snapshot:copy?{model:snapshot.model,layouts:snapshot.layouts}:undefined});
      close();nav(result.link.id,result.branch)
    },"primary wide");resetSelection();refresh()
  }
  async function copyCloud(){
    if(!isGitHub()||!m||!await preserve())return;
    const newName=await appDialog({title:tr("Copy to Astermio Cloud"),value:(name||current().name)+" copy",confirmText:tr("Copy")});
    if(!newName)return;
    if(!await ask(tr("Copy to Astermio Cloud"),tr("The saved workspace will be copied to this deployment’s cloud storage. The original repository is unchanged."),tr("Copy")))return;
    const result=await call("copy-cloud",{name:newName,confirmCloud:true});nav(result.id)
  }
  async function tools(){
    if(!isGitHub()||!guard())return;
    const {p,close}=panel("GitHub");
    p.append(E("p","",current().repository+" · "+branch+(commit?" · "+commit.slice(0,7):"")));
    p.append(E("p","",publicRepo?tr("Public repository"):tr("Private repository")));
    const r=await call("branches"),choose=dropdown(r.branches.map(b=>[b.name,b.name+(b.protected?" · "+tr("Protected"):"")]),branch);
    p.append(field(tr("Branch"),choose));
    button(p,"Switch branch",async()=>{close();await changeBranch(choose.value)},"wide");
    if(writable){
      button(p,"Rename Workspace",async()=>{close();if(workspaceDirty())return notice(tr("Unsaved changes"),tr("Save or cancel current changes first."));
        const next=await appDialog({title:tr("Rename workspace"),value:name,confirmText:tr("Commit")});if(!next||next===name)return;
        const updated=await call("rename",{name:next});installServer(updated);await getLayout();await init();workspaceOptions();render();msg(tr("Workspace committed"))
      },"wide");
      button(p,"Create branch",async()=>{close();const target=await appDialog({title:tr("Create branch"),value:"",placeholder:"feature/workspace-update",confirmText:tr("Create")});if(!target||!await preserve())return;await call("create-branch",{name:target});await call("remember-branch",{branch:target});nav(workspace,target)},"wide");
      button(p,"Review & Commit",async()=>{close();await save(true)},"wide").disabled=!workspaceDirty();
      if(conflicted&&workspaceDirty())button(p,"Commit draft to new branch",async()=>{close();if(formDirty)return notice(tr("Invalid field"),tr("Correct invalid fields before saving"));
        const target=await appDialog({title:tr("Commit draft to new branch"),message:tr("Create a branch from the draft’s original revision. Remote changes on the current branch are not overwritten."),value:"astermio/draft-"+Date.now(),confirmText:tr("Create Branch & Commit")});if(!target)return;
        const layouts={};for(const [k,st] of layoutCache){const [v,s]=JSON.parse(k);if(m.views.some(x=>x.id===v)&&(!s||unit(s)))layouts[k]=pack(st.data,m)}
        saving=true;layoutButtons();try{await call("create-branch",{name:target,baseVersion:version});const r=await request("workspace",{workspace,branch:target},{model:clone(m),layouts,version,message:"Save draft to working branch"});installServer(r);await clearDraft();try{await call("remember-branch",{branch:target})}catch{}nav(workspace,target)}finally{saving=false;layoutButtons()}
      },"wide");
      const toggle=E("label","");const cb=E("input");cb.type="checkbox";cb.checked=review||wl("githubReview",false);cb.onchange=()=>{review=cb.checked;wr("githubReview",review)};toggle.append(cb,document.createTextNode(" "+tr("Always review before commit")));p.append(toggle);
      button(p,"Create Pull Request",async()=>{close();if(workspaceDirty()){await notice(tr("Unsaved changes"),tr("Save or cancel current changes first."));return}
        const targets=r.branches.filter(b=>b.name!==branch);if(!targets.length)return notice(tr("GitHub"),tr("Create a branch first"));
        const base=await appDialog({title:tr("Create Pull Request"),value:targets.some(b=>b.name===r.defaultBranch)?r.defaultBranch:targets[0].name,choices:targets.map(b=>[b.name,b.name]),fieldLabel:tr("Target branch"),confirmText:tr("Continue")});if(!base)return;
        const title=await appDialog({title:tr("Pull request title"),value:"Update workspace",confirmText:tr("Continue")});if(!title)return;
        const description=await appDialog({title:tr("Pull request description"),value:"Update Astermio workspace.",confirmText:tr("Create"),maxLength:2000});if(description===null)return;
        const result=await call("create-pr",{base,title,description});const ready=panel("Pull Request");ready.p.append(E("p","","#"+result.pullRequest.number+" "+result.pullRequest.title));button(ready.p,"Open in GitHub",()=>window.open(result.pullRequest.url,"_blank","noopener,noreferrer"),"primary wide")
      },"wide")
    }
    try{const prs=await call("pull-requests");for(const pr of prs.pullRequests){button(p,"#"+pr.number+" "+pr.title+" · "+(pr.merged?"Merged":pr.state==="closed"?"Closed":pr.draft?"Draft":"Open"),()=>window.open(pr.url,"_blank","noopener,noreferrer"),"wide")}}catch{}
    button(p,"Commit History",async()=>{close();const history=await call("history");const dialog=panel("Commit History");for(const c of history.commits){button(dialog.p,c.sha.slice(0,7)+" · "+c.message.split("\n")[0],()=>window.open(c.url,"_blank","noopener,noreferrer"),"wide")}},"wide");
    if(writable)button(p,"Delete Workspace Data",async()=>{close();if(workspaceDirty())return notice(tr("Unsaved changes"),tr("Save or cancel current changes first."));
      const confirm=await appDialog({title:tr("Delete Workspace Data"),message:tr("This commits deletion of the workspace files on the current branch. The repository and its history remain. Type the workspace name to confirm."),value:"",placeholder:name,expected:name,confirmText:tr("Delete"),danger:true});if(confirm!==name)return;
      await call("delete-data",{confirm,version});nav(registry.find(w=>!w.deleted).id)
    },"danger wide");
    button(p,"Open in GitHub",()=>window.open("https://github.com/"+current().repository+"/tree/"+branch.split("/").map(encodeURIComponent).join("/")+"/"+current().directory.split("/").map(encodeURIComponent).join("/"),"_blank","noopener,noreferrer"),"wide")
  }
  async function protectedSave(snapshot,message){
    const target=await appDialog({title:tr("Create working branch"),message:tr("GitHub rejected a direct commit. Keep your changes and commit them on a new branch instead."),value:"astermio/workspace-"+Date.now(),confirmText:tr("Create Branch & Commit")});
    if(!target)return false;
    await call("create-branch",{name:target});
    const r=await request("workspace",{workspace,branch:target},{...snapshot,version,message});
    installServer(r);await clearDraft();
    // The commit already succeeded; failure to record a preference must not retry it.
    try{await call("remember-branch",{branch:target})}catch{}
    nav(workspace,target);return true
  }
  function summary(snapshot){
    const rows=[];
    for(const [kind,label] of [["units","Unit"],["relations","Relation"],["schemas","Type"],["views","View"]]){
      const prev=new Map(savedModel[kind].map(x=>[x.id,x])),next=new Map(snapshot.model[kind].map(x=>[x.id,x]));
      for(const id of new Set([...prev.keys(),...next.keys()])){const a=prev.get(id),b=next.get(id);if(!layoutEqual(a,b))rows.push((!a?"+ ":!b?"− ":"~ ")+label+": "+(b?.name||a?.name||id))}
    }
    for(const [k,st] of layoutCache)if(!layoutEqual(st.data,st.saved))rows.push("~ Layout: "+JSON.parse(k).join(" / "));
    return rows
  }
  async function message(snapshot,force){
    const rows=summary(snapshot),headline="Update workspace ("+rows.length+" changes)";
    if(!force&&!wl("githubReview",false))return headline;
    return appDialog({title:tr("Review & Commit"),message:tr("Commit to")+" "+branch+"\n\n"+rows.slice(0,30).join("\n")+(rows.length>30?"\n…":""),value:headline,confirmText:tr("Commit"),maxLength:200})
  }
  return {init,resume,list,current,isGitHub,request,call,workspaceApi,install,nav,preserve,manage,tools,message,protectedSave,updateHeader,get branch(){return branch},get writable(){return writable},get name(){return name},get connected(){return status.connected},get enabled(){return status.enabled}};
}

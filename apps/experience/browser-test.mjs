import worker from './worker.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createTcpServer } from 'node:net';

const executable=process.env.CHROME_BIN||['google-chrome','chromium','chromium-browser'].find(x=>spawnSync('which',[x],{stdio:'ignore'}).status===0);
if(!executable){if(process.env.CI)throw Error('Chromium required in CI');console.log('Browser check skipped: no Chromium');process.exit(0)}
const store=new Map();let counter=0,failNextPut=false,ghConnected=false,ghRepos=false,ghEnabled=false,ghEmpty=false,ghCreated=null;
const DATA={async get(k){const o=store.get(k);return o?{etag:o.etag,json:async()=>JSON.parse(o.body)}:null},async put(k,body,{onlyIf}){if(k==="workspace-v1.json"&&failNextPut){failNextPut=false;throw Error("Synthetic save failure")}const o=store.get(k);if(onlyIf.etagMatches!==undefined&&onlyIf.etagMatches!==o?.etag||onlyIf.etagDoesNotMatch==='*'&&o)return null;const next={etag:String(++counter),body};store.set(k,next);return next}};
const server=createServer(async(req,res)=>{try{
 if((ghEnabled||ghConnected)&&req.url.startsWith("/api/experience/github/")){
  const path=new URL(req.url,"http://example.test").pathname.split("/").pop();
  const repo={name:"example/project-alpha",private:true,writable:true,defaultBranch:"main",id:1},other={...repo,name:"example/project-beta",private:false,id:2};
  if(path==="link"&&req.method==="PUT"){const chunks=[];for await(const chunk of req)chunks.push(chunk);ghCreated=JSON.parse(Buffer.concat(chunks));res.writeHead(409,{"Content-Type":"application/json"});res.end(JSON.stringify({error:"Synthetic link request recorded"}));return}
  if(path==="workspace"&&req.method==="PUT")throw Error("A workspace switch must not create a Git commit");
  const snapshot=store.has("workspace-v1.json")?JSON.parse(store.get("workspace-v1.json").body):null;
  const gitVersion={version:"synthetic-head:synthetic-tree",head:"synthetic-head",tree:"synthetic-tree",writable:true,public:false,name:"Test"};
  const data=path==="workspace"?{...snapshot,...gitVersion}:path==="workspace-revision"?gitVersion:path==="status"?{enabled:true,connected:ghConnected,user:ghConnected?{id:1,login:"example-user"}:undefined,links:ghConnected?[{id:"gh-test",name:"Test",repository:"example/very-long-repository-name-for-browser-regression",branch:"main",directory:".astermio"}]:[],installUrl:"https://example.test/install"}:path==="repositories"?{repositories:ghRepos?[repo,other]:[]}:path==="repository"?{repository:ghEmpty?{...repo,defaultBranch:"trunk"}:repo,branches:ghEmpty?[]:[{name:"main"},{name:"develop"}]}:path==="discover"?{directories:["docs/workspace"]}:null;
  if(data){res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data));return}
 }
 const chunks=[];for await(const chunk of req)chunks.push(chunk);const r=await worker.fetch(new Request('http://127.0.0.1:'+server.address().port+req.url,{method:req.method,headers:req.headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})}),{DATA,WORKSPACE_ATOMIC_ONLY:"true"});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const portProbe=createTcpServer();await new Promise(r=>portProbe.listen(0,'127.0.0.1',r));const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));
const profile=await mkdtemp(join(tmpdir(),'astermio-ui-'));const chrome=spawn(executable,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--window-size=1440,900','--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});let chromeLogs='';chrome.stderr.on('data',d=>{chromeLogs=(chromeLogs+d).slice(-12000)});chrome.on('error',e=>{chromeLogs+=e.message});
let ws;const pause=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn,label){let last;for(let i=0;i<180;i++){try{if(await fn())return}catch(e){last=e}await pause(100)}throw Error('Timed out: '+label+(last?' · '+last.message:''))}
try{
 let pages;try{await until(async()=>{if(chrome.exitCode!==null)throw Error('Chrome exited '+chrome.exitCode);pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return pages.some(p=>p.type==='page')},'browser launch')}catch(e){throw Error(e.message+' · '+chromeLogs)};const page=pages.find(p=>p.type==='page');ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
 let id=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p?.reject(Error(m.error.message));else p?.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''))};
 const cmd=(method,params={})=>new Promise((resolve,reject)=>{const mid=++id;pending.set(mid,{resolve,reject});ws.send(JSON.stringify({id:mid,method,params}))});
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const wait=(expression,label)=>until(()=>ev(expression),label);
 const click=selector=>ev('document.querySelector('+JSON.stringify(selector)+').click()');
 const textClick=(selector,text)=>ev('[...document.querySelectorAll('+JSON.stringify(selector)+')].find(e=>e.textContent.trim()==='+JSON.stringify(text)+').click()');
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?workspace=example'});
 try{await wait(`!!document.querySelector('[data-frame="primary:product"]')`,'load initial canvas');}catch(e){throw Error(e.message+' · status: '+await ev('document.querySelector("#status")?.textContent')+' · JS errors: '+errors.join(' | '))}
 assert.equal(await ev('document.querySelector("#inspector").hidden'),true);
 // Optional GitHub adapter must not change the default cloud toolbar or require sign-in.
 assert.equal(await ev('document.querySelector("#githubTools").hidden'),true);
 await click('#manageWorkspaces');
 await wait('!!document.querySelector(".workspaceDialog")','workspace manager');
 assert.equal(await ev('document.querySelector(".workspaceDialog").textContent.includes("Astermio Cloud")&&document.querySelector(".workspaceDialog").textContent.includes("GitHub integration is not configured")'),true);
 await click('.workspaceDialog button[aria-label="Close workspace manager"]');
 assert.equal(await ev('!document.querySelector(".workspaceDialog")'),true);
 const missingTips='[...document.querySelectorAll(".node button")].filter(b=>!b.title.trim()||!b.getAttribute("aria-label")?.trim()).map(b=>b.textContent)';
 assert.deepEqual(await ev(missingTips),[]);
 assert.equal(await ev('document.querySelector("[data-unit=product] .drill").title'),'Drill down into Example Platform');
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),false);
 const chooseInspectorTab=label=>textClick('#inspector .insTabs button',label);
 const openGraph=async(label='Relations')=>{await chooseInspectorTab(label);await click('#inspector .graphEntry')};
 const selectFrame=id=>ev('document.querySelector("[data-frame="+JSON.stringify('+JSON.stringify(id)+')+"]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
 const modelStored=()=>JSON.parse(store.get("workspace-v1.json").body).model;
 const layoutStored=()=>JSON.parse(store.get("workspace-v1.json").body).layouts['["all",""]'];
 const center=selector=>ev('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 const drag=async(a,b,modifiers=0,button="right")=>{await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x,y:a.y,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mousePressed",x:a.x,y:a.y,button,buttons:button==="right"?2:1,clickCount:1,modifiers});for(let i=1;i<=6;i++)await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x+(b.x-a.x)*i/6,y:a.y+(b.y-a.y)*i/6,button,buttons:button==="right"?2:1,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mouseReleased",x:b.x,y:b.y,button,buttons:0,clickCount:1,modifiers})};
 const exposed=frame=>ev(`(()=>{const n=document.querySelector('[data-frame='+JSON.stringify(${JSON.stringify(frame)})+']'),r=n.getBoundingClientRect();for(let y=Math.max(r.top+6,120);y<Math.min(r.bottom-6,innerHeight-45);y+=8)for(let x=Math.max(r.left+6,5);x<Math.min(r.right-6,innerWidth-5);x+=8){const e=document.elementFromPoint(x,y);if(e?.closest('[data-frame]')===n&&!e.closest('button,.resize'))return {x,y}}return null})()`);

 assert.equal(await ev('document.querySelector("#save").disabled'),true,"initial geometry is not an edit");
 assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");
 assert.equal(await ev('document.querySelector("#mode").getAttribute("aria-pressed")'),"false");
 assert.equal(await ev('["unitList","schemas","reload","save"].every(id=>!!document.querySelector("header #"+id)&&!document.querySelector("#"+id).closest(".globalMenu"))'),true,"primary workspace tools directly accessible");
 assert.equal(await ev('document.querySelector("#importButton").disabled&&document.querySelector("#import").disabled&&!document.querySelector("#export").disabled'),true,"read-only import disabled, export available");
 assert.equal(await ev('Array.from(document.querySelectorAll(".globalMenu .menuPanel button"),b=>b.id).join(",")'),"importButton,export,settings,about");
 assert.equal(await ev('document.querySelector("#reload").disabled&&!!document.querySelector("#reload svg")&&!!document.querySelector("#save svg")'),true,"clean reload disabled and both icons present");
 assert.equal(await ev('document.documentElement.lang'),"en");
 await click('#menuIcon');await click('#settings');await wait('!!document.querySelector(".settingsPanel select")','language settings');
 await ev('document.querySelector(".settingsPanel select").value="zh-CN"');await textClick('.appDialog button','Apply');
 await wait('document.documentElement.lang==="zh-CN"&&document.querySelector("#unitList").textContent==="单元"&&document.querySelector("#mode").textContent==="数据只读"','Chinese UI');
 assert.equal(await ev('JSON.parse(localStorage.getItem("astermio.language"))'),"zh-CN");
 assert.equal(await ev('document.querySelector("[data-unit=product] .nodeName").textContent'),"Example Platform","language does not translate model data");
 await selectFrame('primary:product');assert.equal(await ev('document.querySelector("#inspector").textContent.includes("名称")&&document.querySelector("#inspector").textContent.includes("属性")'),true,"Chinese inspector");
 await openGraph('关系');await wait('!document.querySelector("#graphPanel").hidden&&document.querySelector("#graphDepth").selectedOptions[0].textContent==="2 层"','Chinese graph controls');assert.equal(await ev('document.querySelector("#graphPanel h2").textContent'),"Example Platform · 关系图谱");await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');

 await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');

 await click('#menuIcon');await click('#settings');await ev('document.querySelector(".settingsPanel select").value="en"');await textClick('.appDialog button','应用');
 await wait('document.documentElement.lang==="en"&&document.querySelector("#unitList").textContent==="Units"','back to English');
 // Unit Graph is a panel, not a fourth renderer. It sees semantic data even
 // when corresponding display frames are collapsed or outside the View.
 assert.equal(await ev('document.querySelectorAll("#renderer button").length'),3);
 await selectFrame('primary:product');assert.equal(await ev('!document.querySelector("#inspector .graphEntry")&&!document.querySelector("#inspector .drillAction")&&!!document.querySelector("#inspector .notesEntry")'),true,"Unit tab retains Notes, not Graph or drill");
 await chooseInspectorTab('Relations');assert.equal(await ev('!!document.querySelector("#inspector .graphEntry")&&!!document.querySelector("#inspector .drillAction")&&!document.querySelector("#inspector .notesEntry")'),true,"Relations tab owns graph and drill");await click('#inspector .graphEntry');await wait('!document.querySelector("#graphPanel").hidden&&!!document.querySelector("[data-graph-unit=product]")','Graph opens at selected Unit');
 assert.equal(await ev('document.querySelector("#graphDepth").value'),"2");assert.equal(await ev('Array.from(document.querySelector("#graphDepth").options,x=>x.value).join(",")'),"2,3,4,5");
 assert.equal(await ev('document.querySelector("#graphHierarchy").checked'),false);
 assert.equal(await ev('document.querySelectorAll("[data-graph-unit]").length'),1,"parent links excluded by default");
 await click('#graphHierarchy');await wait('!!document.querySelector("[data-graph-unit=activity]")','parent hierarchy optional');
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),false,"graph can see collapsed descendants without expanding canvas");
 await ev('document.querySelector("#graphDepth").value="5";document.querySelector("#graphDepth").dispatchEvent(new Event("change",{bubbles:true}))');
 await ev('document.querySelector("[data-graph-unit=activity]").dispatchEvent(new MouseEvent("click",{bubbles:true}))');
 await wait('document.querySelector("#graphPanel").dataset.center==="activity"&&document.querySelector(".unitGraphCenter").dataset.graphUnit==="activity"','recenter on another Unit');
 assert.equal(await ev('document.querySelector("#graphDepth").value'),"5","recenter preserves exploration depth");
 assert.equal(await ev('document.querySelector("#inspector h2").textContent'),"Activity");assert.equal(await ev('document.querySelector("#inspector .insTabs [aria-selected=true]").textContent'),"Relations","recentering retains Relations tab");
 await click('#graphHierarchy');await wait('!!document.querySelector("[data-graph-unit=goal]")&&!document.querySelector("[data-graph-hierarchy]")','ordinary relation graph without hierarchy');
 assert.equal(await ev('document.querySelectorAll("[data-graph-unit=goal]").length'),1);
 assert.equal(await ev('document.querySelector("#graphPanel [data-relation=r8]")!==null'),true,"actual directed relation identified");
 assert.equal(await ev('getComputedStyle(document.querySelector(".unitGraphStage")).backgroundImage'),"none","Graph does not share Canvas dot pattern");
 assert.equal(await ev('getComputedStyle(document.querySelector(".unitGraphStage")).backgroundColor'),"rgb(255, 255, 255)","Graph white background");
 await wait('document.querySelector(".unitGraphRoot").dataset.motion==="settling"','graph settling after hierarchy change');
 await wait('document.querySelector(".unitGraphRoot").dataset.motion==="idle"','graph animation finishes');
 // Inspect actual rendered text boxes, not merely the simulated node centers.
 const graphOverlap=await ev(`(()=>{const root=document.querySelector(".unitGraphRoot");const boxes=[...root.querySelectorAll(".unitGraphNodeCircle,.unitGraphNodeLabel,.unitGraphEdgeLabel:not([hidden])")].map(el=>({kind:el.classList.contains("unitGraphEdgeLabel")?"edge":el.classList.contains("unitGraphNodeLabel")?"name":"node",label:el.textContent,owner:el.closest(".unitGraphNode")?.dataset.graphUnit,r:el.getBoundingClientRect()}));const overlaps=[];for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(a.owner&&a.owner===b.owner)continue;if(a.r.left<b.r.right&&a.r.right>b.r.left&&a.r.top<b.r.bottom&&a.r.bottom>b.r.top)overlaps.push([a.kind,a.label,b.kind,b.label])}return overlaps})()`);
 assert.deepEqual(graphOverlap,[],"visible node and relation text boxes do not overlap in example graph");

 // Hovering a leaf highlights its neighbors and dims unrelated graph objects.
 await ev('document.querySelector("[data-graph-unit=title]").dispatchEvent(new PointerEvent("pointerover",{bubbles:true,pointerType:"mouse"}))');
 assert.equal(await ev('document.querySelector(".unitGraphRoot").classList.contains("unitGraphHasFocus")&&document.querySelector("[data-graph-unit=goal]").classList.contains("unitGraphDim")'),true,"neighbor focus");
 await ev('document.querySelector("[data-graph-unit=title]").dispatchEvent(new PointerEvent("pointerout",{bubbles:true,pointerType:"mouse"}))');
 const graphGoalBefore=await ev('document.querySelector("[data-graph-unit=goal]").getAttribute("transform")'),graphGoalPoint=await center("[data-graph-unit=goal] .unitGraphNodeCircle");
 await drag(graphGoalPoint,{x:graphGoalPoint.x+55,y:graphGoalPoint.y+20},0,"left");
 assert.equal(await ev('document.querySelector("#graphPanel").dataset.center'),"activity","node drag does not recenter");
 assert.notEqual(await ev('document.querySelector("[data-graph-unit=goal]").getAttribute("transform")'),graphGoalBefore,"node temporarily deflects");
 await wait('document.querySelector(".unitGraphRoot").dataset.motion==="idle"','drag animation settles');
 assert.equal(await ev('document.querySelector("[data-graph-unit=goal]").getAttribute("transform")'),graphGoalBefore,"drag returns to automatic geometry");

 assert.equal(await ev('document.querySelector("#save").disabled&&document.querySelector("#reload").disabled&&document.querySelector("#undoModel").disabled&&document.querySelector("#redoModel").disabled'),true,"graph exploration never creates a workspace edit");
 await click('#graphZoomIn');const graphTransform=await ev('document.querySelector(".unitGraphWorld").getAttribute("transform")');assert.ok(graphTransform.includes("scale("));
 await chooseInspectorTab('Unit');await click('#inspector .notesEntry');await wait('document.querySelector("#graphPanel").hidden&&!document.querySelector("#notesPanel").hidden','Notes and Graph are mutually exclusive');
 await openGraph();await wait('!document.querySelector("#graphPanel").hidden&&document.querySelector("#notesPanel").hidden','Graph replaces Notes');assert.equal(await ev('document.querySelector("#graphDepth").value'),"2","new Graph starts at two hops");
 await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');assert.equal(await ev('document.querySelector("#graphPanel").hidden'),true);
 // Accessibility: the OS reduced-motion setting skips all settling tweens.
 await cmd('Emulation.setEmulatedMedia',{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
 await openGraph();await wait('!document.querySelector("#graphPanel").hidden','open reduced-motion graph');
 assert.equal(await ev('document.querySelector(".unitGraphRoot").dataset.motion'),"idle");
 await ev('document.querySelector("#graphDepth").value="3";document.querySelector("#graphDepth").dispatchEvent(new Event("change",{bubbles:true}))');
 assert.equal(await ev('document.querySelector(".unitGraphRoot").dataset.motion'),"idle");
 await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 await cmd('Emulation.setEmulatedMedia',{features:[]});
 // The large-neighborhood guard reports complete counts, then displays all
 // nodes upon explicit confirmation rather than silently omitting any.
 assert.deepEqual(await ev(`(()=>{const host=document.createElement("div");host.style.cssText="position:absolute;left:-10000px;width:800px;height:500px";document.body.append(host);const model={units:Array.from({length:352},(_,i)=>({id:String(i),name:"Example "+i,type:"Example"})),relations:Array.from({length:351},(_,i)=>({id:String(i),from:"0",to:String(i+1),type:"links"}))};const mounted=mountUnitGraph(graphRuntime,{host,model,state:{centerId:"0",depth:2,hierarchy:false,relationType:""},t:(key,params={})=>key.replace(/\\{(\\w+)\\}/g,(_,name)=>params[name]??name),onCenter(){},guard:()=>true});try{const before=[!host.querySelector(".unitGraphWarning").hidden,host.querySelectorAll("[data-graph-unit]").length,host.querySelector(".unitGraphWarning p").textContent.includes("352")];host.querySelector("#graphRenderAnyway").click();return [...before,host.querySelector(".unitGraphWarning").hidden,host.querySelectorAll("[data-graph-unit]").length]}finally{mounted.dispose();host.remove()}})()`),[true,0,true,true,352]);

 await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');


 assert.equal(await ev('document.querySelector("#autoLayout svg").innerHTML!==document.querySelector("#newRelation svg").innerHTML&&document.querySelectorAll("#autoLayout svg rect").length===4'),true,"distinct arrangement icon");
 assert.equal(await ev('document.querySelector("#renderer svg").innerHTML!==document.querySelector("#newRelation svg").innerHTML'),true,"distinct canvas renderer icon");
 const blank=await ev('(()=>{const r=document.querySelector(".canvas").getBoundingClientRect();for(let y=r.top+85;y<r.bottom-95;y+=12)for(let x=r.left+40;x<r.right-80;x+=12){const e=document.elementFromPoint(x,y);if(e?.closest(".canvas")&&!e.closest(".node,.edgehit,.edgeLabel,.edgeControl"))return {x,y}}return null})()');assert.ok(blank);
 const cameraBefore=await ev('document.querySelector(".plane").style.transform');await drag(blank,{x:blank.x+35,y:blank.y+25},0,"left");assert.equal(await ev('document.querySelector(".plane").style.transform'),cameraBefore,"left blank drag selects instead of panning");
 await drag(blank,{x:blank.x+35,y:blank.y+25});assert.notEqual(await ev('document.querySelector(".plane").style.transform'),cameraBefore,"right blank drag pans canvas");assert.equal(await ev('!!document.querySelector(".canvasMenu")'),false);await click('#fit');

 await click('#unitList');await wait('document.querySelector("#inspector").textContent.includes("Workspace units")','direct Units');await click('#schemas');await wait('document.querySelector("#inspector").textContent.includes("Types")','direct Types');await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 const pos=id=>ev('(()=>{const n=document.querySelector("[data-frame="+JSON.stringify('+JSON.stringify(id)+')+"]");return [n.style.left,n.style.top]})()');
 // Detail density changes visible content, not stored or rendered geometry.
 const densityGeometry=()=>ev('Object.fromEntries([...document.querySelectorAll(".node[data-frame]")].map(n=>[n.dataset.frame,[n.style.left,n.style.top,n.style.width,n.style.height]]))');
 const switchDensity=mode=>ev('(()=>{const e=document.querySelector("#density");e.value='+JSON.stringify(mode)+';e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 async function checkDensityGeometry(label){
  await switchDensity("standard");const original=await densityGeometry(),saveDisabled=await ev('document.querySelector("#save").disabled'),undoDisabled=await ev('document.querySelector("#undoModel").disabled');assert.ok(Object.keys(original).length>0);
  for(const mode of ["compact","detail","standard"]){
   await switchDensity(mode);assert.deepEqual(await densityGeometry(),original,label+" "+mode+" geometry");assert.equal(await ev('document.querySelector("#save").disabled'),saveDisabled,label+" save state");assert.equal(await ev('document.querySelector("#undoModel").disabled'),undoDisabled,label+" undo state");
   assert.equal(await ev('!!document.querySelector(".nodeprops")'),mode!=="compact",label+" visible property content");
  }
 }
 await checkDensityGeometry("collapsed locked");
 const p0=await pos('primary:product');await drag(await center('[data-unit=product] .nodeName'),{x:(await center('[data-unit=product] .nodeName')).x+45,y:(await center('[data-unit=product] .nodeName')).y+35});assert.deepEqual(await pos('primary:product'),p0);
 await click('[data-unit=product] .expander');await wait('!!document.querySelector("[data-unit=activity]")','locked expand');assert.equal(await ev('document.querySelector("#save").disabled'),true);
 await checkDensityGeometry("expanded locked");
 await click('#schemas');await textClick('#inspector button','Model');assert.equal(await ev('document.querySelector("#inspector").textContent.includes("Field definitions")&&document.querySelectorAll("#inspector .propRead").length>0&&!document.querySelector("#inspector").textContent.includes(String.fromCharCode(123))'),true,"structured read-only type");
 await click('#mode');await click('#schemas');await textClick('#inspector button','Model');assert.equal(await ev('!document.querySelector("#inspector input").disabled&&!Array.from(document.querySelectorAll("#inspector button")).some(b=>b.textContent==="Rename Type")'),true,"inline type name edit");
 const editType=name=>ev('(()=>{const e=document.querySelector("#inspector input");e.value='+JSON.stringify(name)+';e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await editType("Field");await wait('document.querySelector("#status").textContent==="Type already exists"','duplicate type rejected');
 await editType("Renamed Model");await wait('document.querySelector("#inspector h2").textContent==="Renamed Model"','Type renamed');
 await click('#undoModel');await wait('document.querySelector("#status").textContent==="Workspace undone"','undo type rename');await click('#schemas');await textClick('#inspector button','Model');
 await click('#redoModel');await wait('document.querySelector("#status").textContent==="Workspace redone"','redo type rename');await click('#schemas');await textClick('#inspector button','Renamed Model');
 await click('#undoModel');await wait('document.querySelector("#status").textContent==="Workspace undone"','restore original type');await click('#schemas');await textClick('#inspector button','Model');
 await selectFrame('primary:activity');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Activity revised";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await wait('document.querySelector("[data-unit=activity] .nodeName").textContent==="Activity revised"','semantic edit with layout locked');assert.equal(await ev('!document.querySelector("#inspector .graphEntry")&&!document.querySelector("#inspector .drillAction")'),true,"editing Unit tab excludes Graph and drill");await openGraph();await wait('document.querySelector("#graphPanel h2").textContent==="Activity revised · Graph"','graph uses unsaved semantic changes in editing mode');await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");
 await click('#mode');await click('#layoutLock');await selectFrame('primary:activity');
 await ev('document.querySelector("[data-unit=goal]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",shiftKey:true,bubbles:true}))');await wait('document.querySelectorAll(".node.selected").length===2&&document.querySelector("#inspector").hidden','multi select still hides inspector');
 const leftPoint=await exposed('primary:activity'),beforeLeft=await pos('primary:activity');await drag(leftPoint,{x:leftPoint.x+30,y:leftPoint.y+20},0,"left");assert.deepEqual(await pos('primary:activity'),beforeLeft,"left drag selects without moving node");await selectFrame('primary:activity');await ev('document.querySelector("[data-unit=goal]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",shiftKey:true,bubbles:true}))');
 const multiBefore=[await pos('primary:activity'),await pos('primary:goal')],multiPoint=await exposed('primary:activity');assert.ok(multiPoint);await drag(multiPoint,{x:multiPoint.x+32,y:multiPoint.y+28});assert.notDeepEqual(await pos('primary:activity'),multiBefore[0]);assert.notDeepEqual(await pos('primary:goal'),multiBefore[1]);await click('#undoModel');await wait('document.querySelector("#status").textContent==="Workspace undone"','undo multi drag');assert.deepEqual(await pos('primary:activity'),multiBefore[0]);assert.deepEqual(await pos('primary:goal'),multiBefore[1]);
 await selectFrame('primary:activity');await textClick('#inspector button','Layout');await textClick('#inspector button','Duplicate in View');await wait('document.querySelectorAll("[data-unit=activity]").length===2','layout editing with semantic locked');
 const ref=await ev('document.querySelector("[data-unit=activity][data-frame^=ref]").dataset.frame');
 await wait('document.querySelectorAll(".edgeLine[data-relation=r8]").length===2','duplicate relation projections');
 await selectFrame(ref);await textClick('#inspector button','Layout');await textClick('#inspector button','Remove from View');await wait('!!document.querySelector(".appDialog")','remove display confirmation');await textClick('.appDialog button','Remove');await wait('document.querySelectorAll("[data-unit=activity]").length===1','remove reference only');await click('#undoModel');await wait('document.querySelectorAll("[data-unit=activity]").length===2','undo display removal');

 await selectFrame(ref);await textClick('#inspector button','Layout');await ev('(()=>{const e=document.querySelector("#inspector input[type=color]");e.value="#059669";e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await click('#newFrame');await wait('!!document.querySelector(".appDialog")','create Group');await textClick('.appDialog button','Create');await wait('!!document.querySelector(".auxFrame")','group created');
 const group=await ev('document.querySelector(".auxFrame").dataset.frame');await selectFrame(group);assert.equal(await ev('document.querySelector("#inspector input[type=text]").readOnly'),false);await ev('(()=>{const e=document.querySelector("#inspector input[type=text]");e.value="Example group";e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await wait('document.querySelector(".auxFrame .nodeName").textContent==="Example group"','group rename while semantic locked');
 await click('#fit');const groupTarget=await exposed(group),refSource=await exposed(ref);assert.ok(groupTarget&&refSource);await drag(refSource,groupTarget,2);await wait('document.querySelector("[data-frame="+JSON.stringify('+JSON.stringify(ref)+')+"]").dataset.parentFrame==='+JSON.stringify(group),'Ctrl group membership without semantic edit');

 await checkDensityGeometry("unlocked with reference and group");

 // View management independent of either lock.
 await click('#layoutLock');const firstTab=await ev('document.querySelector("#viewTabs [aria-selected=true]").textContent');await ev('document.querySelector("#viewTabs button").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,clientX:150,clientY:90}))');await textClick('.viewMenu button','Rename');await wait('!!document.querySelector(".appDialog")','view rename prompt');await ev('document.querySelector(".appDialog input").value="Renamed Overview"');await textClick('.appDialog button','Rename');await wait('document.querySelector("#viewTabs button").textContent==="Renamed Overview"','independent view rename');
 await ev('document.querySelector("#viewTabs button").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,clientX:150,clientY:90}))');await textClick('.viewMenu button','Settings');assert.equal(await ev('!!document.querySelector("#inspector input")&&!document.querySelector("#inspector input").readOnly'),true);
 // Navigate and then undo: restore the view context, even when both modes locked.
 await ev('document.querySelectorAll("#viewTabs button")[1].click()');await wait('document.querySelectorAll("#viewTabs button")[1].getAttribute("aria-selected")==="true"','other view');await click('#undoModel');await wait('document.querySelector("#viewTabs button").textContent==='+JSON.stringify(firstTab),'undo across views');assert.equal(await ev('document.querySelector("#viewTabs button").getAttribute("aria-selected")'),"true");
 await click('#redoModel');await wait('document.querySelector("#viewTabs button").textContent==="Renamed Overview"','redo view rename');
 // Auto layout is one reversible change and does not alter semantic state.
 await click('#layoutLock');await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await click('#autoLayout');await wait('document.querySelector("#status").textContent==="Auto layout applied"','auto layout');await click('#undoModel');await wait('document.querySelector("#status").textContent==="Workspace undone"','undo auto layout');await click('#redoModel');await wait('document.querySelector("#status").textContent==="Workspace redone"','redo auto layout');
 await click('#layoutLock');await click('#mode');await selectFrame('primary:activity');await textClick('#inspector button','Unit');
 await click('#inspector .notesEntry');await wait('!document.querySelector("#notesPanel").hidden','desktop Notes panel');assert.equal(await ev('!!document.querySelector(".notesHead .notesModes")'),true);assert.equal(await ev('!!document.querySelector("#inspector > .insSticky .insTabs")'),true);
 // Multiple independent diagrams mixed with ordinary Markdown; one invalid diagram
 // must not break later diagrams or change persisted source.
 const mixedNotes="# Mixed notes\nBefore diagrams with **bold** text.\n\n- First item\n- Second item\n\n```mermaid\nflowchart TD\n  A[Start] --> B[Finish]\n```\n\nBetween diagrams.\n\n| Name | Value |\n| --- | --- |\n| Example | 1 |\n\n```js\nconst example = \"mermaid\";\n```\n\n```mermaid\nnot a supported diagram\n```\n\n```mermaid\nsequenceDiagram\n  participant A as Example\n  participant B as Service\n  A->>B: Request\n```\n\nAfter diagrams.\n";
 const editNotes=text=>ev('(()=>{const e=document.querySelector(".notesEditor");e.value='+JSON.stringify(text)+';e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await editNotes(mixedNotes);
 assert.equal(await ev('!!window.mermaid'),false,"editor-only mode does not load Mermaid");
 await textClick('#notesPanel button','Split');await wait('document.querySelector("#notesPanel .notesWorkspace").classList.contains("split")','split Notes editor');
 await wait('document.querySelectorAll(".notesDiagram[data-diagram-state=rendered] > svg").length===2&&document.querySelectorAll(".notesDiagram[data-diagram-state=error]").length===1','two Mermaid SVGs plus independent syntax fallback');
 assert.equal(await ev('document.querySelector(".notesPreview h1").textContent'),"Mixed notes");
 assert.equal(await ev('document.querySelector(".notesPreview strong").textContent'),"bold");
 assert.equal(await ev('document.querySelectorAll(".notesPreview li").length'),2);
 assert.equal(await ev('document.querySelector(".notesPreview table").rows.length'),2);
 assert.match(await ev('document.querySelector(".notesPreview > pre").textContent'),/const example/);
 assert.equal(await ev('document.querySelector(".notesDiagramError + pre").textContent'),"not a supported diagram");
 assert.equal(await ev('[...document.querySelectorAll(".notesPreview p")].at(-1).textContent'),"After diagrams.");
 assert.equal(await ev('new Set([...document.querySelectorAll(".notesDiagram > svg")].map(s=>s.id)).size'),2);
 assert.equal(await ev('performance.getEntriesByType("resource").filter(e=>e.name.endsWith("/assets/mermaid.min.js")).length'),1,"load the local bundle once");
 // Exercise an unfinished fence, then restore the original mixed Markdown.
 await editNotes(mixedNotes+"\n```mermaid\nflowchart TD\n");
 await wait('!![...document.querySelectorAll(".notesDiagramError")].find(e=>e.textContent.includes("incomplete code fence"))','unfinished Mermaid fence fallback');
 await editNotes(mixedNotes);
 await wait('document.querySelectorAll(".notesDiagram[data-diagram-state=rendered] > svg").length===2','rerender mixed notes after editing');
 await click('#notesPanel .notesHead button[aria-label="Close Notes"]');await click('#save');await until(()=>store.has('workspace-v1.json'),'single workspace save');
 assert.equal(modelStored().units.find(u=>u.id==='activity').name,'Activity revised');assert.equal(modelStored().units.find(u=>u.id==='activity').notes,mixedNotes);
 assert.equal(layoutStored().frames[ref]?.color,"#059669");assert.equal(layoutStored().frames[group]?.title,"Example group");
 await wait('document.querySelector("#save").disabled','saved clean');assert.equal(await ev('document.querySelector("#undoModel").disabled&&document.querySelector("#redoModel").disabled&&document.querySelector("#reload").disabled'),true,"successful save clears both histories and disables Reload");
 // Import only replaces the local working model. It is one undoable operation.
 const beforeImport=store.get('workspace-v1.json').etag, imported=structuredClone(modelStored());imported.units.find(u=>u.id==='activity').name='Imported activity';
 const sendImport=raw=>ev('(()=>{const dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(JSON.stringify(raw))+'],"model.json",{type:"application/json"}));const input=document.querySelector("#import");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await click('#mode');assert.equal(await ev('document.querySelector("#importButton").disabled'),true,"semantic lock disables import");await sendImport(imported);await pause(100);assert.equal(await ev('!!document.querySelector(".appDialog")'),false,"read-only file change rejected");
 await click('#mode');assert.equal(await ev('document.querySelector("#importButton").disabled'),false);await sendImport(imported);await wait('!!document.querySelector(".appDialog")','import confirmation');await textClick('.appDialog button','Cancel');assert.equal(store.get('workspace-v1.json').etag,beforeImport);
 await sendImport(imported);await wait('!!document.querySelector(".appDialog")','import confirmation');await textClick('.appDialog button','Import');await wait('document.querySelector("#status").textContent.includes("Imported locally")','import local only');assert.equal(store.get('workspace-v1.json').etag,beforeImport);assert.equal(modelStored().units.find(u=>u.id==='activity').name,'Activity revised');assert.equal(await ev('document.querySelector("#save").disabled'),false);
 const second=structuredClone(imported);second.units.find(u=>u.id==='activity').name='Temporary second import';await sendImport(second);await wait('!!document.querySelector(".appDialog")','second import confirmation');await textClick('.appDialog button','Import');await wait('document.querySelector("#status").textContent.includes("Imported locally")','second import local');await click('#undoModel');await wait('document.querySelector("#status").textContent==="Workspace undone"','undo replaces import snapshot');assert.equal(await ev('!document.querySelector("#undoModel").disabled&&!document.querySelector("#redoModel").disabled'),true,"both histories pending");
 failNextPut=true;await click('#save');await wait('!document.querySelector("#save").disabled&&document.querySelector("#status").textContent.includes("Synthetic save failure")','failed save');assert.equal(await ev('!document.querySelector("#undoModel").disabled&&!document.querySelector("#redoModel").disabled'),true,"failed save preserves history");assert.equal(store.get('workspace-v1.json').etag,beforeImport);
 await click('#save');await until(()=>modelStored().units.find(u=>u.id==='activity').name==='Imported activity','explicit Save submits import');await wait('document.querySelector("#save").disabled&&document.querySelector("#undoModel").disabled&&document.querySelector("#redoModel").disabled','successful import save clears both histories');assert.equal(layoutStored().frames[ref]?.color,"#059669","compatible layout retained by model-only import");

 // Restore local draft and history across a refresh; locks are reset.
 await selectFrame('primary:activity');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Local draft activity";e.dispatchEvent(new Event("input",{bubbles:true}))})()');await wait('document.querySelector("[data-unit=activity] .nodeName").textContent==="Local draft activity"','draft edit');await click('#inspector .notesEntry');await editNotes('## Uncommitted notes\nDraft **Markdown**');await pause(400);const oldOrigin=await ev('performance.timeOrigin');await cmd('Page.reload');await wait('performance.timeOrigin!=='+oldOrigin+'&&document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Local draft activity"','local draft restored');assert.equal(await ev('document.querySelector("#mode").getAttribute("aria-pressed")'),"false");assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");await wait('!document.querySelector("#notesPanel").hidden&&document.querySelector(".notesEditor").value.includes("Uncommitted notes")','Notes draft and panel restored');assert.equal(modelStored().units.find(u=>u.id==='activity').notes,mixedNotes,"Notes draft must not write remotely");await click('#notesPanel .notesHead button[aria-label="Close Notes"]');
 // Another client wins a whole-workspace save. Focus check exposes persistent conflict.
 const savedObj=store.get('workspace-v1.json'),remote=JSON.parse(savedObj.body);remote.model.units.find(u=>u.id==='activity').name='Remote activity';store.set('workspace-v1.json',{etag:String(++counter),body:JSON.stringify(remote)});await ev('window.dispatchEvent(new Event("focus"))');await wait('!document.querySelector("#conflictReload").hidden','remote updated warning');assert.equal(await ev('document.querySelector("#save").disabled'),true);
 await click('#conflictReload');await textClick('.appDialog button','Reload');await wait('document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Remote activity"','reload latest online version');assert.equal(await ev('document.querySelector("#undoModel").disabled'),true);
 await selectFrame('primary:product');await chooseInspectorTab('Relations');await click('#inspector .drillAction');await wait('document.querySelector("#crumbs").textContent.includes("Example Platform")','semantic drill');assert.equal(await ev('!!document.querySelector("[data-unit=title]")'),false);
 await textClick('#renderer button','Table');await wait('!!document.querySelector("#work table")','table renderer');await textClick('#renderer button','Tree');await wait('!!document.querySelector("#work details")','tree renderer');await textClick('#renderer button','Canvas');await wait('!!document.querySelector("#work .canvas")','canvas renderer');
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await wait('innerWidth<=760','narrow viewport');await selectFrame('primary:activity');await wait('!document.querySelector("#inspector").hidden','mobile inspector');await openGraph();await wait('!document.querySelector("#graphPanel").hidden&&!!document.querySelector("[data-graph-unit=title]")','graph spans Workspace beyond active drill-down');assert.equal(await ev('Math.round(document.querySelector("#graphPanel").getBoundingClientRect().width)===innerWidth&&getComputedStyle(document.querySelector("#graphPanel")).position==="fixed"'),true,"mobile Graph fullscreen");await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await cmd('Emulation.clearDeviceMetricsOverride');
 await click('#mode');await selectFrame('primary:activity');await chooseInspectorTab('Unit');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Keep this";e.dispatchEvent(new Event("input",{bubbles:true}))})()');await click('#inspector .notesEntry');await editNotes('## Notes kept across Cloud switch');await ev('document.querySelector("#workspace").value="verinasci";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');await wait('!!document.querySelector(".appDialog")','dirty switch confirmation');await textClick('.appDialog button','Cancel');assert.equal(await ev('document.querySelector("#workspace").value'),"example");await ev('document.querySelector("#workspace").value="verinasci";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');await textClick('.appDialog button','Keep draft & switch');await wait('location.search.includes("verinasci") && document.querySelector("#count").textContent.startsWith("0 Units")','isolated workspace switch');
 await ev('document.querySelector("#workspace").value="example";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');await wait('location.search.includes("example")&&document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Keep this"','Cloud draft restored on return');await wait('!document.querySelector("#notesPanel").hidden&&document.querySelector(".notesEditor").value==="## Notes kept across Cloud switch"','Cloud Notes draft restored on return');assert.equal(await ev('!document.querySelector("#undoModel").disabled&&!document.querySelector("#save").disabled'),true,"Cloud history kept");assert.equal(modelStored().units.find(u=>u.id==='activity').name,"Remote activity");await click('#reload');await textClick('.appDialog button','Reload');await wait('document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Remote activity"','discard synthetic draft after test');
 // Real browser: first OAuth return resumes the manager, empty permissions are
 // explained; after installation a focus refresh loads the searchable repo list.
 ghEnabled=true;const disconnectedOrigin=await ev("performance.timeOrigin");await cmd("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/?workspace=example"});
 await wait('performance.timeOrigin!=='+disconnectedOrigin+'&&document.querySelector("#workspace")?.value==="example"&&document.querySelector("#status")?.textContent.includes("Workspace loaded")',"load disconnected workspace");
 await click("#manageWorkspaces");await wait('document.querySelector(".workspaceManager").textContent.includes("Not connected")',"disconnected GitHub manager");
 assert.equal(await ev('Array.from(document.querySelectorAll(".workspaceManager button")).some(b=>b.textContent==="Connect GitHub")&&!Array.from(document.querySelectorAll(".workspaceManager button")).some(b=>b.textContent==="Disconnect GitHub")'),true);
 ghConnected=true;await cmd("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/?workspace=example&github=connected"});
 await wait('!!document.querySelector(".workspaceDialog")&&document.querySelector(".workspaceDialog").textContent.includes("Authorize repositories to open")',"OAuth resume and authorization guidance");
 await wait('!!document.querySelector(".githubWorkspaceRow")',"linked GitHub workspace");
 assert.equal(await ev('(()=>{const r=document.querySelector(".githubWorkspaceRow"),n=r.querySelector(".workspaceTitle strong"),meta=r.querySelector(".workspaceMeta");return n.textContent==="Test"&&n.getBoundingClientRect().height<30&&meta.getBoundingClientRect().top>=n.getBoundingClientRect().bottom})()'),true);
 assert.equal(await ev('Array.from(document.querySelectorAll(".workspaceSettings button")).map(b=>b.textContent).join("|")==="Create repository on GitHub|Manage GitHub repository access|Disconnect GitHub"'),true);
 await cmd("Emulation.setDeviceMetricsOverride",{width:360,height:740,deviceScaleFactor:1,mobile:true});await wait('innerWidth<=480',"narrow workspace manager");
 assert.equal(await ev('(()=>{const p=document.querySelector(".workspaceManager"),n=p.querySelector(".githubWorkspaceRow .workspaceTitle strong");return p.scrollWidth<=p.clientWidth+1&&n.getBoundingClientRect().height<30})()'),true);
 await cmd("Emulation.clearDeviceMetricsOverride");
 // Cross-backend switching retains independent local drafts without a Git commit.
 await click('.workspaceDialog button[aria-label="Close workspace manager"]');
 await click('#newView');await wait('!!document.querySelector(".appDialog input")','new Cloud view');await ev('document.querySelector(".appDialog input").value="Cloud unsaved View"');await textClick('.appDialog button','Create');
 await wait('[...document.querySelectorAll("#viewTabs button")].some(b=>b.textContent==="Cloud unsaved View")','new view in local Cloud draft');
 const chooseWorkspace=id=>ev('(()=>{const e=document.querySelector("#workspace");e.value='+JSON.stringify(id)+';e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await chooseWorkspace("gh-test");await textClick('.appDialog button','Keep draft & switch');await wait('document.querySelector("#workspace")?.value==="gh-test"&&document.querySelector("#status")?.textContent==="Workspace loaded"','Cloud to GitHub switch');
 await click('#mode');await click('#newUnit');await wait('!!document.querySelector("#inspector input")','GitHub local new Unit');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Unsaved GitHub Unit";e.dispatchEvent(new Event("input",{bubbles:true}))})()');await click('#inspector .notesEntry');await editNotes("GitHub draft Markdown");
 await chooseWorkspace("example");await textClick('.appDialog button','Keep draft & switch');await wait('document.querySelector("#workspace")?.value==="example"&&[...document.querySelectorAll("#viewTabs button")].some(b=>b.textContent==="Cloud unsaved View")','Cloud View draft restored');
 await chooseWorkspace("gh-test");await textClick('.appDialog button','Keep draft & switch');await wait('document.querySelector("#workspace")?.value==="gh-test"&&document.querySelector(".notesEditor")?.value==="GitHub draft Markdown"','GitHub Notes draft restored');assert.equal(await ev('document.querySelector("#inspector h2").textContent==="Unsaved GitHub Unit"&&!document.querySelector("#save").disabled'),true,"GitHub model draft restored");
 await click('#reload');await textClick('.appDialog button','Reload');await wait('document.querySelector("#status").textContent==="Workspace loaded"&&document.querySelector("#save").disabled','clear GitHub synthetic draft');await chooseWorkspace("example");await wait('document.querySelector("#workspace")?.value==="example"&&document.querySelector("#status")?.textContent==="Local draft restored"','return to Cloud draft');await click('#reload');await textClick('.appDialog button','Reload');await wait('document.querySelector("#status").textContent==="Workspace loaded"&&document.querySelector("#save").disabled','clear Cloud synthetic draft');
 await click('#manageWorkspaces');await wait('!!document.querySelector(".githubWorkspaceRow")','reopen workspace manager');
 await textClick('.workspaceDialog button','Disconnect GitHub');await wait('!!document.querySelector(".appDialog")',"disconnect confirmation");await textClick('.appDialog button','Cancel');
 await textClick('.workspaceDialog button','Open from GitHub');
 await wait('document.querySelector(".workspaceDialog").textContent.includes("No authorized repositories")',"empty repo list");
 assert.equal(await ev('Array.from(document.querySelectorAll(".workspaceDialog input")).find(x=>x.placeholder==="owner/repository").getClientRects().length===0'),true);
 ghRepos=true;await ev('window.dispatchEvent(new Event("focus"))');await wait('document.querySelectorAll(".githubRepoList button").length===2',"refresh installed repositories");
 await ev('(()=>{const x=Array.from(document.querySelectorAll(".workspaceDialog input")).find(x=>x.getAttribute("aria-label")==="Search repositories");x.value="alpha";x.dispatchEvent(new Event("input"))})()');
 assert.equal(await ev('document.querySelectorAll(".githubRepoList button").length'),1);
 await click('.githubRepoList button');await wait('Array.from(document.querySelectorAll(".workspaceDialog input")).some(e=>e.value==="docs/workspace")',"automatic repository, branch and directory loading");
 assert.equal(await ev('Array.from(document.querySelectorAll(".workspaceDialog select")).some(x=>x.value==="main")'),true);
 await textClick('.workspaceDialog button','Enter public repository address');assert.equal(await ev('Array.from(document.querySelectorAll(".workspaceDialog input")).find(x=>x.placeholder==="owner/repository").getClientRects().length>0'),true);
 // Empty repositories cannot be opened, but creation selects their actual default branch.
 await click('.workspaceDialog button[aria-label="Close"]');ghEmpty=true;await click('#manageWorkspaces');await textClick('.workspaceDialog button','Open from GitHub');
 await wait('document.querySelectorAll(".githubRepoList button").length===2',"empty repository lookup");
 await click('.githubRepoList button');await wait('document.querySelector(".workspaceDialog").textContent.includes("This repository is empty")',"empty repo cannot open");
 assert.equal(await ev('[...document.querySelectorAll(".workspaceDialog button")].find(b=>b.textContent==="Open Workspace").disabled'),true);
 await click('.workspaceDialog button[aria-label="Close"]');await click('#manageWorkspaces');await textClick('.workspaceDialog button','New GitHub Workspace');
 await wait('document.querySelectorAll(".githubRepoList button").length===2',"create in empty repository");
 await click('.githubRepoList button');await wait('document.querySelector(".workspaceDialog").textContent.includes("New default branch")',"initialize default branch");
 assert.equal(await ev('document.querySelector(".workspaceDialog select").value==="trunk"&&document.querySelector(".workspaceDialog select").disabled'),true);
 assert.equal(await ev('[...document.querySelectorAll(".workspaceDialog button")].find(b=>b.textContent==="Create Workspace").disabled'),false);
 await ev('Array.from(document.querySelectorAll(".workspaceDialog input")).at(-1).value="Synthetic workspace"');
 await textClick('.workspaceDialog button','Create Workspace');
 await until(()=>ghCreated,"empty repository create request");
 assert.equal(ghCreated.initializeEmpty,true);assert.equal(ghCreated.branch,"trunk");assert.equal(ghCreated.create,true);
 await wait('!!document.querySelector(".appDialog")',"synthetic link result");
 assert.deepEqual(errors,[]);console.log('Chromium workspace checks passed: localization, menu order, Reload state, mouse selection/panning, locks, group/reference, view tabs, cross-view history, auto layout, Notes, Unit Graph, draft, import, save boundary, conflict, drill, renderers and responsive inspector.');
}finally{ws?.close();chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),pause(3000)]);server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}



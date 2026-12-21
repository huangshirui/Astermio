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
const store=new Map();let counter=0;
const DATA={async get(k){const o=store.get(k);return o?{etag:o.etag,json:async()=>JSON.parse(o.body)}:null},async put(k,body,{onlyIf}){const o=store.get(k);if(onlyIf.etagMatches!==undefined&&onlyIf.etagMatches!==o?.etag||onlyIf.etagDoesNotMatch==='*'&&o)return null;const next={etag:String(++counter),body};store.set(k,next);return next}};
const server=createServer(async(req,res)=>{try{const chunks=[];for await(const chunk of req)chunks.push(chunk);const r=await worker.fetch(new Request('http://127.0.0.1:'+server.address().port+req.url,{method:req.method,headers:req.headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})}),{DATA});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){res.writeHead(500);res.end(String(e))}});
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
 await wait(`!!document.querySelector('[data-frame="primary:product"]')`,'load initial canvas');
 assert.equal(await ev('document.querySelector("#inspector").hidden'),true);
 const missingTips='[...document.querySelectorAll(".node button")].filter(b=>!b.title.trim()||!b.getAttribute("aria-label")?.trim()).map(b=>b.textContent)';
 assert.deepEqual(await ev(missingTips),[]);
 assert.equal(await ev('document.querySelector("[data-unit=product] .drill").title'),'Drill down into Example Platform');
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),false);
 const selectFrame=id=>ev('document.querySelector("[data-frame="+JSON.stringify('+JSON.stringify(id)+')+"]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
 const modelStored=()=>JSON.parse(store.get("workspace-v1.json").body).model;
 const layoutStored=()=>JSON.parse(store.get("workspace-v1.json").body).layouts['["all",""]'];
 const center=selector=>ev('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 const drag=async(a,b,modifiers=0)=>{await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x,y:a.y,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mousePressed",x:a.x,y:a.y,button:"left",buttons:1,clickCount:1,modifiers});for(let i=1;i<=6;i++)await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x+(b.x-a.x)*i/6,y:a.y+(b.y-a.y)*i/6,button:"left",buttons:1,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mouseReleased",x:b.x,y:b.y,button:"left",buttons:0,clickCount:1,modifiers})};
 const exposed=frame=>ev(`(()=>{const n=document.querySelector('[data-frame='+JSON.stringify(${JSON.stringify(frame)})+']'),r=n.getBoundingClientRect();for(let y=Math.max(r.top+6,120);y<Math.min(r.bottom-6,innerHeight-45);y+=8)for(let x=Math.max(r.left+6,5);x<Math.min(r.right-6,innerWidth-5);x+=8){const e=document.elementFromPoint(x,y);if(e?.closest('[data-frame]')===n&&!e.closest('button,.resize'))return {x,y}}return null})()`);

 assert.equal(await ev('document.querySelector("#save").disabled'),true,"initial geometry is not an edit");
 assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");
 assert.equal(await ev('document.querySelector("#mode").getAttribute("aria-pressed")'),"false");
 const pos=id=>ev('(()=>{const n=document.querySelector("[data-frame="+JSON.stringify('+JSON.stringify(id)+')+"]");return [n.style.left,n.style.top]})()');
 const p0=await pos('primary:product');await drag(await center('[data-unit=product] .nodeName'),{x:(await center('[data-unit=product] .nodeName')).x+45,y:(await center('[data-unit=product] .nodeName')).y+35});assert.deepEqual(await pos('primary:product'),p0);
 await click('[data-unit=product] .expander');await wait('!!document.querySelector("[data-unit=activity]")','locked expand');assert.equal(await ev('document.querySelector("#save").disabled'),true);
 await click('#mode');await selectFrame('primary:activity');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Activity revised";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await wait('document.querySelector("[data-unit=activity] .nodeName").textContent==="Activity revised"','semantic edit with layout locked');assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");
 await click('#mode');await click('#layoutLock');await selectFrame('primary:activity');
 await ev('document.querySelector("[data-unit=goal]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",shiftKey:true,bubbles:true}))');await wait('document.querySelectorAll(".node.selected").length===2&&document.querySelector("#inspector").hidden','multi select still hides inspector');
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
 await wait('document.querySelector("#save").disabled','saved clean');assert.equal(await ev('document.querySelector("#undoModel").disabled'),false,"save keeps history");
 // Restore local draft and history across a refresh; locks are reset.
 await selectFrame('primary:activity');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Local draft activity";e.dispatchEvent(new Event("input",{bubbles:true}))})()');await wait('document.querySelector("[data-unit=activity] .nodeName").textContent==="Local draft activity"','draft edit');await pause(400);const oldOrigin=await ev('performance.timeOrigin');await cmd('Page.reload');await wait('performance.timeOrigin!=='+oldOrigin+'&&document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Local draft activity"','local draft restored');assert.equal(await ev('document.querySelector("#mode").getAttribute("aria-pressed")'),"false");assert.equal(await ev('document.querySelector("#layoutLock").getAttribute("aria-pressed")'),"true");
 // Another client wins a whole-workspace save. Focus check exposes persistent conflict.
 const savedObj=store.get('workspace-v1.json'),remote=JSON.parse(savedObj.body);remote.model.units.find(u=>u.id==='activity').name='Remote activity';store.set('workspace-v1.json',{etag:String(++counter),body:JSON.stringify(remote)});await ev('window.dispatchEvent(new Event("focus"))');await wait('!document.querySelector("#conflictReload").hidden','remote updated warning');assert.equal(await ev('document.querySelector("#save").disabled'),true);
 await click('#conflictReload');await textClick('.appDialog button','Reload');await wait('document.querySelector("[data-unit=activity] .nodeName")?.textContent==="Remote activity"','reload latest online version');assert.equal(await ev('document.querySelector("#undoModel").disabled'),true);
 await click('[data-unit=product] .drill');await wait('document.querySelector("#crumbs").textContent.includes("Example Platform")','semantic drill');assert.equal(await ev('!!document.querySelector("[data-unit=title]")'),false);
 await textClick('#renderer button','Table');await wait('!!document.querySelector("#work table")','table renderer');await textClick('#renderer button','Tree');await wait('!!document.querySelector("#work details")','tree renderer');await textClick('#renderer button','Canvas');await wait('!!document.querySelector("#work .canvas")','canvas renderer');
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await wait('innerWidth<=760','narrow viewport');await selectFrame('primary:activity');await wait('!document.querySelector("#inspector").hidden','mobile inspector');await cmd('Emulation.clearDeviceMetricsOverride');
 await click('#mode');await selectFrame('primary:activity');await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Discard this";e.dispatchEvent(new Event("input",{bubbles:true}))})()');await ev('document.querySelector("#workspace").value="verinasci";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');await wait('!!document.querySelector(".appDialog")','dirty switch confirmation');await textClick('.appDialog button','Cancel');assert.equal(await ev('document.querySelector("#workspace").value'),"example");await ev('document.querySelector("#workspace").value="verinasci";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');await textClick('.appDialog button','Discard & Switch');await wait('location.search.includes("verinasci") && document.querySelector("#count").textContent.startsWith("0 Units")','isolated workspace switch');
 assert.deepEqual(errors,[]);console.log('Chromium workspace checks passed: locks, group/reference, view tabs, cross-view history, auto layout, Notes, draft, conflict, drill, renderers and responsive inspector.');
}finally{ws?.close();chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),pause(3000)]);server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}



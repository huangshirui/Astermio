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
 const modelStored=()=>JSON.parse(store.get("model.json").body);
 const layoutStored=()=>JSON.parse(store.get("layouts/all.json").body);
 await click('[data-unit=product] .nodeAction');
 await wait('!!document.querySelector("[data-unit=activity]")','expand product in viewing mode');
 assert.equal(store.has('layouts/all.json'),false);
 await click('#saveLayout');await until(()=>store.has('layouts/all.json'),'explicit layout save');
 assert.equal(layoutStored().frames['primary:product'].collapsed,false);
 assert.equal(store.has('model.json'),false);
 await selectFrame('primary:activity');
 await wait('!document.querySelector("#inspector").hidden','open inspector');
 await textClick('#inspector button','Create reference');
 await wait('document.querySelectorAll("[data-unit=activity]").length===2','create reference in viewing mode');
 const ref=await ev('([...document.querySelectorAll("[data-unit=activity]")].find(n=>n.dataset.frame.startsWith("ref:"))).dataset.frame');
 assert.equal(await ev('document.querySelector(".copyFrame").classList.contains("selected")'),true);
 await ev('(()=>{const e=document.querySelector("#nodeColor");e.value="#059669";e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await click('#saveLayout');await until(()=>layoutStored().frames[ref]?.color==="#059669",'reference layout saved');
 assert.equal(layoutStored().frames['primary:activity']?.color,undefined);
 assert.equal(store.has("model.json"),false);
 await click('#mode');
 await selectFrame(ref);
 await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Activity revised";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await wait('[...document.querySelectorAll("[data-unit=activity] .nodeName")].every(n=>n.textContent==="Activity revised")','live Unit rename shared by both frames');
 assert.equal(store.has('model.json'),false);
 await click('#save');await until(()=>store.has('model.json'),'save semantic edit');
 assert.equal(modelStored().units.find(u=>u.id==='activity').name,'Activity revised');
 const modelVersion=store.get('model.json').etag;
 await selectFrame(ref);await ev('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Delete",bubbles:true}))');
 await wait('document.querySelectorAll("[data-unit=activity]").length===1','remove reference without Unit delete');
 await click('#undoLayout');await wait('document.querySelectorAll("[data-unit=activity]").length===2','undo reference removal');
 await selectFrame('primary:activity');await textClick('#inspector button','Hide primary');
 await wait(`!document.querySelector('[data-frame="primary:activity"]')`,'hide primary');
 await click('#unitList');
 await ev('[...document.querySelectorAll("#inspector .relrow")].find(r=>r.textContent.includes("Activity revised")).querySelectorAll("button")[1].click()');
 await wait(`!!document.querySelector('[data-frame="primary:activity"]')`,'restore primary');
 await click('#newFrame');await wait('!!document.querySelector(".appDialog")','visual frame dialog');
 await textClick('.appDialog button','Create');
 await wait('!!document.querySelector(".auxFrame")','visual frame created');
 const group=await ev('document.querySelector(".auxFrame").dataset.frame');
 await selectFrame(ref);
 await ev('(()=>{const e=[...document.querySelectorAll("#inspector label")].find(l=>l.textContent.startsWith("View parent")).querySelector("select");e.value='+JSON.stringify(group)+';e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await click('#saveLayout');await until(()=>layoutStored().frames[ref]?.parentFrameId===group,'reference independently grouped');
 assert.equal(store.get('model.json').etag,modelVersion,'all frame edits are Layout-only');

 // Route a relation endpoint to the reference without changing its underlying Unit.
 await ev('document.querySelector(".edgeLine[data-relation=r8]").nextSibling.dispatchEvent(new MouseEvent("click",{bubbles:true}))');
 await wait('document.querySelectorAll("circle.edgeControl").length===2','relation endpoint controls');
 const center=selector=>ev('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 const drag=async(a,b,modifiers=0)=>{await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x,y:a.y,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mousePressed",x:a.x,y:a.y,button:"left",buttons:1,clickCount:1,modifiers});for(let i=1;i<=6;i++)await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:a.x+(b.x-a.x)*i/6,y:a.y+(b.y-a.y)*i/6,button:"left",buttons:1,modifiers});await cmd("Input.dispatchMouseEvent",{type:"mouseReleased",x:b.x,y:b.y,button:"left",buttons:0,clickCount:1,modifiers})};
 await drag(await center("circle.edgeControl"),await center('[data-frame="'+ref+'"] .nodeName'));
 await click("#saveLayout");await until(()=>layoutStored().edges.r8?.fromFrameId===ref,'endpoint rebound to reference');
 assert.equal(store.get('model.json').etag,modelVersion,'rebind same Unit is Layout-only');
 // Ctrl dragging a primary to another Unit edits the semantic parent; undo restores composition.
 await click("#mode");
 await drag(await center('[data-frame="primary:activity"] .nodeName'),await center('[data-frame="primary:goal"] .nodeName'),2);
 await wait('document.querySelector("#modelState").textContent.includes("Unsaved")','Ctrl drag structural change');
 await selectFrame('primary:activity');
 assert.match(await ev('document.querySelector("#inspector").textContent'),/Unit parent/);
 assert.equal(await ev('[...document.querySelectorAll("#inspector label")].find(l=>l.textContent.startsWith("Unit parent")).querySelector("select").value'),"goal");
 await click("#undoModel");await wait('document.querySelector("#modelState").textContent==="Editing"','undo semantic parent');
 await click("#cancelEdit");
 await click('[data-unit=product] .drill');
 await wait('document.querySelector("#crumbs").textContent.includes("Example Platform")','semantic drill');
 assert.equal(await ev('!!document.querySelector("[data-unit=title]")'),false);
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),true);
 await textClick('#renderer button','Table');await wait('!!document.querySelector("#work table")','table renderer');
 await textClick('#renderer button','Tree');await wait('!!document.querySelector("#work details")','tree renderer');
 await textClick('#renderer button','Canvas');await wait('!!document.querySelector("#work .canvas")','canvas renderer');
 await click('#mode');await click('#newUnit');await wait('!document.querySelector("#inspector").hidden','new unit in scope');
 await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Example module";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await click('#save');await until(()=>modelStored().units.some(u=>u.name==='Example module'),'save created unit');
 assert.equal(modelStored().units.find(u=>u.name==="Example module").parentId,"product");
 // Save layout separately before changing workspace.
 await click('#saveLayout');await wait('document.querySelector("#saveLayout").disabled','scope layout saved');
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth<=760','narrow viewport');
 await selectFrame('primary:activity');await wait('!document.querySelector("#inspector").hidden','mobile inspector');
 await cmd('Emulation.clearDeviceMetricsOverride');
 await ev('document.querySelector("#workspace").value="verinasci";document.querySelector("#workspace").dispatchEvent(new Event("change",{bubbles:true}))');
 await wait('location.search.includes("verinasci") && document.querySelector("#count").textContent.startsWith("0 Units")','isolated workspace');
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),false);
 assert.deepEqual(errors,[]);console.log('Chromium experience checks passed: frame identity, layout isolation, edit, hide/restore, undo, scope, renderers and mobile.');

}finally{ws?.close();chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),pause(3000)]);server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}


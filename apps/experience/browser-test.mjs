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
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
 await wait('!!document.querySelector("[data-unit=product]")','load initial canvas');
 assert.equal(await ev('document.querySelector("#inspector").hidden'),true);
 assert.equal(await ev('!!document.querySelector("[data-unit=activity]")'),false);
 await click('[data-unit=product] .nodeAction');
 await wait('!!document.querySelector("[data-unit=activity]")','expand product');
 await until(()=>store.has('layouts/all.json'),'layout persisted');
 assert.equal(store.has('model.json'),false,'layout never writes semantic model');
 const before=JSON.parse(store.get('layouts/all.json').body).product;assert.equal(before.collapsed,false);
 const pt=await ev('(()=>{const r=document.querySelector("[data-unit=activity] .nodeName").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:pt.x,y:pt.y,button:'left',buttons:1,clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x+24,y:pt.y+14,button:'left',buttons:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:pt.x+24,y:pt.y+14,button:'left',buttons:0,clickCount:1});
 await until(()=>!!JSON.parse(store.get('layouts/all.json').body).activity,'drag persists node position');assert.equal(store.has('model.json'),false);
 await ev('document.querySelector("[data-unit=activity]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
 await wait('!document.querySelector("#inspector").hidden','open inspector');
 assert.equal(await ev('document.querySelector("#inspector input").value'),'Activity');
 await ev('(()=>{const e=document.querySelector("#inspector input");e.value="Activity revised";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await textClick('#inspector button','应用修改');
 await click('#save');await until(()=>store.has('model.json'),'save semantic edit');
 assert.equal(JSON.parse(store.get('model.json').body).units.find(u=>u.id==='activity').name,'Activity revised');
 const modelVersion=store.get('model.json').etag;
 await click('[data-unit=activity] .drill');
 await wait('document.querySelector("#crumbs").textContent.includes("Activity revised")','drill down');
 await ev('(()=>{const e=document.querySelector("#viewSelect");e.value="fields";e.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await wait('!!document.querySelector("[data-unit=title]") && !document.querySelector("[data-unit=note]")','switch scoped view');
 await textClick('#renderer button','表格');await wait('!!document.querySelector("#work table")','table renderer');
 await textClick('#renderer button','树形');await wait('!!document.querySelector("#work details")','tree renderer');
 await textClick('#renderer button','画布');await wait('!!document.querySelector("#work .canvas")','canvas renderer');
 assert.equal(store.get('model.json').etag,modelVersion,'view changes never write model');
 await click('#newRelation');await wait('!document.querySelector("#inspector").hidden','relation form');
 assert.equal(await ev('document.querySelector("#inspector select").options.length'),10);
 assert.equal(await ev('document.querySelector("#inspector textarea")!==null'),true);
 assert.deepEqual(errors,[]);console.log('V0.2 Chromium browser checks passed: expand, drag, edit, save, scope, view, renderers and relation form.');
}finally{ws?.close();chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),pause(3000)]);server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}

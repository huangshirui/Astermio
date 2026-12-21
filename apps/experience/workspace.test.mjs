import worker from './worker.mjs';
import assert from 'node:assert/strict';
import {emptyLayout,primaryId} from './frame-domain.mjs';
let seq=0;const store=new Map(), DATA={async get(k){const x=store.get(k);return x?{etag:x.etag,json:async()=>JSON.parse(x.body)}:null},async put(k,body,{onlyIf}){const prev=store.get(k);if(onlyIf.etagMatches!==undefined&&prev?.etag!==onlyIf.etagMatches||onlyIf.etagDoesNotMatch==='*'&&prev)return null;const x={body,etag:String(++seq)};store.set(k,x);return x}};
const url='https://example.com/api/experience/';
async function call(path,body,origin='https://example.com'){const r=await worker.fetch(new Request(url+path,body===undefined?{}:{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{DATA});return {status:r.status,...await r.json()}}
const a=await call('workspace?workspace=example'),b=await call('workspace?workspace=example');assert.equal(a.version,null);assert.deepEqual(a,b);assert.equal(store.size,0);
const layout=emptyLayout();layout.frames[primaryId('product')]={kind:'primary',unitId:'product',x:45,y:60};
a.model.units[0].name='Example revised';a.layouts['["all",""]']=layout;
const [ra,rb]=await Promise.all([call('workspace?workspace=example',a),call('workspace?workspace=example',b)]);assert.equal(ra.status,200);assert.equal(rb.status,409);assert.equal(store.size,1);
const fresh=await call('workspace?workspace=example');assert.equal(fresh.model.units[0].name,'Example revised');assert.deepEqual(fresh.layouts['["all",""]'],layout);assert.equal(fresh.version,ra.version);
assert.equal((await call('workspace-revision?workspace=example')).version,ra.version);
assert.equal((await call('workspace?workspace=verinasci')).version,null);
assert.equal((await call('workspace?workspace=example',fresh,'https://other.example')).status,403);
const broken=structuredClone(fresh);broken.layouts['["invalid",""]']=layout;assert.equal((await call('workspace?workspace=example',broken)).status,422);
assert.equal((await call('model?workspace=example',{model:b.model,version:ra.version})).status,409);
assert.equal((await call('model?workspace=example')).model.units[0].name,'Example revised');
console.log('Workspace atomic model+layout, revision conflict, isolation and legacy read tests passed');

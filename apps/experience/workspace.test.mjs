import worker from './worker.mjs';
import assert from 'node:assert/strict';
import {emptyLayout,primaryId} from './frame-domain.mjs';
let seq=0;const store=new Map(), DATA={async get(k){const x=store.get(k);return x?{etag:x.etag,json:async()=>JSON.parse(x.body)}:null},async put(k,body,{onlyIf}){const prev=store.get(k);if(onlyIf.etagMatches!==undefined&&prev?.etag!==onlyIf.etagMatches||onlyIf.etagDoesNotMatch==='*'&&prev)return null;const x={body,etag:String(++seq)};store.set(k,x);return x}};
DATA.list=async({prefix})=>({objects:[...store.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})),truncated:false});
const url='https://example.com/api/experience/';
async function call(path,body,origin='https://example.com',atomicOnly=false){const r=await worker.fetch(new Request(url+path,body===undefined?{}:{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{DATA,WORKSPACE_ATOMIC_ONLY:atomicOnly?"true":undefined});return {status:r.status,...await r.json()}}
const a=await call('workspace?workspace=example'),b=await call('workspace?workspace=example');assert.equal(a.version,null);assert.deepEqual(a,b);assert.equal(store.size,0);
const layout=emptyLayout();layout.frames[primaryId('product')]={kind:'primary',unitId:'product',x:45,y:60};
a.model.units[0].name='Example revised';a.layouts['["all",""]']=layout;
const [ra,rb]=await Promise.all([call('workspace?workspace=example',a),call('workspace?workspace=example',b)]);assert.equal(ra.status,200);assert.equal(rb.status,409);assert.equal(store.size,1);
const fresh=await call('workspace?workspace=example');assert.equal(fresh.model.units[0].name,'Example revised');assert.deepEqual(fresh.layouts['["all",""]'],layout);assert.equal(fresh.version,ra.version);
assert.equal((await call('workspace-revision?workspace=example')).version,ra.version);
assert.equal((await call('workspace?workspace=verinasci')).version,null);
const registry=await call('workspaces');assert.equal(registry.workspaces.find(w=>w.id==='verinasci').name,'Workspace');
assert.equal((await call('workspace?workspace=example',fresh,'https://other.example')).status,403);
const broken=structuredClone(fresh);broken.layouts['["invalid",""]']=layout;assert.equal((await call('workspace?workspace=example',broken)).status,422);
assert.equal((await call('model?workspace=example',{model:b.model,version:ra.version})).status,409);
assert.equal((await call('model?workspace=example')).model.units[0].name,'Example revised');
// Release bootstrap: split production objects remain intact, including
// historical orphan layouts. New browser tabs cannot be overwritten by
// old split-storage tabs while no atomic envelope exists yet.
store.clear();
const legacyModel=structuredClone(b.model),legacyLayout=structuredClone(layout);
const original=new Map([
 ["model.json",{etag:"legacy-model",body:JSON.stringify(legacyModel)}],
 ["layouts/all.json",{etag:"legacy-layout",body:JSON.stringify(legacyLayout)}],
 ["layouts/all/scopes/product.json",{etag:"legacy-scope",body:JSON.stringify(legacyLayout)}],
 ["layouts/deleted-view.json",{etag:"orphan",body:JSON.stringify(emptyLayout())}],
]);
for(const [key,value] of original)store.set(key,value);
const release=await call("workspace?workspace=example",undefined,undefined,true);
assert.equal(release.status,200);assert.equal(release.version,null);assert.deepEqual(release.model,legacyModel);
assert.deepEqual(release.layouts,{'["all",""]':legacyLayout,'["all","product"]':legacyLayout});
assert.equal((await call("model?workspace=example",{model:legacyModel,version:"legacy-model"},undefined,true)).status,409);
assert.equal((await call("layout?workspace=example&view=all",{layout:legacyLayout,version:"legacy-layout"},undefined,true)).status,409);
assert.equal((await call("model?workspace=example",undefined,undefined,true)).status,200);
assert.equal(store.size,original.size,"release reads and rejected legacy clients do not write");
const firstSave=await call("workspace?workspace=example",release,undefined,true);assert.equal(firstSave.status,200);
for(const [key,value] of original)assert.deepEqual(store.get(key),value,"legacy objects survive first atomic save");
assert.deepEqual((await call("workspace?workspace=example",undefined,undefined,true)).layouts,release.layouts);
assert.equal((await call("workspace?workspace=example",release,undefined,true)).status,409);
// A restore of backed up originals alone reconstructs the previous snapshot
// without writing or relying on the new envelope.
store.clear();for(const [key,value] of original)store.set(key,structuredClone(value));
const restored=await call("workspace?workspace=example",undefined,undefined,true);
assert.deepEqual(restored,release);assert.equal(store.size,original.size);
console.log('Workspace atomic model+layout, revision conflict, isolation, legacy read and release rollback tests passed');

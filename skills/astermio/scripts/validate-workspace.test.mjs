// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,writeFile,readFile,rm,symlink,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validateDirectory,readWorkspaceDirectory} from './validate-workspace.mjs';
import {parseWorkspace,serializeWorkspace,diffFiles} from '../../../apps/experience/github-format.mjs';
import {validateWorkspaceSnapshot} from '../../../apps/experience/workspace-validation.mjs';
const example=fileURLToPath(new URL('../../../examples/learning-roadmap/.astermio',import.meta.url));
const cli=fileURLToPath(new URL('./validate-workspace.mjs',import.meta.url));
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'astermio-skill-'));t.after(()=>rm(dir,{recursive:true,force:true}));await cp(example,dir,{recursive:true});return dir}
test('synthetic workspace and CLI use the current storage format',async()=>{
  const result=await validateDirectory(example);assert.equal(result.units,4);assert.equal(result.views,2);
  const call=spawnSync(process.execPath,[cli,example],{encoding:'utf8'});assert.equal(call.status,0);assert.equal(JSON.parse(call.stdout).valid,true);
  const files=await readWorkspaceDirectory(example);const snapshot=parseWorkspace(files);
  assert.deepEqual(serializeWorkspace(snapshot,snapshot.name),files);
});
test('new empty workspace, multiple roots, and incremental update preserve notes, layout and unrelated files',async t=>{
  const dir=await fixture(t);await writeFile(join(dir,'README.md'),'Unmanaged\n');
  const before=await readWorkspaceDirectory(dir);const original=parseWorkspace(before);
  const changed=structuredClone(original);changed.model.units.push({id:'reflection',name:'Review results',type:'Activity',parentId:null,properties:{status:'Planned'},notes:'Review and record what worked.\n'});
  changed.model.relations.push({id:'reflection-goal',from:'reflection',to:'goal',type:'supports',properties:{}});
  validateWorkspaceSnapshot(changed);
  const after=serializeWorkspace(changed,changed.name),diff=diffFiles(before,after);
  assert.deepEqual(diff.deletions,[]);assert.deepEqual(diff.additions.map(x=>x.path).sort(),['notes/reflection.md','relations.json','units/reflection.json']);
  for(const x of diff.additions)await writeFile(join(dir,x.path),x.contents);
  assert.equal((await validateDirectory(dir)).units,5);
  assert.equal(await readFile(join(dir,'README.md'),'utf8'),'Unmanaged\n');
  assert.equal(after.get('notes/goal.md'),before.get('notes/goal.md'));
  assert.equal(after.get('layouts/all/default.json'),before.get('layouts/all/default.json'));
  const empty={model:{formatVersion:3,units:[],relations:[],schemas:[],views:[{id:'all',name:'Overview',types:[],relations:[],relatedOnly:false}]},layouts:{}};
  validateWorkspaceSnapshot(empty);
  const emptyDir=join(dir,'empty');await mkdir(join(emptyDir,'views'),{recursive:true});
  for(const [path,value] of serializeWorkspace(empty,'Empty'))await writeFile(join(emptyDir,path),value);
  assert.equal((await validateDirectory(emptyDir)).units,0);
});
test('reject dangling endpoints, parent cycle, orphan notes, file mismatch, bad scope, invalid layout and symlink',async t=>{
  const dir=await fixture(t);
  const before=await readWorkspaceDirectory(dir);const snapshot=parseWorkspace(before);
  const cases=[
    ['relations.json',r=>{r[0].to='unknown'},/Invalid Relation/],
    ['units/goal.json',u=>{u.parentId='observations'},/cycle/],
    ['units/goal.json',u=>{u.id='wrong'},/File ID mismatch/],
    ['layouts/all/default.json',l=>{l.frames['primary:goal'].unitId='unknown'},/Invalid Unit Frame/],
    ['views/all.json',v=>{v.id='unsafe/view'},/File ID mismatch/],
  ];
  for(const [path,change,error] of cases){const value=JSON.parse(before.get(path));change(value);await writeFile(join(dir,path),JSON.stringify(value));await assert.rejects(validateDirectory(dir),error);await writeFile(join(dir,path),before.get(path))}
  await writeFile(join(dir,'notes/orphan.md'),'Orphan');await assert.rejects(validateDirectory(dir),/Orphan notes/);await rm(join(dir,'notes/orphan.md'));
  await mkdir(join(dir,'layouts/all/scopes'));await writeFile(join(dir,'layouts/all/scopes/unknown.json'),JSON.stringify({formatVersion:3,frames:{},edges:{}}));await assert.rejects(validateDirectory(dir),/Unknown view or scope/);await rm(join(dir,'layouts/all/scopes'),{recursive:true});
  await symlink(join(dir,'notes/goal.md'),join(dir,'notes/sensor.md'));await assert.rejects(validateDirectory(dir),/Symlink/);
  const call=spawnSync(process.execPath,[cli,dir],{encoding:'utf8'});assert.equal(call.status,1);assert.equal(JSON.parse(call.stderr).valid,false);
  assert.equal(snapshot.model.units.length,4);
});

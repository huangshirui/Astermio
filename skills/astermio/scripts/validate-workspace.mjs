// SPDX-License-Identifier: AGPL-3.0-or-later
import {readdir,lstat,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {managedPath,parseWorkspace} from '../../../apps/experience/github-format.mjs';
import {validateWorkspaceSnapshot} from '../../../apps/experience/workspace-validation.mjs';

const utf8 = new TextDecoder('utf-8',{fatal:true});
export async function readWorkspaceDirectory(directory) {
  const root=resolve(directory);
  if (!(await lstat(root)).isDirectory()) throw Error('Workspace must be a directory');
  const files=new Map();
  // Only inspect the managed namespaces. Reject symlinks within them, never follow them.
  async function visit(dir,prefix='',depth=0){
    if(depth>4) return;
    for(const item of await readdir(dir,{withFileTypes:true})){
      const relative=prefix+item.name, path=join(dir,item.name);
      const relevant=managedPath(relative)||/^(units|schemas|views|notes|layouts)(\/|$)/.test(relative);
      if(!relevant)continue;
      if(item.isSymbolicLink())throw Error('Symlink in managed workspace: '+relative);
      if(item.isDirectory())await visit(path,relative+'/',depth+1);
      else if(managedPath(relative)){
        if(!item.isFile())throw Error('Not a regular file: '+relative);
        files.set(relative,utf8.decode(await readFile(path)));
      }
    }
  }
  await visit(root);
  return files;
}
export async function validateDirectory(directory){
  const files=await readWorkspaceDirectory(directory);
  const snapshot=parseWorkspace(files);
  validateWorkspaceSnapshot(snapshot);
  // The storage reader itself determines how unknown top-level metadata and view order are handled.
  return {name:snapshot.name,units:snapshot.model.units.length,relations:snapshot.model.relations.length,types:snapshot.model.schemas.length,views:snapshot.model.views.length,layouts:Object.keys(snapshot.layouts).length,files:files.size};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    if(process.argv.length!==3)throw Error('Usage: node validate-workspace.mjs <workspace-directory>');
    console.log(JSON.stringify({valid:true,...await validateDirectory(process.argv[2])},null,2));
  }catch(e){console.error(JSON.stringify({valid:false,error:e.message}));process.exitCode=1}
}

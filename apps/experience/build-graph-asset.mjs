// SPDX-License-Identifier: AGPL-3.0-or-later
// Generate a self-contained, private D3 force namespace from pinned packages.
// The browser asset preserves the original licenses and never contacts a CDN.
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const require=createRequire(import.meta.url);
export async function buildGraphAsset(){
  const parts=[];
  for(const name of ["d3-dispatch","d3-quadtree","d3-timer","d3-force"]){
    const root=resolve(dirname(require.resolve(name)),"..");
    const license=await readFile(resolve(root,"LICENSE"),"utf8");
    const source=await readFile(resolve(root,"dist",name+".min.js"),"utf8");
    parts.push("/*! "+license.replaceAll("*/","* /")+" */\n"+source+"\n;");
  }
  const code="const graphForce=(()=>{const globalThis={}, exports=undefined, module=undefined, define=undefined;\n"+parts.join("\n")+"\nreturn globalThis.d3;})();\n";
  await mkdir(new URL("./dist/",import.meta.url),{recursive:true});
  await writeFile(new URL("./dist/graph-asset.mjs",import.meta.url),"// Generated with build-graph-asset.mjs; do not commit.\nexport default "+JSON.stringify(code)+";\n");
  return code;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await buildGraphAsset();

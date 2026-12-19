// SPDX-License-Identifier: AGPL-3.0-or-later
// Embed the pinned, prebuilt Mermaid browser bundle as a local Worker asset.
// Keep third-party code out of Git and preserve its license and notices in the asset.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const output = new URL('./dist/mermaid-asset.mjs', import.meta.url);
export async function buildMermaidAsset() {
  const pkg = dirname(require.resolve('mermaid/package.json'));
  const [license, notices, script] = await Promise.all([
    readFile(`${pkg}/LICENSE`, 'utf8'),
    readFile(`${pkg}/THIRD_PARTY_NOTICES`, 'utf8'),
    readFile(`${pkg}/dist/mermaid.min.js`, 'utf8'),
  ]);
  const attribution = `/*!\n${license}\n${notices}\n*/\n`.replace(/\*\/(?!\n$)/g, '* /');
  const source = attribution + script;
  await mkdir(new URL('./dist/', import.meta.url), {recursive:true});
  await writeFile(output, `// Generated with build-mermaid-asset.mjs; do not commit.\nexport default ${JSON.stringify(source)};\n`);
  return source;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await buildMermaidAsset();

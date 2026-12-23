# Astermio workspace editor

Workspaces have independent units, relations, types, views, layouts and browser preferences. Create, rename, soft-delete and restore through Workspace management. Cloud storage uses a deployment-level registry, not per-user tenant isolation. GitHub workspaces use the authenticated account and repository permissions. Existing identifiers and storage paths remain compatible.

Canvas edges connect actual visible endpoints only; collapsed descendants do not generate synthetic parent edges. Containment expressed by nested groups need not also be drawn as an edge. Orthogonal routing prefers paths that avoid unrelated node rectangles; it is a heuristic, not guaranteed crossing-free. Dense projections suppress labels except when selected. Visible edges, Selected only and Hide edges are presentation preferences, not changes to Relations. Relation selection and the Inspector remain available. Existing Scope/View/Renderer separation, expand/collapse, drill-down, resize and layout-only dragging remain.

Canvas Compact, Standard and Detailed modes change only the number of visible property rows (up to 0, 2 and 4). Frame geometry, including nested children, duplicates and groups, is independent of the mode. Property rows that do not fit are clipped to the available space; resize the frame or open the inspector to see more.

## Unit Notes — Markdown diagrams

A Unit's Notes remain a plain Markdown document. Ordinary headings, paragraphs, lists,
tables, and code blocks can appear before, between, and after any number of Mermaid
fenced blocks. Preview and Split render each valid Mermaid block independently;
invalid or unfinished blocks retain their source and an error message. A Mermaid diagram
does not create Units, Relations, a View, or any Layout state.

Mermaid is pinned in the root lockfile and its official browser bundle is served from the
same origin, loaded on demand in strict mode. No external diagram service or CDN is used.
Install dependencies with `npm ci --ignore-scripts` and run
`npm run build:experience-assets` before deploying the Experience Worker (include the
generated `apps/experience/dist/mermaid-asset.mjs` and `apps/experience/dist/graph-asset.mjs` modules). `npm run test:online` builds it
automatically. The standalone local-storage Preview build (`npm run build:preview -- output.mjs`)
includes the same Mermaid asset and requires no extra runtime bindings.


## Workspace editor

Layout and semantic editing start locked independently. View tabs provide a
context menu for Rename and Settings. Canvas Auto Layout affects only the
current selection (or the current canvas) and participates in unified Workspace
Undo / Redo. A successful Save clears both histories; a failed Save preserves
local edits and history. Reload discards local edits and history
after confirmation. Unsaved data and history are kept in browser IndexedDB,
with separate draft sessions for concurrent tabs. Both Cloud and GitHub
workspace switches keep the current draft and history locally (after confirmation
for unsaved changes); switching never commits the workspace. Notes Markdown and
the open Notes panel are restored from the draft, with editing locked on entry.
Type details show individual field definitions in read-only mode; renaming a
Type uses its inline name field and updates references atomically. Browser storage is not a
backup and may be cleared by the user or browser. Units, Types, Reload and Save
are directly accessible from the Workspace toolbar. Reload is disabled when
clean, unless the online version changed. The More menu contains Import, Export,
Settings and About in that order. Import is always visible but only
enabled during data editing and replaces the local working model without
writing the remote version. Model-only JSON remains supported and retains
compatible existing layouts; a workspace envelope can include explicit layouts.
Export remains available while browsing.

The data toggle reads Read-only / Editing independently of the Layout lock.
On a desktop, left-click selects and left-drag on empty canvas box-selects.
Right-drag pans the canvas, or moves a frame/selection with Layout unlocked.
Ctrl + right-drag changes parent membership under the existing edit rules.
Connection and resize handles remain direct controls. Touch pan/pinch is unchanged.

Interface strings use the locale catalog in `ui-locales.mjs` (English default,
Simplified Chinese). Register an additional locale with its native display name
and translated messages; missing strings fall back to English. The language
preference is browser-local, not part of a Workspace or its saved model.

The `/api/experience/workspace` endpoint stores a Model and all View/scope
Layouts in one versioned R2 envelope. A conditional write against the last
observed ETag commits the entire envelope or rejects a stale revision.
`/api/experience/workspace-revision` supports lightweight revision polling.
Legacy reads can project the saved envelope; legacy independent writes are
rejected after the first envelope save. Legacy loading is read-only until the
first explicit Save. Back up and validate existing data before any future migration. The browser-local preview uses isolated synthetic data.

Run `node apps/experience/workspace.test.mjs` for storage/concurrency contracts
and `node apps/experience/browser-test.mjs` for editor interactions.

## Unit Graph

The Relations tab of the Unit inspector contains Graph and (when descendants
are eligible) Drill Down. Notes remains in the Unit tab; the canvas and tree
shortcuts for drilling remain. Graph opens an independent neighborhood panel, not a
fourth Renderer. It uses the current working model of the entire Workspace,
regardless of View filters, Canvas layout or drill-down scope. Incoming and
outgoing Relations both count toward the shortest hop distance; the edges
retain their direction, identity and type. By default the graph shows two
hops, with choices from two through five. Selecting a Unit recenters the
Graph and selects the same Unit in the inspector, keeping the depth. Optional
hierarchy links are distinct dashed parentId links, not new Relations. A
relation-type filter can narrow dense neighborhoods. For more than 350 nodes
or 1,200 links, the panel shows the exact projected counts and asks before
rendering the full neighborhood; it never silently truncates it.

The force arrangement, filter, depth, center and camera are transient UI
state. Opening, closing, exploring, zooming, or panning the Graph does not
change View, Model, Layout, history, or saved Workspace revision. The Graph
is available in read-only and editing modes and uses the Notes panel's
responsive desktop/full-screen mobile behavior.

The Graph surface deliberately has no canvas grid. The pinned D3-force engine
uses detached simulation particles, a fixed center, hop-based initialization,
link and charge forces, and collision envelopes that include node labels.
The same-origin generated browser asset includes the ISC licenses for D3-force
and its dependencies; no CDN or external layout service is required.
Small neighborhoods use bounded curved-route alternatives to reduce crossings
and avoid unrelated node and label boxes. Relation labels are collision-checked
and hidden if they cannot fit, especially at low zoom; hover/focus prioritizes
incident labels and every relation retains its tooltip. A crossing-free graph
is not guaranteed.

A bounded settling transition follows topology changes. Desktop left-drag
pins a detached particle and lets connected nodes respond to real D3 forces,
then releases and settles back to the automatic arrangement. Left-click still
recenters and right-drag pans. Reduced-motion preferences are honored.
Neighborhoods exceeding 250 nodes or 750 links use bounded static D3 layout
without motion or node dragging; detailed route search is limited to 100 nodes
and 160 links. No graph interaction writes Model, Layout or history.

Atomic production deployments set `WORKSPACE_ATOMIC_ONLY=true` so old split
Model/Layout PUT requests fail with a reload conflict even before the first
whole-workspace Save. Legacy GET requests remain available; original objects
are retained on first Save.

## GitHub workspace storage

The Experience editor supports an optional GitHub App-backed storage provider
alongside the unchanged atomic Astermio Cloud snapshot. See
[GitHub workspace storage v1](../../docs/github-workspace-storage-v1.md) for the
file format, account/branch boundaries, deployment configuration and known
limitations. Test with `node apps/experience/github-storage.test.mjs`; the
fixture uses simulated repositories and credentials, never production data.

## Local preview and tests

Run `npm ci` and `npm run build:preview -- preview-worker.mjs`. To serve the generated Worker locally without another dependency:

```sh
node --input-type=module -e 'import {createServer} from "node:http"; import worker from "./preview-worker.mjs"; createServer(async (req,res)=>{const r=await worker.fetch(new Request("http://localhost:8787"+req.url));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}).listen(8787,"127.0.0.1")'
```

Open http://localhost:8787. Browser storage is local to the origin. For regression checks, run `npm run check` and `npm run test:workspace-skill`. Chromium is required for the browser tests.

# Model Workbench V0.3 (experimental)

The workbench adds an explicit Workspace boundary. The header selects Verinasci or Example. They have independent Units, Relations, Schemas, Views, Layouts and browser preferences. One deployment environment and one R2 bucket remain. Example retains legacy object paths for compatibility; Verinasci uses workspaces/verinasci/. Requests without a workspace select Example. Unknown workspace IDs are rejected. No cross-workspace relation is allowed (endpoint validation operates on the selected model). These are two configured workspaces, not user/tenant ACLs; general workspace creation/management is deferred.

Canvas edges connect actual visible endpoints only; collapsed descendants do not generate synthetic parent edges. Containment expressed by nested groups need not also be drawn as an edge. Orthogonal routing prefers paths that avoid unrelated node rectangles; it is a heuristic, not guaranteed crossing-free. Dense projections suppress labels except when selected. Visible edges, Selected only and Hide edges are presentation preferences, not changes to Relations. Relation selection and the Inspector remain available. Existing Scope/View/Renderer separation, expand/collapse, drill-down, resize and layout-only dragging remain.

The main UI uses English controls, while model data and saved View names retain their own language. Header workspace selector, canvas-first layout and floating Inspector follow previous Atlas feedback. Published/Draft version lifecycle, Diff, dynamic work/runtime overlays, full automatic layout and general workspace creation are not part of this release.

Storage remains independent R2 model and layout objects without synchronization. The legacy mixed model is split in a one-time migration, preserving existing IDs and user-created Example data. No business product data is modified, and the private real model never enters the public source repository.

Run node apps/experience/test.mjs and node apps/experience/browser-test.mjs. Both use mock R2; Chromium exercises real DOM interactions and workspace switching.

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
generated `apps/experience/dist/mermaid-asset.mjs` module). `npm run test:online` builds it
automatically. The standalone local-storage Preview build (`npm run build:preview -- output.mjs`)
includes the same Mermaid asset and requires no extra runtime bindings.


## Workspace editor preview

Layout and semantic editing start locked independently. View tabs provide a
context menu for Rename and Settings. Canvas Auto Layout affects only the
current selection (or the current canvas) and participates in unified Workspace
Undo / Redo. A successful Save clears both histories; a failed Save preserves
local edits and history. Reload discards local edits and history
after confirmation. Unsaved data and history are kept in browser IndexedDB,
with separate draft sessions for concurrent tabs. Browser storage is not a
backup and may be cleared by the user or browser. Units, Types, Reload, Import
and Export are directly accessible from the Workspace toolbar. Import is only
enabled during semantic editing and replaces the local working model without
writing the remote version. Model-only JSON remains supported and retains
compatible existing layouts; a workspace envelope can include explicit layouts.
Export remains available while browsing.

The `/api/experience/workspace` endpoint stores a Model and all View/scope
Layouts in one versioned R2 envelope. A conditional write against the last
observed ETag commits the entire envelope or rejects a stale revision.
`/api/experience/workspace-revision` supports lightweight revision polling.
Legacy reads can project the saved envelope; legacy independent writes are
rejected after the first envelope save. Legacy loading is read-only until the
first explicit Save. Production adoption requires separate data migration,
backup and validation; the preview uses isolated synthetic data.

Run `node apps/experience/workspace.test.mjs` for storage/concurrency contracts
and `node apps/experience/browser-test.mjs` for editor interactions.

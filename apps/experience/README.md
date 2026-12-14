# Model Workbench V0.2 (experimental)

This is the second user-experience iteration of the new Unit / Relation / optional Schema / View / Renderer / Layout abstraction, not a replacement of the older Domain V0.1 machine contract. The older React Flow workbench remains in the repository. There is one live environment.

## Interaction

- Canvas-first workspace, floating on-demand Inspector, pan/zoom/fit, MiniMap, node resize/drag, edge selection, drag/click connection creation.
- Independent scope breadcrumbs, business View and Canvas / Table / Tree renderer. View selects relationship types for visual grouping (`hierarchy`) and node/table attributes (`displayFields`). Shared targets with multiple visual parents stay independent; cycles are not nested.
- Expand/collapse in place, drill into a unit's relationship-defined scope, and return using breadcrumbs. The scoped projection includes descendants and matching direct neighbors. Per-scope camera state is retained during the session.
- Typed attribute forms based on optional Schema, free attributes, Relation and View forms, Schema field editor and advanced JSON editor.
- Semantic mutations require applying changes and saving the working draft. Layout writes are independent and conditional; view/scope-specific layout keys preserve existing unscoped layout objects. No published revision or automatic external changes.

## Storage and scope

The same private R2 binding (`DATA`) remains the sole owner of the working draft and separately stored layouts. No duplication or cross-store synchronization; browser holds active view, scope and renderer preferences. The private GitHub model repository, formal MCP, published revisions and real external discovery are not yet connected. Only synthetic initial fixtures may appear in this public repository.

The deployed experience remains a dependency-free module Worker with a DOM/SVG canvas because the automated build-to-deployment path is not configured. It follows the older React Flow workbench interaction pattern but does not reuse its React Flow runtime in this iteration.

## Checks

- `node apps/experience/test.mjs`: domain and HTTP/storage contract with in-memory conditional R2 mock.
- `node apps/experience/browser-test.mjs`: Chromium interaction regression using a local HTTP server with the same mock. Required in CI; no real user data or live R2 writes.

Deployment: module Worker entry `worker.mjs`, R2 binding `DATA`, existing access-protected hostname. Keep provider identifiers and credentials outside public source. No second live deployment environment.

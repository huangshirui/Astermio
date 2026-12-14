# Model Workbench V0.1 (experimental)

This is the initial user-experience iteration of the new Unit / Relation / optional Schema / View / Renderer / Layout abstraction, not a replacement of the existing Domain V0.1 machine contract. The previous implementation remains untouched. One live environment only.

- Unit identity independent of view/layout; arbitrary additional properties; optional schemas keyed by Unit type.
- Directed relations with stable IDs, property validation, and endpoint integrity.
- Views select types and relationship kinds; Canvas, Table and Tree render the same projection. Layout keyed by view ID and unit ID is independent of the semantic model.
- Model edits are explicitly saved as a working draft. No automatic publishing or actual external system mutation. JSON export/import and single-unit lookup are available; formal MCP, revision history, GitHub data repository integration and automatic external discovery are not yet implemented.
- Single private R2 binding (`DATA`) temporarily owns the working draft and separately stored layouts. No duplicate persistent copies or synchronization. Browser owns active view/renderer preference. Only synthetic initial fixtures appear in this public repository. The planned private GitHub model store is not connected; do not put live model data into the public source repository.
- Run `node apps/experience/test.mjs` (also included in the existing online test suite). Tests use an in-memory conditional-write R2 mock, not an actual Cloudflare binding or browser.

Deployment: module Worker entry `worker.mjs`, R2 binding `DATA`, existing access-protected hostname. Keep provider identifiers and credentials outside public source. No second live deployment environment.

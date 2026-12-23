# Astermio architecture

Astermio is independent of the domains it represents. A workspace is a structured model with independent visual presentations.

## Current workspace editor

- `apps/experience/worker.mjs`: editor UI and Worker HTTP endpoints.
- `frame-domain.mjs`, `frame-runtime.mjs`: shared model validation, hierarchy, frame projection and layout operations.
- `workspace-validation.mjs`: shared complete model and layout validation.
- `github-format.mjs`, `github-storage.mjs`, `github-api.mjs`: deterministic format, GitHub storage and authorization boundary.
- `github-client.mjs`: client-side linking and branch collaboration.
- `graph-renderer.mjs`, `ui-locales.mjs`: graph interaction and localization.

Model format 3 stores units, relations, schemas and views. Layouts are independent by view and scope. Multiple root units and empty models are valid; at least one view is required. A semantic parent is independent of a visual parent. Notes are Markdown.

Cloud persistence stores an atomic snapshot with optimistic version checks in R2. The optional GitHub adapter reads and writes the same model using [storage format 1](github-workspace-storage-v1.md). Browser drafts are not remote backups.

## Deployment boundaries

Build the generated assets with `npm run build:experience-assets` before deploying the editor Worker. Configure the DATA binding and enforce authentication at the deployment boundary for cloud workspace data; the registry is deployment-level, not a tenant access-control system. Set WORKSPACE_ATOMIC_ONLY=true to disallow stale split-storage writes. GitHub configuration is optional and uses platform secrets. See the storage contract for setup and the [editor guide](../apps/experience/README.md) for a browser-local preview.

The public repository contains portable source and synthetic fixtures, not actual deployment configuration, credentials or user workspaces.

## Legacy prototype

`apps/web`, `apps/api`, `packages/domain`, and `schemas/v0.1` are the earlier React/D1 prototype and its compatibility tests. Its Draft/Published, Facet and MCP design documents are historical references, not current editor contracts. They remain present to avoid unreviewed compatibility changes.

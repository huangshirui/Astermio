# Model workbench

The experimental workbench separates the semantic model from its presentation. It is a standalone implementation of the evolving workbench contract, distinct from the historical V0.1 domain/API implementation.

## Model format 2

A Unit has a stable ID, type, properties and a nullable `parentId`. A non-null parent references another Unit in the same workspace. Each Unit has at most one composition parent; cycles and dangling parents are rejected. Roots are represented by null. Relations represent independent semantic connections. Composition is not also stored as a contains Relation.

Legacy snapshots without a format version are normalized on read, without writing storage. Unambiguous, property-free contains Relations are converted to parentId; conflicting parents, cycles or relationship metadata block conversion rather than silently discard information. IDs of Units and other Relations are preserved. The next explicit model save persists format 2 with optimistic concurrency. Legacy clients must not write format 1 after the cutover. Existing views that used contains hierarchy use unitHierarchy instead; non-composition relation-based visual hierarchy remains supported.

## Frames and views

Each projected Unit has an implicit primary frame, whose ID is the Unit ID. A View may additionally store:

- `frames`: explicit visual instances with stable frame ID and Unit reference, or a title with null Unit reference for an auxiliary frame.
- `parentFrameId`: visual parent override; null explicitly places the frame at the canvas root. Omission uses the default projection.
- `hiddenFrames`: primary frames omitted from the canvas without deleting Units.
- `edgeFrames`: optional relation endpoint mapping to frame IDs that reference the corresponding semantic Units.

A copy is another frame referencing the same Unit, not another semantic record. Editing Unit facts updates all copies. Visual grouping, duplication and removal affect only the current View. A relation is rendered once, using its selected frame endpoints or the default instances. Auxiliary frames cannot be semantic relation endpoints. Invalid frame references, cycles and mismatched edge endpoints are rejected.

Canvas coordinates, size, color, expansion and edge routing are stored in the separate per-view Layout, keyed by frame ID. Existing primary-frame layout IDs remain compatible. Plain drag changes only Layout. Ctrl+drag or the visual-parent selector changes only visual grouping. The composition-parent field explicitly edits Unit structure. Canvas Delete for a single frame removes its visual instance, not the Unit. The semantic editor has an explicit Unit delete operation.

## Navigation

Expand/collapse stays within the current canvas. Focus changes only the camera; double-clicking a node also focuses it. The previous ambiguous relation-neighborhood drill-down is not exposed as a canvas action. Table and Tree operate on projected Units rather than auxiliary frames or duplicate instances.

## Persistence and preview

Workspace models and layouts remain independent, with separate save actions and optimistic concurrency. No external business system is modified. The optional synthetic preview uses browser-local data only and is enabled only for deployments with PREVIEW=true and no data binding. The preview is not a shared source of truth.

Run `node apps/experience/test.mjs` and `node apps/experience/browser-test.mjs`. Tests use synthetic data and a mock storage adapter.

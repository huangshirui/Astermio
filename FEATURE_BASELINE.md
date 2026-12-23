# Astermio feature baseline — integration v0.6

This is a product contract and release checklist, not a declaration that tests pass.
Baseline: current main (7ddca0f), historical frame-model branch / PR #26, and agreed interaction changes.
Do not copy production models, storage credentials, or workspace-specific examples into the repository.
Frame integration must not regress current edit/session, responsive or workspace behavior.

## Required functionality

| ID | Acceptance contract |
|---|---|
| WSP-01 | Switch isolated workspaces; create, rename, soft-delete and restore; stable IDs; reject deleting last active workspace |
| MOD-01 | One Unit per ID; text properties and schema required fields; no per-object Apply/Save |
| MOD-02 | Single semantic parentId; cycle and dangling-parent protection; arbitrary Relation types do not define composition |
| MOD-03 | Independent semantic edit toggle; valid edits visible immediately; locked state hides semantic editing controls; Workspace Save/Reload controls persistence |
| MOD-04 | Workspace-wide chronological undo/redo spanning semantic, layout and View edits; coalesce typing and restore operation View/scope/selection |
| MOD-05 | Create Unit at viewport center/current scope; selected primary/reference creates semantic child; selected visual frame creates scope child and visual membership |
| MOD-06 | Delete real Unit only via explicit semantic delete; clean relations and frame references |
| MOD-07 | Relation CRUD, Type CRUD, direct Units/Types/Reload/Save toolbar access; ordered Import/Export/Settings/About menu; Import always visible but enabled only for semantic editing, changes local working copy only until Save |
| VW-01 | View tabs, creation/edit/deletion independent of both locks; Rename and Settings via tab context menu; renderer switch; filters shared by expand and drill |
| VW-02 | Independent layouts per workspace/view/scope; preserve unsaved caches on View navigation; switching Workspace with unsaved changes requires explicit discard |
| VW-03 | Configure semantic hierarchy display, independent of semantic parent |
| FRM-01 | One logical Unit may have a primary frame plus any number of reference frames, each with stable frame identity |
| FRM-02 | Reference frame shares live name/type/properties, independent location/size/color/visual parent, reference icon |
| FRM-03 | Visual frame has no Unit, supports nested groups, rename, delete without deleting members, move and resize |
| FRM-04 | Create/remove reference, hide/restore primary, visual parent changes and Group CRUD require unlocked Layout, independent of semantic editing |
| FRM-05 | Frame and Unit identity separate in selection, layout, hit testing and relationship endpoints |
| FRM-06 | Ctrl drag primary into actual Unit changes semantic parent in edit mode; into visual frame only changes layout; reference drag only changes visual parent |
| FRM-07 | Independent visual parent selector, no visual cycles; parent move carries descendants; dynamic title boundary |
| FRM-08 | Delete key affects selected visual instance; explicit Delete Unit affects model. No silent semantic deletion |
| NAV-01 | Right-drag canvas pan, zoom, fit, locate, focus, negative coordinates; touch pan/pinch unchanged |
| NAV-02 | Expand in place retains external context; drill uses semantic descendants and same View filters, no external relations; no buttons when no eligible children |
| NAV-03 | Drill-up restores camera/state; breadcrumbs; no implicit View filter change |
| SEL-01 | Left click/drag single/multi/box select, deselect; right-drag frame movement when layout unlocked; selected/dragged frames raised |
| REL-01 | Drag anchor to Unit creates Relation in edit cache, visible under current View; no silent filter change |
| REL-02 | Drag anchor to blank creates Unit and Relation at release point; one Model undo |
| REL-03 | Dynamic anchors, edge selection/delete, reverse direction, endpoint replacement |
| REL-04 | Edge layout binds a Relation to particular Frame endpoints; default once per relation; move to same Unit's reference is Layout-only |
| REL-05 | Orthogonal obstacle avoidance, lane separation, label avoidance and manual label placement |
| LAY-01 | Layout locked on startup, independent of semantic edit toggle; Workspace Save commits model and all layouts atomically; successful Save clears Undo/Redo, failed Save preserves them; Reload discards draft and clears history; disabled when clean except when online version is stale |
| LAY-02 | One unified Workspace undo/redo; one drag or auto-layout operation per entry; restore operation context; locks do not prevent history navigation |
| LAY-03 | Density (content only, unchanged frame geometry), edge visibility, colors, size, collapsed state; no semantic changes |
| UI-01 | No visible version; toolbar groups, View tabs, canvas controls, menu layering/outside close |
| UI-02 | Desktop right inspector; narrow viewport bottom drawer; touch ability alone does not change desktop layout |
| UI-03 | Touch pan/pinch, mobile alternate hierarchy controls; minimap viewport and navigation |
| UI-04 | Unit identity separate from properties; text areas auto-grow, manual vertical resize, wrap long URLs |
| UI-05 | Application dialogs, no native alert/confirm/prompt; browser beforeunload exception; consistent select arrow padding |
| UI-06 | Canvas/Table/Tree remain usable; relations independently queryable; no giant child/relation list in main inspector |
| UI-08 | Resource-based interface language packs, English default and Simplified Chinese; language in a central Settings dialog, browser-local preference independent of Workspace data |
| UI-07 | Unit Notes preserve Markdown source; multiple Mermaid fenced blocks render alongside other Markdown, with independent error fallback; no model/layout changes for rendering |
| UI-09 | Unit Graph and conditional Drill Down in the Unit inspector Relations tab; Notes stays in Unit tab; Graph independent of Canvas/Table/Tree and View filters; explore current Workspace around center Unit (2–5 undirected hops, default 2), retain Relation directions; recenter by selecting a node; optional separate parent hierarchy and relation-type filter; separate blank surface, D3-force layout with label-aware collision envelopes, bounded crossing/obstacle routing, collision-checked relation labels, neighbor highlighting and transient physical drag (motion budget and reduced-motion support); no Model/Layout/history writes; explicit confirmation for dense neighborhoods; desktop panel and mobile full-screen |
| DATA-01 | Legacy Model/Layout read-only audit and dry run; preserve IDs, property content, ordinary Relation IDs and metadata; explicit containment conversion approval |
| DATA-02 | Preserve layouts, group membership, anchors, labels and old frame definitions; never overwrite original on dry run |
| DATA-03 | Production backup and rollback tested before migration; Workspace-scoped optimistic concurrency, first successful save wins; stale revisions cannot save; no production write during preview |

Workspace local drafts (including Notes Markdown and open Notes context) and history persist per independent page session; Cloud/GitHub workspace switches preserve drafts; remote revision updates require Reload. Type names are edited inline, with structured read-only field definitions. Auto Layout affects selection or current View only, preserving semantic data. Deferred: alignment, distribute, View tab drag ordering.

## Release gates

1. Unit tests for canonical model, frame projection, migration, storage validation and undo.
2. Browser interaction regression against synthetic fixture covering all applicable IDs. Test desktop and mobile widths, touch-enabled wide desktop, and both edit modes.
3. Read-only production inventory, dry-run conversion with zero unresolved conflicts, backup verification, reversible migration procedure.
4. No release from an independent stale feature branch. Integrate from main, review with current baseline, merge only after gates pass and preview approval.
5. Do not mark a requirement passed merely because source code exists. Record actual test commands/results and untested limitations.

Current integration state: baseline and migration/projection foundation only. The runtime workbench must be integrated and verified before release.


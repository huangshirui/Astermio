# Views and layouts

Each View is a perspective on the model. Its types and relations arrays filter by type; empty arrays are unrestricted unless the explicit flags say otherwise. relatedOnly is Boolean. A view may define unitHierarchy, relationNone, showRelationLabels, hierarchy, displayFields and includeUnits as supported by the current model. View order lives in workspace.json. A new workspace must have at least one view.

Layouts are optional and independent by view and scope. Store layout formatVersion 3, frames and edges objects. A default layout path is layouts/<viewId>/default.json; scoped layout is layouts/<viewId>/scopes/<unitId>.json. Both IDs are percent-encoded. A missing layout is valid.

A primary frame has ID primary:<unitId>, kind primary, unitId, and optional paired x/y coordinates and positive w/h. A reference frame has its own stable non-primary ID and kind reference, with the same unitId. A visual frame has kind visual, unitId null and a title. parentFrameId governs visual membership, not semantic hierarchy. Use null for an explicit top-level visual parent. Avoid cycles, unknown units and orphan edges. Edge entries are keyed by relation ID and any frame endpoint must represent the correct relation endpoint. Do not synthesize edge routes unless needed.

When adding a unit, prefer implicit primary frames unless a layout is explicitly requested. For an explicit new arrangement, give new top-level frames modest positive coordinates with space between them; avoid altering existing positions. A unit may appear in several layouts. Validate all layouts and projected scopes, not merely the current view.

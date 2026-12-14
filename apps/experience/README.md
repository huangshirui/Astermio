# Model Workbench (experimental)

An experimental implementation of Unit, Relation, optional Schema, View, Renderer and Layout.

The model is independent of its visual presentation. Model edits are explicitly saved as a working draft; JSON import and export are supported.

Run `node apps/experience/test.mjs` to exercise the storage and domain behavior using a synthetic in-memory adapter. The module supports an R2 binding named `DATA`; deployment-specific values must be supplied privately.

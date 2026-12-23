# Online persistence

> Legacy prototype / design reference. For the current workspace editor, see the root README and docs/github-workspace-storage-v1.md. Planned API/MCP behavior in this document is not a current product feature.

The web client can use a local adapter or a remote API adapter. Remote writes are validated by the domain package and use optimistic concurrency; a stale version is rejected rather than silently overwritten.

The API contract, example configuration and migration files are documented in [apps/api](../apps/api/README.md). Remote errors must be surfaced to the user instead of silently creating a separate local source of truth.

The deployment configuration is environment-specific and is not part of this public documentation.

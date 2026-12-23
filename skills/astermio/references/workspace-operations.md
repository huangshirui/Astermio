# GitHub workspace operations

Authoritative file rules: [GitHub workspace storage v1](https://github.com/huangshirui/Astermio/blob/main/docs/github-workspace-storage-v1.md). The versioned data shape is independent of the application release version.

## Discover and read

Use the authorized GitHub API or clone/fetch the target repository. List branches and find directories containing a manifest with storageVersion 1 and model.formatVersion 3. Pin a commit SHA; read files at that revision rather than mixing branch reads. Load the entire workspace including all layouts and Markdown. A repository may contain multiple workspace directories, so respect the chosen directory and branch.

## Create

Create only into an unused safe directory. Include workspace.json, relations.json, and one or more views/<id>.json. Optional units, schemas, notes and layouts can be added. IDs in names are JavaScript encodeURIComponent(id), with matching JSON id. Prefer short ASCII letters, digits, dashes and underscores for new IDs; view IDs are limited to 1–100 ASCII letters, digits, underscores or dashes. Use UTF-8 JSON and Markdown; explicit viewOrder determines tab ordering. See the checked-in synthetic example. For an empty repository, initialize a branch only if authorized; never overwrite a remote branch.

## Update

Read workspace snapshot and intended change. Preserve unknown fields and files, existing IDs and ordering. When removing units (only when specifically requested), also handle their children, incident relations, notes, view inclusions and all layout references. When renaming a Type, update all references, filters and schema filename consistently. Do not change IDs just to rename the display name.

Use the trusted validator with the entire directory. Review diff. An atomic commit should include all changed managed files. Use compare-and-swap/expected HEAD or a normal non-force git push from the recorded parent, or a PR from a dedicated branch. If remote HEAD advanced, inspect changes, merge independent records only, revalidate and stop for divergent edits. Never delete unmanaged files, rewrite history, auto-publish private data or silently replace the user's model. If no safe write method is available, provide a proposed patch instead.

## Verify

Re-read branch HEAD and managed files after the commit; confirm the validator against the resulting snapshot where possible. Report exact destination, SHA/PR, changed units and relations, uncertainties and check results.

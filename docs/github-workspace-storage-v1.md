# GitHub workspace storage (Experience format v1)

This is the current Astermio workspace editor file contract (model format 3, storage format 1). The legacy V0.1 prototype uses a different model and is not the GitHub format. A Workbench Save is an
explicit file commit, not approval or merge of a pull request.

## Storage and identity

- Astermio Cloud keeps the existing atomic model+layouts snapshot and ETag.
- GitHub links are personal to the authenticated GitHub numeric user ID, separate
  from the existing deployment-level cloud registry. Links contain the repository
  numeric ID, directory, last branch and display name, not a credential or model.
- Public and private repositories can be linked. A user must authorize the
  GitHub App and grant the relevant repository access for write operations.
  Public repositories outside the installation may be opened read-only.
- GitHub is the only authoritative model for a GitHub-linked workspace.
  A browser's unsaved working copy/draft is not a second remote source of truth.
  Drafts and last View preferences are isolated by link and branch.
- Copy reads a saved source snapshot, creates a new independent destination,
  and never deletes the source. Copy to public repositories requires explicit
  publication confirmation. A new destination directory must not already exist.
  For an empty writable repository, Create initializes the repository’s default branch
  with an empty managed relations file via the Contents API, then commits the
  remaining workspace files with the usual expected-HEAD check. No README is added.
  If the second commit fails, retry may safely resume the exact initial commit;
  an existing workspace directory is otherwise never overwritten.
- Remove disconnects a link; Delete Workspace Data, a separate explicitly
  confirmed action, commits removal of managed workspace files only on the
  selected branch. Neither deletes a repository or rewrites history.

## Layout on disk

The default directory is `.astermio/`; any safe nonempty directory can be
specified. Multiple independent directories can coexist in a repository.

```text
.astermio/
  workspace.json             # manifest, version and View order
  units/<id>.json            # Unit minus notes
  relations.json             # all Relations
  schemas/<id>.json           # Type definitions
  views/<id>.json             # View rules
  layouts/<viewId>/default.json
  layouts/<viewId>/scopes/<unitId>.json
  notes/<unitId>.md           # optional plain UTF-8 Markdown (including Mermaid)
```

The filename segment is JavaScript `encodeURIComponent(id)` (UTF-8 percent
encoding, without decoding folder separators). For common safe IDs the
filename is the ID as-is. Unit, Schema and View files must contain the
matching stable `id`. Notes, if present, belong to a Unit with that ID;
empty Markdown and absent Markdown are distinct.

Manifest:
```json
{
  "storageVersion": 1,
  "name": "Synthetic Example",
  "model": { "formatVersion": 3 },
  "viewOrder": ["all"]
}
```

The manifest's `model` preserves additional top-level model metadata.
The arrays are reconstructed from files. Views in `viewOrder` are shown in
that order; additional View files append in ID order. Units, Types and
Relations are recovered in deterministic ID order (not storage insertion
order); meaningful ordering inside a record is retained. Object JSON keys
are deterministic with two-space indent and final newline; Markdown bytes
are preserved. Unmanaged files are never modified/deleted by Save.
See [the file schemas](../schemas/experience/github-workspace-v1.schema.json)
and [the authoritative cross-file model/layout validator](../apps/experience/frame-domain.mjs).
AI clients should validate the assembled model before committing. Run `node skills/astermio/scripts/validate-workspace.mjs path/to/.astermio` from a trusted checkout; it uses the same parser and complete snapshot validator as the editor. See [the agent skill](../skills/astermio/SKILL.md) and [synthetic example](../examples/learning-roadmap/README.md).
The file schema cannot enforce cross-file references and model invariants.

## Revision and commit

The browser receives an opaque revision consisting of the branch HEAD commit
and workspace directory tree SHA. Compare subtree SHA for model change
detection; unrelated source commits do not require reloading the model.
Open reads a pinned commit; tree entries are fetched in batches where
authorized. Public anonymous read is bounded by GitHub's API limits.

Save computes a three-way comparison using the opened snapshot, local working
copy and most recent remote model. Independent files and independent Relation
IDs merge automatically. Concurrent divergent changes to a single file/record,
deletion/modification conflicts and invalid merged references stop the save
and preserve the draft. If the remote tree changed, untouched files retain
their existing formatting. No silent force-push is supported.

A single GitHub GraphQL `createCommitOnBranch` operation writes all changes
with `expectedHeadOid`. A racing update or branch protection rejects the
operation; the main editor can offer a new working branch and commit the
retained draft. Save uses an automatically generated summary or Review &
Commit with editable message. Branch switching is explicit; a dirty draft is
kept in the original branch. PR creation/status and commit history are
available; PR review, merging and repository administration stay on GitHub.
A PR already open on a branch automatically receives subsequent commits.

## Setup (deployment operators)

This feature is off unless all GitHub App configuration is present. The cloud
workbench remains usable without any GitHub account or credentials.

Register a GitHub App under the appropriate GitHub owner. Configure its
public callback URL as `https://example.com/api/experience/github/callback`
(replace the origin with the actual deployment). Grant repository Metadata
(read), Contents (read/write), and Pull requests (read/write), and allow
users to install the app on selected repositories. No account-wide OAuth
`repo` scope or installation private key is needed by this user-token flow.

Configure in the Worker deployment, **not in source control**:

- `GITHUB_APP_SLUG`: app slug for the installation link.
- `GITHUB_CLIENT_ID`: GitHub App client ID.
- `GITHUB_CLIENT_SECRET`: secret.
- `GITHUB_SESSION_SECRET`: an independent high-entropy secret (at least 32
  random bytes), used to encrypt server-side token/state records.
- Existing `DATA` R2 binding.

The OAuth code exchange uses state and PKCE. Session cookies are Secure,
HttpOnly and SameSite=Lax; they contain only random session identifiers.
Token material is encrypted at rest in server-side R2 and never returned
to the browser. Session records expire no later than the user token or
eight hours; users reconnect after expiration in this release. Configure
R2 lifecycle deletion for the `github-auth/state/` and
`github-auth/session/` prefixes (for example, one day) to remove expired
records. Disconnect deletes the active local session; revoke the app's
GitHub authorization from GitHub if revocation at the provider is desired.
User/repository permissions are enforced by GitHub on each remote operation.
The existing cloud storage authentication policy is not replaced.

A connected browser can keep editing its already opened working copy
when offline, but cannot commit until reconnected. Opening a private
repository from scratch requires an authenticated online session. The
first release does not implement an inline attribute-level merge editor,
GitHub token refresh, automatic fork creation, or PR merge.

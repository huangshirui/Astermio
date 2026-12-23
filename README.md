# Astermio

**Give structure to complexity.**

A visual workspace for structured thinking, planning, and understanding complex systems.

Astermio helps people and AI organize ideas, knowledge, goals, projects, and real-world entities into meaningful structures. Define what matters, connect the pieces, and explore the same information from different perspectives. You decide what your workspace represents.

## One model, multiple perspectives

- **Canvas:** arrange and explore structures and relationships visually.
- **Table:** inspect structured information across units.
- **Tree:** navigate hierarchical organization.
- **Relationship graph:** explore the connections around a unit, independently of the canvas.

A unit can appear in multiple places without becoming a separate copy. Model, views, and layouts are independent: reorganizing a canvas does not change the underlying meaning.

## What can you build?

| Domain | Examples |
| --- | --- |
| Learning and education | Study roadmaps, skills, knowledge maps |
| Personal planning | Long-term goals, interests, decisions |
| Projects and strategy | Initiatives, dependencies, product plans |
| Systems and engineering | Robotics, infrastructure, system architecture |
| Knowledge and research | Concepts, evidence, research questions |
| Business and operations | Organizations, resources, processes |

These are starting points, not boundaries.

## Core concepts

| Concept | Purpose |
| --- | --- |
| Workspace | An independent collection of related information |
| Unit | Any meaningful entity, idea, goal, or component |
| Relation | A typed, directed connection between units |
| Type and properties | Optional structure for descriptive information |
| Notes | Markdown context, explanations, and Mermaid diagrams |
| View | A selected perspective on the shared model |
| Layout | Visual arrangement, including primary, reference and visual frames |

Units can have a semantic parent. Relations are independent of this hierarchy. Multiple visual frames can represent one unit.

## Getting started

For the current workspace editor, use a deployed Astermio instance. It supports cloud snapshots and optional GitHub-backed workspaces. For a standalone local preview, use Node.js 22 or newer:

```sh
npm ci
npm run build:preview -- preview-worker.mjs
```

The command builds a self-contained Cloudflare Worker for browser-local workspaces; deploy it to a test Worker or use the local preview instructions in [the workspace editor guide](apps/experience/README.md). The preview does not require cloud storage or a GitHub account. It is not a backup.

See [the architecture guide](docs/architecture.md) for cloud deployment boundaries. The older React prototype is not the current workspace editor.

## Built for humans and AI agents

GitHub-backed workspaces use versioned, readable JSON and Markdown. Humans can edit visually; AI agents can create or update the same data with ordinary Git tools.

- [Astermio Agent Skill](skills/astermio/SKILL.md) — instructions for compatible agents to discover, create, update and validate GitHub workspaces.
- [Workspace data format](docs/github-workspace-storage-v1.md) — versioned file contract.
- [Modeling guide](skills/astermio/references/modeling-guide.md) — practical guidance across domains.
- [Synthetic example](examples/learning-roadmap/.astermio/workspace.json) — a small learning roadmap.
- Validate a local workspace: `node skills/astermio/scripts/validate-workspace.mjs path/to/.astermio`.

## Roadmap

Reusable workspace templates are a planned capability. They will help users start with meaningful types, relations, views and example structures rather than an empty model. Templates are not yet a built-in feature.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) and [SECURITY.md](SECURITY.md). Run `npm run check` before proposing code changes. Use only synthetic examples in the public repository.

## License

[AGPL-3.0-or-later](LICENSE).

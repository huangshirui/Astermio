# Modeling guide

Astermio represents any subject, not just software. Start with the user's questions: what are the entities, how do they relate, what information describes them, and what perspectives matter?

| Concept | Use | Example |
| --- | --- | --- |
| Unit | An independently meaningful entity | Study goal, skill, course, project, component |
| Type | Classification and optional text property definitions | Goal, Skill, Resource |
| Property | Short structured text useful for comparison/filtering | Level, status, target date, owner |
| Notes | Long-form context, evidence, requirements, rationale | Learning plan, sources, Mermaid workflow |
| Relation | Directed meaningful link | requires, supports, depends_on |
| parentId | Semantic inclusion, single parent or null | Course contains modules |
| View | A perspective over the same units and relations | Goals, dependencies, resources |
| Layout | Visual placement, grouping and reference occurrences | A second appearance of one skill |

Use stable identifiers unrelated to display names; don't duplicate a unit just because it appears in multiple views. Use descriptive relation types and consistent direction. A relation named contains does not change the semantic parent. Do not force a single root; empty or multiple-root models are valid. Ensure at least one view.

Types may be implicit; explicit schemas use Text fields. Required fields must be present, and all property values must be strings (including numeric or date representations). Store narrative and detailed requirements in Markdown Notes, not enormous property strings. Preserve the distinction between absent and empty Notes. Use source links and distinguish confirmed facts from assumptions, especially for goals, projects and research. No fabricated achievements or personal details.

For learning, represent goals, skills, learning activities and resources; relations may express prerequisites or contributions. For projects, represent deliverables and dependencies. For engineering, represent components and interfaces. These are patterns, not mandatory templates.

Separate semantic objects from visual group boxes. A layout is not a new source of truth. Avoid turning every sentence into a unit. Prefer meaningful, reusable structure and a few views rather than excessive fragmentation.

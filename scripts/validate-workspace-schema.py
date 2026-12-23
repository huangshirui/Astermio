"""Validate each JSON file of the synthetic current workspace against its public file schema."""
import json
from pathlib import Path
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[1]
schema = json.loads((ROOT / "schemas/experience/github-workspace-v1.schema.json").read_text())
Draft202012Validator.check_schema(schema)
example = ROOT / "examples/learning-roadmap/.astermio"
count = 0
for path in example.rglob("*.json"):
    relative = path.relative_to(example)
    kind = {"workspace.json": "manifest", "relations.json": "relations"}.get(str(relative))
    if kind is None:
        kind = {"units": "unit", "schemas": "type", "views": "view", "layouts": "layout"}[relative.parts[0]]
    Draft202012Validator({**schema, "$ref": f"#/$defs/{kind}"}).validate(json.loads(path.read_text()))
    count += 1
print(f"Validated {count} current workspace JSON files.")

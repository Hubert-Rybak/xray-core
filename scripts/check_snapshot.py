"""Provider conformance check. Only development and CI require jsonschema."""
import json
from pathlib import Path
import sys

from jsonschema import Draft202012Validator

SCHEMA = Path(__file__).resolve().parents[1] / 'schema/snapshot-v1.schema.json'


def calls(steps):
    for step in steps:
        if 'target' in step:
            yield step['target']
        yield from calls(step.get('yes', []))
        yield from calls(step.get('no', []))


def check(snapshot):
    schema = json.loads(SCHEMA.read_text(encoding='utf-8'))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    error = next(validator.iter_errors(snapshot), None)
    if error:
        raise ValueError(f"{error.json_path}: {error.message}")
    ids = {node['id'] for node in snapshot['nodes']}
    if len(ids) != len(snapshot['nodes']):
        raise ValueError('Duplicate symbol ID')
    for node in snapshot['nodes']:
        missing = set(node['targets']) - ids
        if missing:
            raise ValueError(f"{node['id']}: missing targets {sorted(missing)}")
        expected = list(dict.fromkeys(calls(node['steps'])))
        if expected != node['targets']:
            raise ValueError(f"{node['id']}: expected targets {expected} in first-use order")


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('Usage: python3 scripts/check_snapshot.py SNAPSHOT.json [...]')
    for filename in sys.argv[1:]:
        try:
            check(json.loads(Path(filename).read_text(encoding='utf-8')))
        except (ValueError, OSError) as exc:
            sys.exit(f'{filename}: {exc}')
        print(f'{filename} conforms to Xray v1')

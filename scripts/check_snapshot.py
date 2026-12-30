"""Provider conformance check. Only development and CI require jsonschema."""

import json
from pathlib import Path
import sys

from jsonschema import Draft202012Validator

SCHEMA = Path(__file__).resolve().parents[1] / 'schema/snapshot-v1.schema.json'


def flatten(steps):
    for step in steps:
        yield step
        yield from flatten(step.get('yes', []))
        yield from flatten(step.get('no', []))


def unique(rows, *keys):
    ids = {tuple(row[k] for k in keys) for row in rows}
    if len(ids) != len(rows):
        raise ValueError(f'Duplicate {", ".join(keys)}')


def measurements(data, ids, decisions, entries):
    unique(data['symbols'], 'id')
    unique(data['edges'], 'from', 'to')
    unique(data['branches'], 'id', 'decision')
    observed = {row['id']: row['count'] for row in data['symbols']}
    if not observed.keys() <= ids:
        raise ValueError('Unknown runtime symbol')
    values = {('symbol', symbol): n for symbol, n in observed.items()}
    incoming = {}
    for edge in data['edges']:
        a, b = edge['from'], edge['to']
        if a not in observed or b not in observed:
            raise ValueError('Observed link contains a missing runtime symbol')
        incoming[b] = incoming.get(b, 0) + edge['count']
        if incoming[b] > observed[b]:
            raise ValueError('Observed links exceed the target call count')
        values['edge', a, b] = edge['count']
    for branch in data['branches']:
        key = branch['id'], branch['decision']
        if key[0] not in observed or key not in decisions:
            raise ValueError('Branch has no matching observed decision')
        if not 0 < branch['yes'] + branch['no'] <= 2**53 - 1:
            raise ValueError('Invalid observed branch total')
        for arm in ('yes', 'no'):
            values[(arm,) + key] = branch[arm]
    flows = data.get('flows', [])
    unique(flows, 'entry')
    remaining = values.copy()
    for flow in flows:
        entry = flow['entry']
        if entry not in observed or entry not in entries:
            raise ValueError('Invalid observed entry point')
        unique(flow['edges'], 'from', 'to')
        unique(flow['branches'], 'id', 'decision')
        counts = {('edge', e['from'], e['to']): e['count'] for e in flow['edges']}
        for branch in flow['branches']:
            for arm in ('yes', 'no'):
                counts[arm, branch['id'], branch['decision']] = branch[arm]
        for key, count in counts.items():
            if key not in remaining or remaining[key] < count:
                raise ValueError('Flow exceeds aggregate counts')
            remaining[key] -= count
            values[('flow', entry) + key] = count
    return values


def check(snapshot):
    schema = json.loads(SCHEMA.read_text(encoding='utf-8'))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    error = next(validator.iter_errors(snapshot), None)
    if error:
        raise ValueError(f'{error.json_path}: {error.message}')
    ids = {node['id'] for node in snapshot['nodes']}
    if len(ids) != len(snapshot['nodes']):
        raise ValueError('Duplicate symbol ID')
    if 'sourceKinds' in snapshot:
        unique(snapshot['sourceKinds'], 'label')
        if sum(kind['files'] for kind in snapshot['sourceKinds']) != snapshot['files']:
            raise ValueError('Source file totals disagree')
    unique(snapshot.get('projects', []), 'id')
    projects = {p['id'] for p in snapshot.get('projects', [])}
    for project in snapshot.get('projects', []):
        if not projects.issuperset(project['references']):
            raise ValueError(f'{project["id"]}: missing project reference')

    def check_project(item):
        if 'project' in item and item['project'] not in projects:
            raise ValueError(f'{item["project"]}: missing project')

    for registration in snapshot.get('registrations', []):
        check_project(registration)
    decisions = set()
    for node in snapshot['nodes']:
        check_project(node)
        if 'exposures' in node and not node['entry']:
            raise ValueError('Public bindings require an entry point')
        if 'group' in node and node['entry']:
            raise ValueError('Dependency groups belong to internal symbols')
        for binding in node.get('exposures', []):
            check_project(binding)
        missing = set(node['targets']) - ids
        if missing:
            raise ValueError(f'{node["id"]}: missing targets {sorted(missing)}')
        calls = []
        for step in flatten(node['steps']):
            if 'callback' in step and (step['kind'] != 'call' or 'target' not in step or 'dependency' in step):
                raise ValueError('Callback requires a call target')
            if 'dependency' in step and step['kind'] != 'call':
                raise ValueError('Dependency belongs to a call step')
            if 'decision' in step:
                key = node['id'], step['decision']
                if key in decisions or step['kind'] != 'branch':
                    raise ValueError('Duplicate or misplaced decision ID')
                decisions.add(key)
            choices = step.get('choices', [])
            unique(choices, 'target')
            if 'target' in step:
                if choices and [step['target']] != [choice['target'] for choice in choices]:
                    raise ValueError('Resolved target contradicts dispatch choices')
                calls.append(step['target'])
            for choice in choices:
                calls.append(choice['target'])
                if any(i >= len(snapshot.get('registrations', [])) for i in choice.get('registrationRefs', [])):
                    raise ValueError('Missing registration reference')
                for registration in choice.get('registrations', []):
                    check_project(registration)
        expected = list(dict.fromkeys(calls))
        if expected != node['targets']:
            raise ValueError(f'{node["id"]}: expected targets {expected} in first-use order')

    runtime = snapshot.get('runtime')
    if runtime:
        entries = {node['id'] for node in snapshot['nodes'] if node['entry']}
        totals = measurements(runtime, ids, decisions, entries)
        skipped = runtime.get('skipped', [])
        unique(skipped, 'id')
        for row in skipped:
            if row['id'] not in ids or ('symbol', row['id']) in totals:
                raise ValueError('Skipped symbol is unknown or has observations')
        cases = runtime.get('cases', [])
        unique(cases, 'label')
        if sum(case['runs'] for case in cases) > runtime['runs']:
            raise ValueError('More named runs than total runs')
        for case in cases:
            for key, count in measurements(case, ids, decisions, entries).items():
                totals[key] = totals.get(key, 0) - count
                if totals[key] < 0:
                    raise ValueError('Named cases exceed aggregate counts')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('Usage: python3 scripts/check_snapshot.py SNAPSHOT.json [...]')
    for filename in sys.argv[1:]:
        try:
            check(json.loads(Path(filename).read_text(encoding='utf-8')))
        except (ValueError, OSError) as exc:
            sys.exit(f'{filename}: {exc}')
        print(f'{filename} conforms to Xray v1')

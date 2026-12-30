"""Optional metadata stays language-neutral and separate from static impact."""

from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'scripts'))
from check_snapshot import check  # noqa: E402


def symbol(name, targets=(), entry=''):
    return dict(
        id=name,
        fingerprint='v1',
        entry=entry,
        label=name,
        owner='Demo',
        file='app.code',
        line=1,
        code='return logic()',
        parameters=[],
        project='app',
        targets=list(targets),
        steps=[dict(kind='call', text=t, line=1, target=t) for t in targets],
    )


def hits(**counts):
    return [dict(id=k, count=n) for k, n in counts.items()]


def edge(a, b):
    return {'from': a, 'to': b, 'count': 1}


def outcome(yes, no):
    return dict(id='Service', decision=40, yes=yes, no=no)


def trace(entry, child, yes):
    return dict(
        entry=entry,
        edges=[edge(entry, 'Service'), edge('Service', child)],
        branches=[outcome(yes, 1 - yes)],
    )


def snapshot():
    reg = dict(
        service='IProcessor',
        implementation='Primary',
        key='card',
        lifetime='Scoped',
        file='wiring.code',
        line=2,
        project='host',
        conditional=True,
        guard='useCard && valid',
        via='Install',
    )
    a, b = symbol('A', ['Service'], 'POST'), symbol('B', ['Service'], 'GET')
    a['project'] = b['project'] = 'host'
    service = symbol('Service', ['Primary', 'Fallback'])
    call = dict(
        kind='call',
        text='processor.run',
        line=1,
        contract='IProcessor',
        choices=[
            dict(target='Primary', binding='keyed registration', registrations=[reg]),
            dict(target='Fallback', binding='possible implementation'),
        ],
    )
    service['steps'] = [
        dict(
            kind='branch',
            text='allowed',
            expr=dict(literal=True, value=True),
            line=1,
            decision=40,
            yes=[call],
            no=[],
        )
    ]
    x, y = trace('A', 'Primary', 1), trace('B', 'Callback', 0)
    data = dict(
        version=1,
        name='Example',
        files=2,
        warnings=[],
        registrations=[reg],
        projects=[
            dict(id='app', name='Application', files=1, references=[]),
            dict(id='host', name='Host', files=1, references=['app']),
        ],
        nodes=[a, b, service, symbol('Primary'), symbol('Fallback'), symbol('Callback')],
    )
    data['runtime'] = dict(
        runs=2,
        skipped=[dict(id='Fallback', reason='Iterator body')],
        symbols=hits(A=1, B=1, Service=2, Primary=1, Callback=1),
        edges=x['edges'] + y['edges'],
        branches=[outcome(1, 1)],
        flows=[x, y],
        cases=[
            dict(
                label='Approved',
                runs=1,
                symbols=hits(A=1, Service=1, Primary=1),
                edges=x['edges'],
                branches=x['branches'],
                flows=[x],
            ),
            dict(
                label='Declined <script>',
                runs=1,
                symbols=hits(B=1, Service=1, Callback=1),
                edges=y['edges'],
                branches=y['branches'],
                flows=[y],
            ),
        ],
    )
    return data


head = snapshot()
check(head)

for change in [
    lambda d: d['runtime']['skipped'][0].update(id='Service'),
    lambda d: d['projects'].append(d['projects'][0]),
    lambda d: d['runtime']['flows'][0].update(entry='Service'),
    lambda d: d['runtime']['branches'][0].update(decision=999),
    lambda d: d['runtime']['cases'][1].update(label='Approved'),
    lambda d: d['runtime']['cases'][1]['symbols'][0].update(count=3),
    lambda d: d['runtime']['edges'][0].update(count=0),
    lambda d: d['nodes'][2]['steps'][0]['yes'][0].update(target='Primary'),
    lambda d: d['nodes'][2]['steps'][0]['yes'][0]['choices'][0].update(registrationRefs=[0]),
    lambda d: d['nodes'][2]['steps'][0]['yes'][0]['choices'][1].update(registrationRefs=[2]),
]:
    bad = deepcopy(head)
    change(bad)
    try:
        check(bad)
    except ValueError:
        pass
    else:
        raise AssertionError('Malformed metadata passed validation')

with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
    d = Path(work)
    current, old, out = d / 'current.json', d / 'old.json', d / 'map.html'
    current.write_text(json.dumps(head))

    def render(base):
        old.write_text(json.dumps(base))
        subprocess.run([root / 'build/xray', 'render', current, out, old], check=True)

    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p = b.new_page(viewport=dict(width=1440, height=900))
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(5000)
    base = snapshot()
    del base['runtime']
    render(base)
    p.set_content(out.read_text())
    assert not any(json.loads(p.text_content('#data'))['delta'].values())
    # Only B entered the callback. A used the same service in another case.
    # Test observations supplied on either side of the change.
    base['nodes'][5].update(fingerprint='old callback', code='old()')
    for in_base in [False, True]:
        if in_base:
            base['runtime'] = head.pop('runtime')
            current.write_text(json.dumps(head))
        render(base)
        p.goto('about:blank')
        p.set_content(out.read_text())
        delta = json.loads(p.text_content('#data'))['delta']
        assert not delta['impacted'] and delta['observed'] == ['B', 'Service'], delta
        p.locator('[data-action="diff"]').click()
        assert 'Observed callers' in p.inner_text('#tree')
        p.locator('#tree [data-action="open:1"]').click()
        assert 'Declined <script>' in p.inner_text('#diff')
        assert ('Base ·' if in_base else 'Current ·') in p.inner_text('#diff')
        assert 'Demo.Service' in p.inner_text('.chain')
        if not in_base:
            p.select_option('#test-case', '1')
            assert 'No recorded path' in p.inner_text('#diff')
            p.select_option('#test-case', '2')
            assert 'Demo.Callback' in p.inner_text('.chain')
    head['runtime'] = base.pop('runtime')
    # The current provider uses shared registration references. The base
    # still has a v1 inline registration with a different lifetime.
    primary = head['nodes'][2]['steps'][0]['yes'][0]['choices'][0]
    del primary['registrations']
    primary['registrationRefs'] = [0]
    check(head)
    current.write_text(json.dumps(head))
    base['registrations'][0]['lifetime'] = 'Transient'
    base['nodes'][2]['fingerprint'] = 'changed binding'
    render(base)
    p.goto('about:blank')
    p.evaluate("location.hash='runtime'")
    p.set_content(out.read_text())

    def action(name):
        p.locator(f'[data-action="{name}"]').first.click()

    def tree():
        return p.inner_text('.run-tree')

    data = json.loads(p.text_content('#data'))
    assert set(data['delta']['impacted']) == {'A', 'B'}
    assert set(data['delta']['changed']) == {'Service', 'Callback'}
    assert 'Primary' in tree() and 'Callback' not in tree()
    action('inspect:2')
    assert 'Yes · 1' in p.inner_text('#right') and 'No · 0' in p.inner_text('#right')
    p.locator('#tree [data-action="open:1"]').click()
    assert 'Callback' in tree() and 'Primary' not in tree() and 'runtime only' in tree().lower(), (
        tree()
    )
    action('inspect:2')
    assert 'Yes · 0' in p.inner_text('#right') and 'No · 1' in p.inner_text('#right')
    action('code:2')
    assert p.inner_text('#crumbs button') == 'B'
    assert '0 yes / 1 no' in p.inner_text('#world')
    action('crumb:0')
    action('runtime')
    p.select_option('#test-case', '1')
    assert 'No hits' in tree() and 'Callback' not in tree()
    p.select_option('#test-case', '2')
    assert 'Callback' in tree() and 'Primary' not in tree()
    assert '<script>' in p.locator('#test-case option').last.text_content()
    p.select_option('#test-case', '0')
    p.locator('#tree [data-action="open:4"]').click()
    assert 'No probe' in tree() and 'Iterator body' in p.inner_text('#right')
    action('overview')
    action('lens:projects')
    p.locator('.neighbor', has_text='Host').click()
    assert '2 source links' in p.inner_text('#right') and '2 observed calls' in p.inner_text(
        '#right'
    )
    assert 'POST A' in p.inner_text('#right') and 'GET B' in p.inner_text('#right')
    p.locator('.architecture-row', has_text='Host').click()
    assert 'Application' in p.inner_text('#right')
    action('lens:services')
    assert 'Service' in p.inner_text('#right') and 'useCard && valid' in p.inner_text('#right')
    p.fill('#search', 'no match')
    assert 'No matches' in p.inner_text('#diff')
    p.press('#search', 'Escape')
    assert p.locator('.architecture-row').count() == 1
    p.locator('#right .item', has_text='Service').click()
    p.locator('.node', has_text='possible targets').locator('.pick').click()
    assert p.locator('.choice').count() == 2
    assert 'Scoped' in p.inner_text('.registration')
    assert 'card' in p.inner_text('.registration')
    p.click('#scenario')
    action('simulate')
    assert 'multiple possible targets' in p.inner_text('#right')
    action('diff')
    assert 'Source unchanged' in p.inner_text('#diff')
    assert 'Transient' in p.locator('.wiring').first.inner_text()
    assert 'Scoped' in p.locator('.wiring').last.inner_text()
    p.locator('#tree .item', has_text='Callback').click()
    assert 'GET B' in p.inner_text('#diff') and 'runtime only' in p.inner_text('#diff').lower()
    assert 'POST A' not in p.inner_text('#diff')
    action('observed:1')
    assert 'Callback' in tree()
    for width in [1150, 995, 760, 420, 375, 320]:
        p.set_viewport_size(dict(width=width, height=760))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert p.evaluate('document.querySelector("header").scrollWidth <= innerWidth'), width
    assert not errors, errors
    b.close()
print(
    'Projects, registrations, identity validation, observed flows, named cases and PR impact checks passed'
)

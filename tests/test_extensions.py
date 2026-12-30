"""Provider-neutral entry aliases, dependencies, and scenario decisions."""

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


def node(name, targets=(), entry='', parameters=None, steps=None, **extra):
    return dict(
        id=name,
        label=name,
        owner='Demo',
        file='app.code',
        line=1,
        code='logic',
        fingerprint='a',
        targets=list(targets),
        parameters=parameters or [],
        steps=steps or [],
        entry=entry,
        **extra,
    )


def call(name, **extra):
    return dict(kind='call', text=name, line=1, **extra)


def origin(name, **extra):
    return dict(implementation=name, via='Routing.Pick', file='app.code', line=3, **extra)


def choose(name, *sites):
    return dict(
        target=name, binding='candidate', origins=list(sites), args=dict(total=dict(path='amount'))
    )


binding = dict(
    name='Retrieve',
    implementation='Preview',
    contract='IEntry',
    declaredBy='IBase',
    registrationFile='app.code',
    registrationLine=9,
    file='app.code',
    line=2,
    address='/search',
    action='</script><script>window.injected=true</script>',
)
alternate = binding | dict(implementation='Released', name='Fetch', address='/public')
urgent = dict(path='rush')
base = dict(
    version=1,
    files=2,
    name='Demo',
    provider='demo',
    warnings=[],
    sourceKinds=[dict(label='App', files=1), dict(label='Data', files=1)],
    nodes=[
        node(
            'Lookup',
            ['work'],
            entry='RPC',
            entryGroup='Operations',
            exposures=[binding, alternate],
            parameters=[dict(name='rush', type='bit'), dict(name='amount', type='numeric')],
            steps=[
                call(
                    'work',
                    target='work',
                    args={},
                    callback=dict(
                        via='Monitor.Wrap',
                        parameter='body',
                        file='app.code',
                        line=9,
                        captures=True,
                        conditional=True,
                        guard='enabled',
                        when=dict(path='enabled'),
                    ),
                )
            ],
        ),
        node(
            'work',
            ['quick', 'regular'],
            steps=[
                call(
                    'Run',
                    contract='IWork',
                    choices=[
                        choose(
                            'quick',
                            origin('Express', when=urgent, site='fast', components=['Primary']),
                        ),
                        choose('regular', origin('Regular', when=dict(op='!', right=urgent))),
                    ],
                )
            ],
        ),
        node(
            'quick',
            ['addon', 'other'],
            steps=[
                call(
                    'Check',
                    contract='IHook',
                    choices=[
                        choose('addon', origin('Primary', parent='fast', site='check')),
                        choose('other', origin('Partner', parent='slow', site='defer')),
                    ],
                )
            ],
        ),
        node('regular', ['data'], steps=[call('Store', dependency='Data write', target='data')]),
        node('addon'),
        node('other'),
        node('data', group='Queries'),
        node('test:demo/1', entry='TEST', entryGroup='Tests'),
        node('background', entry='JOB', entryGroup='Jobs'),
        node(
            'Manual',
            ['quick'],
            entry='POST',
            steps=[
                call(
                    'run',
                    target='quick',
                    choices=[
                        choose(
                            'quick',
                            origin('Express', site='fast', components=['Primary']),
                            origin('Express', site='slow', components=['Partner']),
                        )
                    ],
                )
            ],
        ),
    ],
)
base['nodes'][6]['file'] = 'data.query'
base['nodes'][2]['steps'].insert(
    0,
    dict(
        kind='branch',
        text='over the limit',
        line=1,
        expr=dict(op='>', left=dict(path='total'), right=dict(literal=True, value=2)),
        yes=[],
        no=[],
    ),
)
check(base)
for mutate in [
    lambda d: d.update(files=3),
    lambda d: d['nodes'][0].update(entry=''),
    lambda d: d['nodes'][0].update(group='Private'),
    lambda d: d['nodes'][0]['exposures'][0].pop('registrationLine'),
    lambda d: d['nodes'][0]['exposures'][1].update(project='absent'),
    lambda d: d['nodes'][0]['steps'][0].update(dependency='metadata'),
    lambda d: d['nodes'][1]['steps'][0]['choices'][0]['origins'][0].update(when=dict(eval='x()')),
]:
    bad = deepcopy(base)
    mutate(bad)
    try:
        check(bad)
    except ValueError:
        pass
    else:
        raise AssertionError('Invalid metadata passed validation')

with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
    d = Path(work)
    current, old, out = d / 'current.json', d / 'old.json', d / 'map.html'
    current.write_text(json.dumps(base))
    previous = deepcopy(base)
    previous['nodes'][0]['exposures'][0]['address'] = '/v1'
    previous['nodes'][0]['fingerprint'] = 'old'
    previous['nodes'][6]['fingerprint'] = 'old'
    old.write_text(json.dumps(previous))
    subprocess.run([root / 'build/xray', 'render', current, out, old], check=True)
    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p = b.new_page(viewport=dict(width=1440, height=900))
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(5000)
    p.set_content(out.read_text())

    def action(name):
        p.locator(f'[data-action="{name}"]').first.click()

    def scenario(data):
        p.fill('#input', json.dumps(data))
        action('simulate')
        return p.inner_text('#right')

    def visited():
        return p.evaluate('Array.from(scenario.visits.keys())')

    assert set(p.evaluate('delta.impacted')) == {'work', 'regular'}
    action('overview')
    action('lens:entries')
    assert p.locator('.catalog-row').count() == 4
    action('catalog-tests')
    assert p.locator('.catalog-row').count() == 5
    action('catalog-tests')
    assert p.locator('.catalog-row').count() == 4
    p.select_option('[data-catalog=group]', 'Operations')
    assert p.locator('.catalog-row').count() == 2
    p.fill('#search', 'Released.Fetch')
    assert p.locator('.catalog-row').count() == 1
    p.locator('.catalog-row').click()
    assert p.locator('.binding').count() == 2 and 'IBase' in p.inner_text('#right')
    assert '<script>' in p.inner_text('#right') and not p.evaluate('window.injected')
    p.click('#scenario')
    assert 'over the limit' in scenario(dict(rush=True, enabled=True, amount=3))
    assert visited() == ['Lookup', 'work', 'quick', 'addon']
    assert p.evaluate("scenario.log.some(r=>r[1]==='over the limit' && r[2]==='yes')")
    assert (
        'constructor argument' in p.inner_text('#right')
        and 'assumed' in p.inner_text('#right').lower()
    ), p.inner_text('#right')
    assert 'dependency only' in scenario(dict(rush=False, enabled=True))
    assert visited() == ['Lookup', 'work', 'regular']
    scenario(dict(enabled=False))
    assert visited() == ['Lookup']
    assert 'multiple possible targets' in scenario(dict(enabled=True))
    p.locator('[data-dispatch]').first.select_option('3')
    assert (
        visited() == ['Lookup', 'work', 'regular'] and 'assumed' in p.inner_text('#right').lower()
    )
    action('clear')
    assert 'multiple possible targets' in scenario(dict(enabled=True))
    action('diff')
    assert 'Service binding changes' in p.inner_text('#diff') and '/v1' in p.inner_text('#diff')
    action('overview')
    action('lens:dependencies')
    p.locator('.catalog-row').click()
    assert p.locator('#scenario').is_disabled()
    p.fill('#search', 'Manual')
    p.locator('#tree .item').click()
    p.click('#scenario')
    assert 'multiple possible targets' in scenario(dict(amount=5))
    p.select_option('[data-site]', '0')
    assert visited() == ['Manual', 'quick', 'addon']
    p.select_option('[data-site]', '1')
    assert visited() == ['Manual', 'quick', 'other']
    action('drill:2')
    assert 'Assumed' in p.inner_text('#world')
    assert p.locator('#world [data-action="drill:5"]').count() == 1
    p.click('#scenario')
    p.select_option('[data-site]', '')
    assert visited() == ['Manual', 'quick']
    p.set_viewport_size(dict(width=390, height=844))
    action('overview')
    action('lens:entries')
    action('catalog-reset')
    p.click('#menu')
    p.fill('#search', 'public')
    p.click('#closeExplorer')
    assert p.locator('#left').is_hidden() and p.locator('.catalog-row').count() == 1
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.evaluate("location.hash='changes=data'")
    p.wait_for_function("() => mode==='diff' && active().id==='data'")
    p.evaluate("location.hash='symbol=test%3Ademo%2F1'")
    p.wait_for_function("() => mode==='map' && active().id==='test:demo/1'")
    p.evaluate("location.hash='dependencies'")
    p.wait_for_function("() => mode==='overview' && lens==='dependencies'")
    p.evaluate("location.hash='symbol=%invalid'")
    assert p.locator('.catalog-row').count() == 1
    assert not p.evaluate('window.injected')
    assert not errors, errors
    b.close()
print('Entry aliases, source dependencies, callback guards, dispatch and mobile navigation passed')

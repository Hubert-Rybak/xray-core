"""Browser and CLI checks with a tiny stand-in language plugin."""
import json
import os
from pathlib import Path
import tempfile
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
cli = root/'build/xray'

def snapshot(threshold):
    condition = f'value < {threshold}'
    return dict(version=1, name='Demo', files=1, warnings=[], nodes=[
        dict(id='handler', fingerprint='a', entry='POST', label='/order', owner='Store', file='Store.cs',
             line=4, code='return Pay(value);', parameters=[dict(name='value', type='int')],
             targets=['pay'], steps=[dict(kind='call', text='Pay', line=4, target='pay',
             binding='symbol', args=dict(value=dict(path='value')))]),
        dict(id='pay', fingerprint=str(threshold), entry='', label='Pay', owner='Billing', file='Store.cs',
             line=7, code=f'if ({condition}) return false;\nreturn true; // </script><script>window.injected=true</script>',
             parameters=[dict(name='value', type='int')], targets=[],
             steps=[dict(kind='branch', text=condition, line=7,
                         expr=dict(op='<', left=dict(path='value'), right=dict(literal=True, value=threshold)),
                         yes=[dict(kind='return', text='false', line=7)], no=[]),
                    dict(kind='return', text='true', line=8)])])

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    d = Path(tmp)
    head, base, out = d/'head.json', d/'base.json', d/'report.html'
    head.write_text(json.dumps(snapshot(10)))
    base.write_text(json.dumps(snapshot(5)))
    subprocess.run([cli, 'render', head, out, base], check=True)
    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p = b.new_page(viewport=dict(width=1400, height=900))
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(3000)
    # No server or file:// permission is required for this self-contained HTML.
    p.set_content(out.read_text())
    # Both header sizes and the tab icon must work away from the build directory.
    mark = p.locator('.brand img')
    icon = p.locator('link[rel="icon"]').get_attribute('href')
    assert icon.startswith('data:image/svg+xml;base64,')
    mark.evaluate('img => img.decode()')
    wordmark = mark.evaluate('img => img.currentSrc')
    assert wordmark.startswith('data:image/svg+xml;base64,') and wordmark != icon
    def action(name):
        p.locator(f'[data-action="{name}"]').first.click()
    assert not p.evaluate('window.injected')
    assert p.locator('#tree .item').count() >= 1
    action('overview')
    assert p.locator('[data-group-id]').count() == 2
    action('group:1')
    assert '/order' in p.inner_text('#right')
    action('map')
    action('drill:1')
    assert 'Billing.Pay' in p.inner_text('#crumbs')
    # The early return must not feed the later return.
    assert p.locator('.edges > path').count() == 4
    action('pick:1')
    action('source')
    assert 'value < 10' in p.inner_text('.focus')
    assert '</script>' in p.inner_text('pre')
    action('crumb:0')
    p.click('#scenario')
    for value, verdict in [('{','JSON'),('{"value":6}', 'Yes'),('{"value":15}', 'No'),('{}','Unknown')]:
        p.fill('#input', value)
        action('simulate')
        assert verdict.lower() in p.inner_text('#right').lower(), p.inner_text('#right')
        if '6' in value:
            assert 'no' in p.locator('.contrast').first.inner_text().lower()
            assert 'yes' in p.locator('.contrast').last.inner_text().lower()
    action('diff')
    assert 'Impacted' in p.inner_text('#tree')
    p.locator('#tree .item', has_text='Billing.Pay').click()
    assert 'value < 5' in p.inner_text('.del') and 'value < 10' in p.inner_text('.add')
    assert '/order' in p.inner_text('#right')
    action('view')
    action('out')
    action('fit')
    p.fill('#search', 'missing')
    assert 'No matching' in p.inner_text('#tree')
    p.fill('#search', 'order')
    assert '/order' in p.inner_text('#tree')
    p.set_viewport_size(dict(width=375,height=750))
    # A pending resize must ignore a detached canvas when a report is replaced.
    p.set_content('<html></html>')
    p.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
    assert not errors, errors
    p.goto('about:blank')
    p.set_content(out.read_text())
    mark.evaluate('img => img.decode()')
    assert mark.evaluate('img => img.currentSrc') == icon
    action('overview')
    assert p.locator('#right').is_hidden()
    p.click('#menu')
    assert p.locator('#tree').is_visible()
    p.locator('#tree .item').first.click()
    assert p.locator('#tree').is_hidden()
    assert not errors, errors
    # Empty, added-only, removed-only and identical snapshots are all useful results.
    blank = d/'empty.json'
    blank.write_text(json.dumps(dict(snapshot(1),nodes=[])))
    p.set_viewport_size(dict(width=1400,height=900))
    for new, old, expected in [(blank,head,'Removed'),(head,blank,'Added'),(head,head,'No logic changes')]:
        subprocess.run([cli,'render',new,out,old],check=True)
        p.goto('about:blank')
        p.set_content(out.read_text())
        action('diff')
        assert expected in p.inner_text('#tree')
        action('map')
        assert not errors, errors
    # Invalid graph input must never replace a previously successful report.
    valid = out.read_bytes()
    head.write_text('{"version":3,"nodes":[]}')
    assert subprocess.run([cli,'render',head,out]).returncode != 0
    assert out.read_bytes() == valid
    b.close()
print('Viewer and CLI checks passed')

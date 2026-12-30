"""Prove the CLI and the viewer work without either .NET or a C# checkout."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
example = root/'examples/providers/python'
cli = root/'build/xray'

with TemporaryDirectory(prefix='Xray providers ') as tmp:
    work = Path(tmp)
    directory = work/'trusted tools'
    directory.mkdir()
    source = work/'app'
    shutil.copytree(example/'sample', source)
    base = work/'base'
    shutil.copytree(source, base)
    code = base/'shipping.py'
    code.write_text(code.read_text().replace('>= 50', '>= 75'))
    # Scanning must neither import the analyzed file nor run a provider from it.
    with (source/'shipping.py').open('a') as f:
        f.write('\nraise RuntimeError("source execution")\n')
    rogue = source/'xray-provider-python'
    rogue.write_text('#!/bin/sh\nexit 99\n')
    rogue.chmod(0o755)
    snapshot = work/'snapshot.json'
    report = work/'map.html'
    clean = {k:v for k,v in os.environ.items() if not k.startswith('XRAY_')}
    clean['XRAY_PROVIDER_DIR'] = str(directory)

    def invoke(*args, expected=0, **env):
        result = subprocess.run([cli, *args], cwd=source, capture_output=True,
                                env=clean | env, text=True)
        assert result.returncode == expected, (args, result.stderr, result.returncode)
        return result

    assert not invoke('providers').stdout
    assert 'No providers' in invoke('scan',source,snapshot,expected=2).stderr
    executable = example/'xray-provider-python'
    invoke('scan','--provider',executable,source,snapshot)
    data = json.loads(snapshot.read_text())
    assert data['provider'] == 'python'
    assert data['nodes'][0]['entryGroup'] == 'Commands'
    subprocess.run(['python3',root/'scripts/check_snapshot.py',snapshot],check=True)
    invoke('map',source,report,XRAY_PLUGIN=str(executable))
    assert report.exists()
    subprocess.run([example/'build.sh', directory],check=True)
    assert invoke('providers').stdout.strip() == 'python'
    invoke('scan',source,snapshot)
    assert json.loads(snapshot.read_text()) == data

    broken = directory/'xray-provider-broken'
    broken.write_text('#!/bin/sh\nexit 17\n')
    broken.chmod(0o755)
    assert sorted(invoke('providers').stdout.split()) == ['broken','python']
    assert 'Multiple providers' in invoke('scan',source,snapshot,expected=2).stderr
    invoke('scan','--provider','missing',source,snapshot,expected=2)
    invoke('scan','--provider','broken',source,snapshot,expected=17)
    assert json.loads(snapshot.read_text()) == data
    invoke('scan',source,snapshot,XRAY_PROVIDER='python',XRAY_PLUGIN=str(broken))
    invoke('--provider','python','map',source,report,base,XRAY_PROVIDER='broken')
    before = report.read_bytes()
    broken.write_text('#!/bin/sh\nprintf \'{"version":99,"nodes":[]}\' > "$2"\n')
    assert subprocess.run([cli,'scan','--provider',broken,source,snapshot],
                          capture_output=True).returncode != 0
    assert json.loads(snapshot.read_text()) == data

    other = work/'other.json'
    other.write_text(json.dumps(dict(data,provider='other')))
    assert 'different providers' in invoke('render',snapshot,report,other,expected=2).stderr
    assert report.read_bytes() == before
    shutil.rmtree(directory)
    invoke('render',snapshot,work/'offline.html')
    other.write_text(json.dumps(dict(data,nodes=[dict(data['nodes'][0],targets=['missing'])])))
    assert subprocess.run(['python3',root/'scripts/check_snapshot.py',other],
                          capture_output=True).returncode != 0

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        page = browser.new_page(viewport=dict(width=1400,height=900))
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(report.read_text())
        assert 'Commands' in page.inner_text('#tree')
        assert 'API endpoints' not in page.inner_text('#tree')
        page.click('#info')
        assert 'python' in page.inner_text('#about')
        page.click('[data-action=dismiss]')
        page.click('#scenario')
        assert json.loads(page.input_value('#input')) == {'total':1}
        page.fill('#input', '{"total":60}')
        page.click('[data-action=simulate]')
        assert 'No' in page.locator('.contrast').first.inner_text()
        assert 'Yes' in page.locator('.contrast').last.inner_text()
        page.click('[data-action=diff]')
        assert 'shipping_rate' in page.inner_text('.chain')
        assert not errors, errors
        browser.close()
print('Provider contract, isolation, selection and Python browser tests passed')

"""Exercise the actual Roslyn → Blood → browser pipeline."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
cli = root/'build/xray'
subprocess.run([root/'examples/demo.sh'], check=True)
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    page = browser.new_page(viewport=dict(width=1440,height=900))
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_content((root/'reports/storefront.html').read_text())
    def action(name):
        page.locator(f'[data-action="{name}"]').first.click()
    data = json.loads(page.locator('#data').text_content())
    assert len(data['head']['nodes']) == 12
    assert len(data['delta']['impacted']) == len(data['delta']['changed']) == 2
    action('overview')
    assert page.locator('[data-group-id]').count() == 9
    action('map')
    page.click('#scenario')
    action('simulate')
    assert 'ApplyDiscount' in page.locator('.contrast').first.inner_text()
    assert 'No' in page.locator('.contrast').first.inner_text()
    assert 'Yes' in page.locator('.contrast').last.inner_text()
    page.fill('#input', '{"order":{"Quantity":0}}')
    action('simulate')
    assert 'BadRequest' in page.inner_text('#right')
    assert page.locator('.node.dim').count() >= 3
    action('diff')
    page.locator('#tree .item', has_text='/api/orders/quote').click()
    assert 'Pricing.ApplyDiscount' in page.inner_text('.chain')
    page.locator('.chain button').last.click()
    assert '150' in page.inner_text('.rules') and '100' in page.inner_text('.rules')
    assert 'Checkout Click' in page.inner_text('#right')
    # No project file, no restore, intentional call cycle, switch and method result.
    source = Path(tmp)
    (source/'Program.cs').write_text("""
        class Business {
            [HttpPost("/pay")]
            public int Pay(int n) { if (Valid(n)) return Choose(n); return -1; }
            bool Valid(int n) => n > 0;
            int Choose(int n) => n switch { 1 => 42, _ => 99 };
            void Cycle() => Cycle();
        }
    """)
    report = source/'report.html'
    subprocess.run([cli, 'map', '--provider', 'csharp', source, report], check=True)
    page.goto('about:blank')
    page.set_content(report.read_text())
    assert page.locator('[data-action=diff]').count() == 0
    page.click('#scenario')
    page.fill('#input','{"n":1}')
    action('simulate')
    assert '42' in page.inner_text('#right')
    assert page.locator('.result .status.changed').count() == 0
    assert not errors, errors
    browser.close()
print('End-to-end C# demo checks passed')

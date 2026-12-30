"""Bundle only trusted viewer assets. Blood injects the graph at report time."""
from base64 import b64encode
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
viewer = root / 'viewer'


def inline_svg(filename):
    svg = (root / 'docs' / filename).read_bytes()
    return 'data:image/svg+xml;base64,' + b64encode(svg).decode('ascii')


shell = (viewer / 'shell.html').read_text()
scripts = '\n'.join((viewer / (name + '.js')).read_text()
                    for name in ['app', 'flow', 'overview', 'evidence', 'architecture', 'catalog', 'details', 'impact', 'dispatch', 'scenario', 'events'])
Path(sys.argv[1]).write_text(shell.replace('<!--XRAY_ICON-->', inline_svg('xray.svg'))
                             .replace('<!--XRAY_WORDMARK-->', inline_svg('xray-on-dark.svg'))
                             .replace('/*XRAY_CSS*/', (viewer / 'style.css').read_text())
                             .replace('/*XRAY_JS*/', scripts))

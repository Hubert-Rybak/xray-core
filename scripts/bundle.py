"""Bundle only trusted viewer assets. Blood injects the graph at report time."""
from pathlib import Path
import sys

viewer = Path(__file__).resolve().parents[1] / 'viewer'
shell = (viewer / 'shell.html').read_text()
scripts = '\n'.join((viewer / (name + '.js')).read_text()
                    for name in ['app', 'flow', 'overview', 'evidence', 'architecture', 'details', 'scenario', 'events'])
Path(sys.argv[1]).write_text(shell.replace('/*XRAY_CSS*/', (viewer / 'style.css').read_text())
                             .replace('/*XRAY_JS*/', scripts))

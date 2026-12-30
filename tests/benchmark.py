"""Repeatable local throughput check, including CLI startup and file I/O."""
import json
from pathlib import Path
from statistics import median
import subprocess
import sys
import tempfile
from time import perf_counter

files = int(sys.argv[1]) if len(sys.argv)>1 else 100
repeats = int(sys.argv[2]) if len(sys.argv)>2 else 3
cli = Path(__file__).resolve().parents[1]/'build/xray'

def measure(*args):
    timings = []
    for _ in range(repeats):
        start = perf_counter()
        subprocess.run([cli,*args], check=True, stdout=subprocess.DEVNULL)
        timings.append(perf_counter()-start)
    return median(timings)

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)
    for i in range(files):
        lines = [f'public class Part{i} {{']
        for j in range(50):
            k = 50*i+j
            call = f'Part{(k-1)//50}.Step{k-1}(value - 1)' if k else 'value'
            lines.append(f'  public static int Step{k}(int value) {{ if (value <= 0) return 0; return {call}; }}')
        (path/f'Part{i}.cs').write_text('\n'.join(lines+['}']))
    head,base,out = path/'head.json', path/'base.json', path/'report.html'
    scan = measure('scan','--provider','csharp',path,head)
    graph = json.loads(head.read_text())
    assert len(graph['nodes'])==files*50
    assert sum(len(n['targets']) for n in graph['nodes'])==files*50-1
    render = measure('render',head,out)
    graph['nodes'][0]['fingerprint']='changed'
    base.write_text(json.dumps(graph))
    diff = measure('render',head,out,base)
    data = json.loads(out.read_text().split('id="data">',1)[1].split('</script>',1)[0])
    assert len(data['delta']['impacted'])==files*50-1
    print(f'{files} files, {files*50} methods, median of {repeats}: scan {scan:.3f}s, render {render:.3f}s, diff {diff:.3f}s')

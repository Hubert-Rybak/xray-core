// Lay out structured decisions in lanes. A return or throw ends its own
// lane and never connects to subsequent statements in the parent block.
const H = 62,
  gap = 36;
let zoom = 1,
  tx = 0,
  ty = 0,
  box,
  steps = [],
  drag,
  moved = false;
const canvas = $('canvas'),
  world = $('world');
function transform() {
  world.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + zoom + ')';
  $('zoom').children[1].textContent = Math.round(zoom * 100) + '%';
}
function scaleTo(z, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  z = Math.max(0.12, Math.min(2, z));
  tx = x - ((x - tx) * z) / zoom;
  ty = y - ((y - ty) * z) / zoom;
  zoom = z;
  transform();
}
function fit(initial = false) {
  if (!box || !canvas.isConnected || canvas.hidden) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const max = Math.min((w - 46) / box.w, (h - 86) / box.h, 1);
  zoom = Math.max(initial ? 0.72 : 0.12, max);
  if (initial && box.w * zoom > w - 12) zoom = Math.max(0.38, Math.min(zoom, (w - 20) / box.w));
  tx = w / 2 - (box.x + box.w / 2) * zoom;
  if (box.w * zoom > w) tx = w / 2;
  ty = Math.max(26, (h - 42 - box.h * zoom) / 2);
  transform();
}
new ResizeObserver(() => fit(true)).observe(canvas);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const r = canvas.getBoundingClientRect();
      scaleTo(zoom * Math.exp(-e.deltaY * 0.004), e.clientX - r.left, e.clientY - r.top);
    } else {
      tx -= e.deltaX;
      ty -= e.deltaY;
      transform();
    }
  },
  { passive: false },
);
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  moved = false;
  drag = { x: e.clientX, y: e.clientY, tx, ty };
};
canvas.onpointermove = (e) => {
  if (!drag || !e.buttons) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
  moved = true;
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
  tx = drag.tx + dx;
  ty = drag.ty + dy;
  transform();
};
canvas.onpointerup = canvas.onpointercancel = () => {
  drag = null;
  canvas.classList.remove('dragging');
};
canvas.addEventListener(
  'click',
  (e) => {
    if (moved) e.stopPropagation();
  },
  true,
);
function clean(list) {
  // A direct external call is already readable in the return/assignment.
  return list.filter((s, i) => {
    const next = list[i + 1];
    return !(
      s.kind === 'call' &&
      !s.target &&
      !s.dependency &&
      !s.choices?.length &&
      next &&
      ['branch', 'assign', 'return', 'throw'].includes(next.kind) &&
      next.text.includes(s.text + '(')
    );
  });
}
function prepare(list) {
  let width = 1;
  const items = [];
  for (const s of clean(list)) {
    const row = { s };
    items.push(row);
    if (s.kind === 'branch') {
      row.yes = prepare(s.yes);
      row.no = prepare(s.no);
      width = Math.max(width, row.yes.width + row.no.width);
    }
    if (['return', 'throw'].includes(s.kind)) break;
  }
  return { width, items };
}
function displayTarget(s) {
  return current.nodes.get(s?.target || scenario?.chosenCalls.get(s)?.target);
}
function describe(s, n) {
  const target = displayTarget(s);
  switch (s.kind) {
    case 'entry':
      return [
        n.exposures?.length ? n.entry + ' ' + n.exposures[0].name : n.entry ? full(n) : n.label,
        n.owner + (symbolName(n) !== n.label ? ' · ' + symbolName(n) : ''),
      ];
    case 'branch': {
      const data = branchCounts.get(n.id)?.get(s.decision);
      return [s.text, data ? 'Observed · ' + data.yes + ' yes / ' + data.no + ' no' : 'Condition'];
    }
    case 'return':
      return [s.text === 'return' ? 'Return' : s.text, 'Return'];
    case 'throw':
      return [s.text, 'Exception'];
    case 'opaque':
      const options = (s.yes || []).flatMap(stepChoices);
      return [s.text, options.length ? options.length + ' possible targets' : 'Inspect source'];
    case 'assign':
      return [s.text, 'Assignment'];
    default:
      if (scenario?.chosenCalls.get(s))
        return [
          target.label,
          (scenario.chosenCalls.get(s).assumed ? 'Assumed' : 'Factory') + ' · ' + target.owner,
        ];
      if (s.callback)
        return [
          target ? target.label : s.text,
          (s.callback.conditional ? 'Possible callback' : 'Callback') + ' · ' + s.callback.via,
        ];
      if (s.dependency)
        return [s.text, s.choices?.length > 1 ? one(s.choices.length, 'definition') : s.dependency];
      if (s.choices?.length > 1) return [s.text, s.choices.length + ' possible targets'];
      const calls = seenCalls(n.id, s.target);
      if (target && calls) return [target.label, target.owner + ' · ' + calls + '× observed'];
      return [
        target?.label || s.text,
        target ? target.owner + (s.binding !== 'symbol' ? ' · inferred' : '') : 'External or unresolved',
      ];
  }
}
function drawFlow(n) {
  box = null;
  steps = [];
  world.innerHTML = '';
  if (!n) {
    world.innerHTML = empty('No symbols found');
    return;
  }
  const layout = prepare(n.steps);
  const W = layout.width === 1 ? Math.max(244, Math.min(370, canvas.clientWidth - 52)) : 244;
  const pitch = W + 36;
  const points = [],
    lines = [],
    labels = [],
    bounds = [];
  function edge(from, x, y, partial = false) {
    if (!from) return;
    const mid = from.turn ?? (from.y + y) / 2;
    const d =
      from.x === x
        ? `M${x} ${from.y} V${y}`
        : `M${from.x} ${from.y} V${mid - 9} Q${from.x} ${mid} ${from.x + Math.sign(x - from.x) * 9} ${mid} H${x - Math.sign(x - from.x) * 9} Q${x} ${mid} ${x} ${mid + 9} V${y}`;
    lines.push(
      `<path d="${d}" stroke="${from.color || '#91a4c1'}" fill="none" stroke-width="1.7" marker-end="${partial ? 'none' : 'url(#arr)'}"/>`,
    );
    if (from.label) bounds.push(x - 22, x + 22);
    if (from.label)
      labels.push(`<span class="edge-label" style="left:${x}px;top:${mid + 9}px">${from.label}</span>`);
  }
  function place(s, x, y, from) {
    const i = steps.push(s) - 1;
    points.push({ x, y });
    for (const f of from) edge(f, x, y);
    const target = displayTarget(s);
    const [title, subtitle] = describe(s, n);
    const traced = scenario?.visits.get(n.id);
    const cls =
      traced && i && s.text !== 'End of flow' ? (traced.has(s) && !s.dependency ? ' traced' : ' dim') : '';
    const inner = `<span class="glyph ${esc(s.kind)}">${icon(s.kind, 19)}</span><div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div>`;
    return `<div class="node ${esc(s.kind)}${cls}${(!selected && !i) || selected === s ? ' selected' : ''}" data-step="${i}" style="top:${y}px;left:${x - W / 2}px;width:${W}px;height:${H}px">
      ${btn('pick:' + i, inner, 'pick', title + ' · line ' + s.line)}
      ${target ? btn('drill:' + indices.get(target.id), icon('right', 17), 'drill', 'Open ' + full(target)) : ''}
      ${target ? dot(target) : i === 0 ? dot(n) : ''}</div>`;
  }
  let html = place({ kind: 'entry', line: n.line }, 0, 0, []);
  function draw(layout, x, y, incoming) {
    let exits = incoming;
    for (const row of layout.items) {
      const s = row.s;
      html += place(s, x, y, exits);
      const bottom = y + H;
      if (s.kind === 'return' || s.kind === 'throw') return { exits: [], end: bottom };
      exits = [{ x, y: bottom }];
      y = bottom + gap;
      if (row.yes) {
        const left = x - (row.no.width * pitch) / 2,
          right = x + (row.yes.width * pitch) / 2;
        const outcomes = scenario?.outcomes.get(s);
        const arm = (group, xx, positive) => {
          const parent = {
            x,
            y: bottom,
            turn: bottom + 22,
            label: positive ? 'Yes' : 'No',
            color: outcomes === positive ? '#0c9a76' : null,
          };
          if (!group.items.length) {
            edge(parent, xx, bottom + 57, true);
            return { exits: [{ x: xx, y: bottom + 57 }], end: bottom + 57 };
          }
          return draw(group, xx, bottom + 57, [parent]);
        };
        const a = arm(row.yes, left, true),
          b = arm(row.no, right, false);
        exits = a.exits.concat(b.exits);
        if (!exits.length) return { exits: [], end: Math.max(a.end, b.end) };
        const deepest = Math.max(a.end, b.end);
        for (const f of exits) f.turn = deepest + 20;
        y = deepest + gap + 6;
      }
    }
    return { exits, end: y - gap };
  }
  const result = draw(layout, 0, H + gap, [{ x: 0, y: H }]);
  if (result.exits.length && n.steps.length) {
    html += place(
      { kind: 'return', text: 'End of flow', line: n.line + n.code.split('\n').length - 1 },
      0,
      result.end + gap,
      result.exits,
    );
  }
  const xs = points.flatMap((p) => [p.x - W / 2, p.x + W / 2]).concat(bounds);
  box = {
    x: Math.min(...xs),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...points.map((p) => p.y)) + H,
  };
  world.innerHTML =
    `<svg class="edges" width="1" height="1" aria-hidden="true"><defs><marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path fill="#91a4c1" d="M0 0L6 3L0 6Z"/></marker></defs>${lines.join('')}</svg>` +
    labels.join('') +
    html;
  fit(true);
}

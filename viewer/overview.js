// Aggregate dependencies by declaring type. Preserve each distinct endpoint
// on the left so that two routes on one controller can be reviewed separately.
let groups = [],
  overviewSelection = null;
function overview() {
  const q = $('search').value.toLowerCase().trim();
  const byKey = new Map(),
    byId = new Map();
  for (const n of head.nodes) {
    const key = n.entry ? '@' + n.id : n.owner + '@' + n.file;
    if (!byKey.has(key))
      byKey.set(key, {
        entry: n.entry,
        label: n.entry ? n.label : n.owner,
        file: n.file,
        members: [],
        to: new Set(),
        from: new Set(),
      });
    const group = byKey.get(key);
    group.members.push(n);
    byId.set(n.id, group);
  }
  for (const n of head.nodes) {
    const src = byId.get(n.id);
    for (const id of n.targets) {
      const dst = byId.get(id);
      if (dst && src !== dst) {
        src.to.add(dst);
        dst.from.add(src);
      }
    }
  }
  const matches = [...byKey.values()].filter(
    (g) => !q || g.members.some((n) => [n.id, full(n), n.file].some((t) => t.toLowerCase().includes(q))),
  );
  const keep = new Set(matches.slice(0, 100));
  if (q)
    for (const g of matches) {
      if (keep.size >= 100) break;
      for (const other of [...g.from, ...g.to]) if (keep.size < 100) keep.add(other);
    }
  groups = [...keep];
  overviewSelection = null;
  world.innerHTML = '';
  box = null;
  if (!groups.length) {
    world.innerHTML = empty('No matching components');
    return;
  }
  const lanes = [
    groups.filter((g) => g.entry),
    groups.filter((g) => !g.entry && (g.to.size || [...g.from].some((p) => p.entry))),
    groups.filter((g) => !g.entry && !g.to.size && ![...g.from].some((p) => p.entry)),
  ];
  const headings = ['Entry points', 'Components', 'Other components'];
  const height = Math.max(...lanes.map((l) => l.length)) * 86;
  let col = 0,
    html = '',
    paths = '',
    edgeCount = 0;
  lanes.forEach((lane, i) => {
    if (!lane.length) return;
    const x = col * 342;
    col++;
    const top = (height - lane.length * 86) / 2 + 34;
    html += `<h4 style="position:absolute;left:${x}px;top:${top - 30}px;width:240px">${headings[i]} · ${lane.length}</h4>`;
    lane.forEach((g, j) => {
      const idx = groups.indexOf(g),
        y = top + j * 86;
      g.x = x;
      g.y = y;
      g.idx = idx;
      const title = g.entry
        ? tag(g.members[0])
        : '<span class="glyph">' + icon('symbol', 19) + '</span>';
      const label = g.entry
        ? g.members[0].owner
        : one(g.members.length, 'symbol') + ' · ' + one(g.from.size, 'caller');
      const changed = g.members.find(status);
      html += `<div data-group-id="${idx}" class="node" style="width:246px;height:64px;top:${y}px;left:${x}px">${btn(
        'group:' + idx,
        title + '<div><strong>' + esc(g.label) + '</strong><small>' + esc(label) + '</small></div>',
        'pick',
        'Inspect ' + g.label,
      )}
        ${changed ? dot(changed) : ''}</div>`;
    });
  });
  for (const g of groups)
    for (const other of g.to) {
      if (!keep.has(other) || edgeCount++ >= 1200) continue;
      const x = g.x + 246,
        y = g.y + 32,
        x2 = other.x + (other.x <= g.x ? 246 : 0),
        y2 = other.y + 32;
      const bend = g.x === other.x ? 54 : 62;
      paths += `<path data-pair="${g.idx},${other.idx}" d="M${x} ${y} C${x + bend} ${y}, ${x2 + (other.x <= g.x ? bend : -bend)} ${y2}, ${x2} ${y2}" fill="none" stroke="#90a5c2" stroke-width="1.7" marker-end="url(#arr)"/>`;
    }
  world.innerHTML =
    `<svg class="edges" width="1" height="1" aria-hidden="true"><defs><marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path fill="#91a4c1" d="M0 0L6 3L0 6Z"/></marker></defs>${paths}</svg>` +
    html;
  box = { x: 0, w: (col - 1) * 342 + 260, h: height + 24 };
  if (matches.length > 100 || edgeCount > 1200)
    $('crumbs').innerHTML += '<span class="small">Showing a subset · filter to narrow</span>';
  fit(true);
}
function overviewPanel(g) {
  const summary = section(
    'Repository',
    `<div class="title">${esc(head.name)}</div><p class="small">${head.nodes.filter((n) => n.entry).length} entry points · ${one(head.nodes.length, 'symbol')} · ${one(head.files, 'file')}</p>
    <div class="note">Select a route or component to highlight its direct connections. Open a symbol to follow its decisions and calls.</div>`,
  );
  const linked = (set, title) =>
    set.size
      ? section(
          title,
          [...set]
            .map((other) =>
              other.idx != null
                ? btn(
                    'group:' + other.idx,
                    icon(other.entry ? 'entry' : 'symbol') + clip(other.label),
                    'item',
                  )
                : item(other.members[0]),
            )
            .join(''),
        )
      : '';
  $('right').innerHTML =
    '<div class="bar"><h2>' +
    (g ? 'Connections' : 'Overview') +
    '</h2>' +
    btn('hide', icon('close'), '', 'Close inspector') +
    '</div>' +
    (g
      ? section(
          g.entry ? 'Entry point' : 'Component',
          '<div class="title">' + esc(g.label) + '</div>' + path(g.members[0]),
        ) +
        related('Open flow', g.members, 'open') +
        linked(g.to, 'Calls') +
        linked(g.from, 'Called by')
      : summary);
}
function highlight(g) {
  for (const el of world.querySelectorAll('[data-group-id]')) {
    const v = groups[+el.dataset.groupId];
    el.classList.toggle('selected', g === v);
    el.classList.toggle('dim', !!g && g !== v && !g.from.has(v) && !g.to.has(v));
  }
  for (const el of world.querySelectorAll('[data-pair]')) {
    const on = g && el.dataset.pair.split(',').includes(String(g.idx));
    el.style.stroke = on ? '#2d62dd' : '#90a5c2';
    el.style.opacity = !g || on ? 1 : 0.18;
  }
}
world.addEventListener('pointerover', (e) => {
  if (mode !== 'overview') return;
  const node = e.target.closest('[data-group-id]');
  highlight(node ? groups[+node.dataset.groupId] : overviewSelection);
});
world.addEventListener('pointerleave', () => {
  if (mode === 'overview') highlight(overviewSelection);
});

'use strict';
const $ = (id) => document.getElementById(id);
const main = document.querySelector('main');
const { head, base, delta } = JSON.parse($('data').textContent);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icons = {
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  repo: 'M4 19V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1 0-4h14M9 3v14',
  map: 'M3 3h7v6H3zM14 15h7v6h-7zM6 9v6a3 3 0 0 0 3 3h5M14 6h7M18 3l3 3-3 3',
  diff: 'M6 3a3 3 0 1 0 .01 0M18 15a3 3 0 1 0 .01 0M6 9v12M18 15V9a3 3 0 0 0-3-3h-3m3-3-3 3 3 3',
  play: 'M6 4l13 8-13 8z',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M18 10a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M16 16l5 5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7v.5',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  panel: 'M3 4h18v16H3zM15 4v16',
  menu: 'M3 4h18v16H3zM9 4v16',
  call: 'M8 5l-6 7 6 7m8-14 6 7-6 7M14 3l-4 18',
  branch: 'M12 2l10 10-10 10L2 12zM12 8v4M12 16v.2',
  entry: 'M13 4h7v16h-7M3 12h12m-5-5 5 5-5 5',
  return: 'M20 5v6a4 4 0 0 1-4 4H4m5-5-5 5 5 5',
  throw: 'M12 3 2 21h20zM12 9v4m0 4v.2',
  assign: 'M4 9h16M4 15h16',
  opaque: 'M3 5h18v14H3zM7 12h.2M12 12h.2M17 12h.2',
  file: 'M6 2h8l5 5v15H5V2zM13 2v6h6M9 12h6M9 16h6',
  symbol: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  ui: 'M3 4h18v13H3zM8 21h8M12 17v4',
  arrow: 'M3 12h18m-6-6 6 6-6 6',
  check: 'M4 12l5 5L20 6',
  back: 'M21 12H3m6-6-6 6 6 6',
};
const icon = (k, size = 16) =>
  `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k] || icons.symbol}"/></svg>`;
const btn = (action, html, cls = '', title = '') =>
  `<button data-action="${esc(action)}" class="${cls}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ''}>${html}</button>`;
const clip = (s) => `<span class="clip" title="${esc(s)}">${esc(s)}</span>`;
const count = (n) => `<span class="count">${n}</span>`;
const empty = (text) => `<div class="empty">${icon('map', 24)}${esc(text)}</div>`;
const one = (n, word) => esc(n) + ' ' + word + (n === 1 ? '' : 's');
function graph(data) {
  const nodes = new Map(data.nodes.map((n) => [n.id, n])),
    callers = new Map();
  for (const n of data.nodes)
    for (const id of n.targets) {
      if (!callers.has(id)) callers.set(id, []);
      callers.get(id).push(n);
    }
  return { nodes, callers, registrations: data.registrations || [] };
}
const current = graph(head),
  before = base && graph(base);
const statuses = new Map(
  Object.entries(delta || {}).flatMap(([k, ids]) => ids.map((id) => [id, k === 'observed' ? 'recorded' : k])),
);
const all = new Map([...(before?.nodes || []), ...current.nodes]);
const nodes = [...all.values()];
const indices = new Map(nodes.map((n, i) => [n.id, i]));
const status = (n) => statuses.get(n.id);
const badge = (n) =>
  status(n)
    ? `<span class="status ${esc(status(n))}">${status(n) === 'recorded' ? 'Observed caller' : esc(status(n))}</span>`
    : '';
const dot = (n) => (status(n) ? `<span class="dot ${status(n)}" title="${status(n)}"></span>` : '');
const tag = (n) => (n.entry ? `<span class="tag ${esc(n.entry)}">${esc(n.entry)}</span>` : icon('call', 15));
// A provider owns its symbol identities. IDs are opaque graph keys.
const symbolName = (n) => n.symbol || n.label;
const full = (n) => (n.entry ? n.entry + ' ' + n.label : n.owner + '.' + n.label);
const path = (n, line) => `<div class="path">${icon('file', 14)}${esc(n.file)}:${esc(line || n.line)}</div>`;
const first = head.nodes.find((n) => n.exposures?.length) || head.nodes.find((n) => n.entry) || head.nodes[0];
const searchNames = (n) => [
  n.id,
  n.owner,
  n.file,
  full(n),
  symbolName(n),
  n.owner + '.' + symbolName(n),
  n.group || '',
  ...(n.exposures || []).flatMap((e) => [
    e.name,
    e.contract,
    e.implementation,
    e.declaredBy,
    e.implementation + '.' + e.name,
    e.registrationFile || '',
    e.address || '',
    e.action || '',
  ]),
];
const matchesSymbol = (n, q) => !q || searchNames(n).some((s) => s.toLowerCase().includes(q));
const entries = new Map(),
  dependencies = new Map(),
  internal = [];
for (const n of head.nodes) {
  if (!n.entry && n.group) {
    if (!dependencies.has(n.group)) dependencies.set(n.group, []);
    dependencies.get(n.group).push(n);
    continue;
  }
  if (!n.entry) {
    internal.push(n);
    continue;
  }
  const title = n.entryGroup || 'Entry points';
  if (!entries.has(title)) entries.set(title, []);
  entries.get(title).push(n);
}
const explorerGroups = [...entries, ...dependencies, ['Internal symbols', internal]];
let mode = 'map',
  trail = first ? [first] : [],
  selected,
  tab = 'details',
  scenario = null;
const active = () => trail.at(-1);
const mobile = () => innerWidth <= 760;
const overlay = () => innerWidth <= 1050;
function showPanel(show = true) {
  main.classList.toggle('hide-right', !show);
  if (show && mobile()) main.classList.add('hide-left');
}
if (overlay()) showPanel(false);
if (mobile()) main.classList.add('hide-left');
document.title = 'Xray • ' + head.name;
$('repo').innerHTML = icon('repo', 17) + clip(head.name);
$('info').innerHTML = icon('info', 17);
$('closeExplorer').innerHTML = icon('close', 17);
$('menu').innerHTML = icon('menu', 18);
$('panel').innerHTML = icon('panel', 18);
$('searchBox').insertAdjacentHTML('afterbegin', icon('search', 16));
$('summary').innerHTML =
  icon('file') +
  one(head.files, 'file') +
  ' · ' +
  one(head.nodes.length, 'symbol') +
  (head.warnings.length ? ' · ' + one(head.warnings.length, 'warning') : '');
$('zoom').innerHTML =
  btn('out', icon('minus'), '', 'Zoom out') +
  btn('reset', '100%', '', 'Reset zoom') +
  btn('in', icon('plus'), '', 'Zoom in') +
  btn('fit', icon('fit'), '', 'Fit flow');
function about() {
  $('about').innerHTML =
    `<div class="row"><h2>Analysis details</h2>${btn('dismiss', icon('close'), 'push', 'Close')}</div>
  <p>${esc(head.name)} · ${one(head.files, 'file')} · ${one(head.nodes.length, 'symbol')} · ${head.nodes.filter((n) => n.entry).length} entry points</p>
  ${head.provider ? '<p>Provider <code>' + esc(head.provider) + '</code> ' + esc(head.language) + ' · Snapshot v' + esc(head.version) + '</p>' : ''}
  ${head.sourceKinds?.length ? '<p>' + head.sourceKinds.map((k) => esc(k.label) + ' · ' + one(k.files, 'file')).join(' &nbsp; ') + '</p>' : ''}
  <p>This offline map contains source snapshots. Keep it within the repository’s access boundary.</p>
  <p>Source analysis can miss dynamic calls, generated code and runtime wiring. A possible implementation is inferred from available source. Impacts are potential caller relationships. Scenarios estimate simple conditions without running the application.</p>
  ${[head, base]
    .filter(Boolean)
    .map(
      (g) =>
        `<h3>${g === head ? 'Current' : 'Base'} · ${one(g.warnings.length, 'warning')}</h3><ul>${g.warnings.map((w) => '<li>' + esc(w) + '</li>').join('')}</ul>`,
    )
    .join('')}`;
  $('about').showModal();
}
$('summary').onclick = $('info').onclick = about;
$('menu').onclick = () => {
  main.classList.toggle('hide-left');
  if (mobile()) showPanel(false);
};
$('closeExplorer').onclick = () => {
  main.classList.add('hide-left');
  $('menu').focus();
};
$('search').onkeydown = (event) => {
  if (event.key === 'Enter' && mobile() && mode === 'overview') $('closeExplorer').click();
};
$('panel').onclick = () => showPanel(main.classList.contains('hide-right'));
const closed = new Set(['Internal symbols', 'Tests', ...dependencies.keys()]);

function item(n, action = 'open', label = n.label) {
  return btn(
    action + ':' + indices.get(n.id),
    tag(n) + clip(label) + (mode === 'runtime' && hits.has(n.id) ? observedTag(hits.get(n.id)) : '') + dot(n),
    'item' + (mode !== 'overview' && active() === n ? ' selected' : ''),
    full(n) + ' · ' + n.file + ':' + n.line,
  );
}
function tree() {
  const q = $('search').value.toLowerCase().trim();
  const matches = (n) => matchesSymbol(n, q);
  const groups =
    mode === 'diff'
      ? ['changed', 'added', 'removed', 'impacted', 'recorded'].map((k) => [
          k === 'recorded' ? 'Observed callers' : k[0].toUpperCase() + k.slice(1),
          nodes.filter((n) => status(n) === k),
        ])
      : mode === 'runtime'
        ? [
            ['Observed entry points', head.nodes.filter((n) => n.entry && hits.has(n.id))],
            ['Observed symbols', head.nodes.filter((n) => !n.entry && hits.has(n.id))],
            ['No observations', head.nodes.filter((n) => !hits.has(n.id) && !skipped.has(n.id))],
            ['No probe', head.nodes.filter((n) => skipped.has(n.id))],
          ]
        : explorerGroups;
  $('tree').innerHTML =
    groups
      .map(([title, list], index) => {
        const found = list.filter(matches);
        if (!found.length) return '';
        const open =
          q ||
          !closed.has(title) ||
          found.includes(active()) ||
          groups.every((g) => g[0] === title || !g[1].length);
        return `<details data-group="${index}" ${open ? 'open' : ''}><summary>${icon('right', 14)}${esc(title)}${count(found.length)}</summary><div></div></details>`;
      })
      .join('') ||
    empty(q ? 'No matching symbols' : mode === 'diff' ? 'No logic changes detected' : 'No symbols found');
  for (const el of $('tree').querySelectorAll('details')) {
    const [title, group] = groups[Number(el.dataset.group)];
    const list = group.filter(matches);
    const pos = list.indexOf(active());
    if (pos >= 150) list.unshift(...list.splice(pos, 1));
    const container = el.querySelector('div');
    let limit = 0;
    const fill = () => {
      container.lastElementChild?.classList.contains('more') && container.lastElementChild.remove();
      container.insertAdjacentHTML(
        'beforeend',
        list
          .slice(limit, limit + 150)
          .map((n) => item(n, 'open', n.entry || n.group ? n.label : full(n)))
          .join(''),
      );
      limit += 150;
      if (limit < list.length) {
        const more = document.createElement('button');
        more.className = 'more small';
        more.textContent = 'Show more';
        more.onclick = fill;
        container.append(more);
      }
    };
    if (el.open) fill();
    el.ontoggle = () => {
      if (!el.isConnected) return;
      if (el.open && !limit) fill();
      if (!q) el.open ? closed.delete(title) : closed.add(title);
    };
  }
}
$('search').oninput = () => {
  tree();
  if (mode === 'overview') {
    if (lens !== 'components') {
      architecture();
      return;
    }
    overview();
    overviewPanel();
  }
};
function navigate(n, drill = false) {
  if (!n) {
    trail = [];
    selected = null;
    tab = 'details';
    scenario = null;
    render();
    return;
  }
  if (mode === 'overview') mode = 'map';
  if (mode === 'map' && !current.nodes.has(n.id)) mode = 'diff';
  trail = drill ? [...trail, n] : [n];
  selected = null;
  tab = 'details';
  if (!drill) scenario = null;
  if (mobile()) main.classList.add('hide-left');
  if (overlay()) showPanel(false);
  render();
}
function render() {
  const n = active();
  scopeObservations();
  $('nav').innerHTML =
    btn('overview', icon('symbol') + 'Overview', mode === 'overview' ? 'active' : '') +
    btn('map', icon('map') + 'Code map', mode === 'map' ? 'active' : '') +
    (measured ? btn('runtime', icon('pulse') + 'Runtime', mode === 'runtime' ? 'active' : '') : '') +
    (delta
      ? btn('diff', icon('diff') + 'Changes ' + count(statuses.size), mode === 'diff' ? 'active' : '')
      : '');
  $('search').placeholder =
    mode === 'overview' && lens === 'projects'
      ? 'Find a project'
      : mode === 'overview' && lens === 'services'
        ? 'Find a service or key'
        : 'Find a route or symbol';
  $('heading').textContent = mode === 'diff' ? 'Change set' : 'Explorer';
  $('scenario').innerHTML =
    icon('play') + '<span class="label">' + (scenario ? 'View scenario' : 'Run scenario') + '</span>';
  $('scenario').title = 'Run scenario';
  $('scenario').disabled = !n || !!n.group || !current.nodes.has(n.id);
  $('crumbs').innerHTML = trail
    .map((v, i) => (i === trail.length - 1 ? '<b>' + esc(full(v)) + '</b>' : btn('crumb:' + i, esc(v.label))))
    .join(icon('right', 13));
  $('casePicker')?.remove();
  if (mode !== 'overview' && cases.length)
    $('crumbs').insertAdjacentHTML('afterend', '<div id="casePicker">' + caseFilter() + '</div>');
  $('crumbs').scrollLeft = $('crumbs').scrollWidth;
  tree();
  const sheet = mode === 'diff' || mode === 'runtime' || (mode === 'overview' && lens !== 'components');
  $('diff').hidden = !sheet;
  $('canvas').hidden = $('zoom').hidden = sheet;
  if (mode === 'runtime') {
    runtimeView(n);
    return;
  }
  if (mode === 'overview') {
    $('crumbs').innerHTML = overviewTabs();
    $('crumbs').querySelector('.current-lens')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (lens !== 'components') {
      architecture();
      return;
    }
    overview();
    overviewPanel();
    return;
  }
  if (mode === 'diff') drawDiff(n);
  else drawFlow(n);
  inspector();
}

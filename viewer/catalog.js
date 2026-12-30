// Exposures are many-to-one. A shared implementation keeps one source body
// and one probe while every public binding remains discoverable.
const entryRows = head.nodes
  .filter((n) => n.entry)
  .flatMap((n) => (n.exposures?.length ? n.exposures.map((e) => ({ n, e })) : [{ n }]));
const isTestEntry = (n) => n.entry === 'TEST' || n.entryGroup === 'Tests';
const applicationRows = entryRows.filter(({ n }) => !isTestEntry(n));
const testCount = entryRows.length - applicationRows.length;
const separateTests = testCount > 0 && applicationRows.length > 0;
const dependencyRows = head.nodes.filter((n) => !n.entry && n.group).map((n) => ({ n }));
const catalogState = {
  entries: { group: '', project: '', page: 0 },
  dependencies: { group: '', project: '', page: 0 },
};
function exposureName(e) {
  return e.implementation.split('.').at(-1) + '.' + e.name;
}
function exposurePanel(n) {
  if (!n.exposures?.length) return '';
  const row = (title, value) =>
    value ? '<div><strong>' + esc(title) + '</strong> ' + esc(value) + '</div>' : '';
  return section(
    'Service bindings · ' + n.exposures.length,
    n.exposures
      .map(
        (e) =>
          '<div class="binding"><strong>' +
          esc(exposureName(e)) +
          '</strong>' +
          row('Contract', e.contract) +
          (e.declaredBy !== e.contract ? row('Inherited from', e.declaredBy) : '') +
          row('Action', e.action) +
          row('Address', e.address) +
          path(e) +
          (e.registrationFile
            ? '<div class="small">Registered in</div>' +
              path({ file: e.registrationFile, line: e.registrationLine })
            : '<div class="small">Inferred from the declaration. Host registration unavailable.</div>') +
          '</div>',
      )
      .join(''),
  );
}
function catalog() {
  const sources = lens === 'dependencies';
  const state = catalogState[lens];
  const rows = sources ? dependencyRows : separateTests && !state.tests ? applicationRows : entryRows;
  const q = $('search').value.toLowerCase().trim();
  if (state.search !== q) {
    state.search = q;
    state.page = 0;
  }
  const groupOf = ({ n }) => n.group || n.entryGroup || n.entry;
  const projectOf = ({ n, e }) => e?.project || n.project || '';
  const makeFilter = (key, title, read, format) => {
    const values = [...new Set(rows.map(read).filter(Boolean))].sort();
    if (values.length < 2) return '';
    return (
      '<select aria-label="' +
      title +
      '" data-catalog="' +
      key +
      '"><option value="">' +
      title +
      '</option>' +
      values
        .map(
          (value) =>
            '<option value="' +
            esc(value) +
            '"' +
            (state[key] === value ? ' selected' : '') +
            '>' +
            esc(format(value)) +
            '</option>',
        )
        .join('') +
      '</select>'
    );
  };
  const filtered = rows.filter((r) => {
    if ((state.group && groupOf(r) !== state.group) || (state.project && projectOf(r) !== state.project))
      return false;
    if (!q) return true;
    if (r.e)
      return [
        r.n.file,
        r.n.owner + '.' + symbolName(r.n),
        exposureName(r.e),
        r.e.contract,
        r.e.declaredBy,
        r.e.implementation,
        r.e.address,
        r.e.action,
        r.e.registrationFile,
        r.e.file,
      ].some((text) => text?.toLowerCase().includes(q));
    return matchesSymbol(r.n, q);
  });
  const size = 60;
  const pages = Math.ceil(filtered.length / size);
  state.page = Math.min(Math.max(0, pages - 1), state.page);
  const start = state.page * size;
  const controls =
    '<div class="catalog-filters">' +
    makeFilter('group', 'All groups', groupOf, (v) => v) +
    makeFilter('project', 'All projects', projectOf, (v) => projectById.get(v)?.name || v) +
    (!sources && separateTests
      ? btn('catalog-tests', state.tests ? 'Hide tests' : 'Include tests ' + count(testCount), 'outline')
      : '') +
    btn('catalog-reset', 'Reset', 'outline') +
    '</div>';
  const items = filtered
    .slice(start, start + size)
    .map(({ n, e }) => {
      const name = e ? exposureName(e) : sources ? n.label : full(n);
      const subtitle = e ? e.contract + (e.address ? ' · ' + e.address : '') : n.file + ':' + n.line;
      const label = e ? n.owner + '.' + symbolName(n) : sources ? n.owner : projectName(n) || n.owner;
      return btn(
        'open:' + indices.get(n.id),
        tag(n) +
          '<span class="group-label"><strong>' +
          esc(name) +
          '</strong><small>' +
          esc(subtitle) +
          '</small></span><span class="group-label catalog-meta">' +
          esc(label) +
          '<small>' +
          (sources
            ? one(current.callers.get(n.id)?.length || 0, 'caller')
            : one(n.targets.length, 'target')) +
          '</small></span>' +
          badge(n) +
          icon('right', 16),
        'architecture-row catalog-row',
        name + ' · ' + subtitle,
      );
    })
    .join('');
  const paging =
    pages <= 1
      ? ''
      : '<div class="catalog-pages">' +
        (state.page ? btn('catalog-prev', 'Previous', 'outline') : '') +
        '<span>Page ' +
        (state.page + 1) +
        ' of ' +
        pages +
        '</span>' +
        (state.page + 1 < pages ? btn('catalog-next', 'Next', 'outline') : '') +
        '</div>';
  const title = sources ? 'Dependencies' : 'Entry points';
  const area = $('diff');
  area.innerHTML =
    '<div class="row"><h2>' +
    title +
    ' ' +
    count(filtered.length) +
    '</h2></div>' +
    '<p class="small">' +
    (sources
      ? 'Explore linked source files and their possible callers. Definitions can include historical revisions.'
      : 'Select a public binding to open its handler. Several bindings can share the same method.') +
    '</p>' +
    controls +
    paging +
    (items ? '<div class="sheet">' + items + '</div>' : empty('No matches'));
  area.scrollTop = 0;
  const groups = new Map();
  for (const row of filtered) groups.set(groupOf(row), (groups.get(groupOf(row)) || 0) + 1);
  const unique = new Set(filtered.map((r) => r.n.id));
  const metric = (label, amount) =>
    '<div class="row">' + esc(label) + '<b class="push">' + amount + '</b></div>';
  $('right').innerHTML =
    panelHead(title) +
    section(
      'Selected scope',
      metric(sources ? 'Definitions' : 'Entry bindings', filtered.length) +
        metric(
          sources ? 'Files' : 'Distinct handlers',
          sources ? new Set(filtered.map((r) => r.n.file)).size : unique.size,
        ) +
        (delta ? metric('In change set', [...unique].filter((id) => statuses.has(id)).length) : ''),
    ) +
    section('Groups', [...groups].map(([label, total]) => metric(label, total)).join('')) +
    section(
      'How to read this list',
      '<p class="small">' +
        (sources
          ? 'Dependencies are linked using source evidence. Their presence does not establish which version is deployed.'
          : 'Use the explorer to search by operation, contract, address, file or implementation. Recorded counts belong to the implementation.') +
        '</p>',
    );
}
document.addEventListener('change', (e) => {
  const key = e.target.dataset.catalog;
  if (!['group', 'project'].includes(key) || !catalogState[lens]) return;
  catalogState[lens][key] = e.target.value;
  catalogState[lens].page = 0;
  catalog();
  document.querySelector('[data-catalog="' + key + '"]')?.focus();
});

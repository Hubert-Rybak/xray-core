let lens = 'components';
function overviewTabs() {
  if (!projects.length && !services.length && !entries.size && !dependencies.size)
    return '<b>Repository overview</b>';
  const labels = [
    ['components', 'Components'],
    ['entries', 'Entry points'],
    ['dependencies', 'Dependencies'],
    ['projects', 'Projects'],
    ['services', 'Registrations'],
  ];
  return labels
    .map(([key, label]) =>
      (key === 'projects' && !projects.length) ||
      (key === 'services' && !services.length) ||
      (key === 'entries' && !entries.size) ||
      (key === 'dependencies' && !dependencies.size)
        ? ''
        : btn('lens:' + key, label, lens === key ? 'current-lens' : ''),
    )
    .join('');
}
function projectPanel(i) {
  projectSelection = i;
  projectDiagram(i);
  highlightRow('project', i);
  const p = projects[i];
  const refs = projects.filter((other) => other.references.includes(p.id));
  const links = (title, list) =>
    list.length
      ? section(
          title,
          list
            .map((other) =>
              btn('project:' + projects.indexOf(other), icon('repo') + clip(other.name), 'item'),
            )
            .join(''),
        )
      : '';
  const members = head.nodes.filter((n) => n.project === p.id);
  $('right').innerHTML =
    panelHead('Project') +
    section(
      p.name,
      '<div class="path">' +
        esc(p.id) +
        '</div><div class="small">' +
        one(p.files, 'file') +
        ' · ' +
        one(members.length, 'symbol') +
        '</div>',
    ) +
    links('References', p.references.map((id) => projectById.get(id)).filter(Boolean)) +
    links('Referenced by', refs) +
    related('Open flow', members.slice(0, 100), 'open') +
    (members.length > 100 ? '<div class="note">Use the explorer to search the remaining symbols.</div>' : '');
  $('right').scrollTop = 0;
}
function registrationPanel(i) {
  highlightRow('registration', i);
  const r = services[i];
  const callers = head.nodes.filter((n) =>
    flattenSteps(n.steps).some((s) =>
      s.choices?.some(
        (c) =>
          c.registrationRefs?.includes(i) ||
          c.registrations?.some(
            (x) =>
              x.file === r.file &&
              x.line === r.line &&
              x.service === r.service &&
              x.implementation === r.implementation &&
              x.key === r.key &&
              x.order === r.order,
          ),
      ),
    ),
  );
  const definitions = head.nodes.filter(
    (n) => n.file === r.file && n.line <= r.line && n.line + n.code.split('\n').length > r.line,
  );
  $('right').innerHTML =
    panelHead('Registration') +
    section(
      r.lifetime,
      '<div class="title">' +
        esc(r.service) +
        '</div><p>' +
        esc(r.implementation || 'Factory or instance') +
        '</p>' +
        '<div class="row">' +
        (r.key != null ? '<code>Key ' + esc(r.key) + '</code>' : '') +
        (r.conditional ? '<span class="status changed">Conditional</span>' : '') +
        (r.openGeneric ? '<span class="status impacted">Open generic</span>' : '') +
        '</div>' +
        (r.order
          ? '<p class="small">Position ' +
            esc(r.order) +
            ' for this service and key in the declaring method.</p>'
          : '') +
        (r.guard ? '<p>If <code>' + esc(r.guard) + '</code></p>' : '') +
        path(r),
    ) +
    related('Registered in', definitions, 'open') +
    related('Possible consumers', callers, 'open') +
    section(
      'Interpretation',
      '<p class="small">This declaration is present in source. Registration order, conditions and container configuration can change the active implementation.</p>',
    );
  $('right').scrollTop = 0;
}
function architecture() {
  if (lens === 'entries' || lens === 'dependencies') return catalog();
  const q = $('search').value.toLowerCase().trim();
  const projectMode = lens === 'projects',
    items = projectMode ? projects : services;
  const matches = items
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => JSON.stringify(r).toLowerCase().includes(q));
  const label = projectMode ? 'Projects' : 'Service registrations';
  const subtitle = projectMode
    ? 'Pick a project below. Select a connected project in the diagram to inspect calls between the two.'
    : 'Select a declaration to see where it comes from and which calls could use it.';
  const rows = matches
    .slice(0, 300)
    .map(({ r, i }) => {
      const left = projectMode ? r.name : r.service;
      const dest = projectMode
        ? r.references.map((id) => projectById.get(id)?.name || id).join(', ')
        : r.implementation;
      const metadata = projectMode
        ? one(r.files, 'file')
        : r.lifetime +
          (r.key != null ? ' · ' + r.key : '') +
          (r.conditional ? ' · conditional' : '') +
          (r.order ? ' · #' + r.order : '');
      return btn(
        (projectMode ? 'project:' : 'registration:') + i,
        '<span class="group-label"><strong>' +
          esc(left) +
          '</strong><small>' +
          esc(metadata) +
          '</small></span>' +
          icon('arrow', 16) +
          '<span class="group-label">' +
          esc(dest || (projectMode ? 'No project references' : 'Factory or instance')) +
          '<small>' +
          esc(projectMode ? r.id : r.file + ':' + r.line) +
          '</small></span>' +
          icon('right', 16),
        'architecture-row',
      );
    })
    .join('');
  const area = $('diff');
  area.innerHTML =
    '<h2>' +
    label +
    ' ' +
    count(matches.length) +
    '</h2><p class="small">' +
    subtitle +
    '</p>' +
    (projectMode && rows ? '<div id="project-diagram"></div><h4>Declared references</h4>' : '') +
    (rows ? '<div class="sheet">' + rows + '</div>' : empty('No matches')) +
    (matches.length > 300 ? '<div class="note">Showing 300 items. Filter to narrow.</div>' : '');
  area.scrollTop = 0;
  if (projectMode && matches.length)
    projectPanel(matches.some((m) => m.i === projectSelection) ? projectSelection : matches[0].i);
  else if (matches.length) registrationPanel(matches[0].i);
  else $('right').innerHTML = panelHead(label);
}

function highlightRow(type, index) {
  for (const el of $('diff').querySelectorAll('button.architecture-row'))
    el.classList.toggle('picked', el.dataset.action === type + ':' + index);
}

let projectSelection = 0,
  connections = [],
  indexedRun;
const projectIndex = new Map(projects.map((p, i) => [p.id, i]));

function indexProjects() {
  if (connections.length && measured === indexedRun) return;
  indexedRun = measured;
  connections = [];
  const pairs = new Map();
  function pair(left, right) {
    const a = projectIndex.get(left),
      b = projectIndex.get(right);
    if (a == null || b == null || a === b) return;
    const key = a + ':' + b;
    if (!pairs.has(key)) {
      const link = { id: connections.length, a, b, reference: false, source: 0, total: 0, calls: [] };
      connections.push(link);
      pairs.set(key, link);
    }
    return pairs.get(key);
  }
  for (const project of projects)
    for (const id of project.references) {
      const link = pair(project.id, id);
      if (link) link.reference = true;
    }
  for (const n of head.nodes)
    for (const target of n.targets) {
      const other = current.nodes.get(target);
      const link = pair(n.project, other?.project);
      if (!link) continue;
      link.source++;
      link.calls.push({ from: n, to: other, observed: seenCalls(n.id, target), source: true });
    }
  for (const event of measured?.edges || []) {
    const from = current.nodes.get(event.from),
      to = current.nodes.get(event.to);
    const link = pair(from?.project, to?.project);
    if (!link) continue;
    link.total += event.count;
    if (!from.targets.includes(event.to)) link.calls.push({ from, to, observed: event.count, source: false });
  }
}

function projectDiagram(i) {
  if (!$('project-diagram')) return;
  indexProjects();
  function adjacent(incoming) {
    const list = connections.filter((pair) => i === (incoming ? pair.b : pair.a));
    if (!list.length)
      return '<div class="small quiet">No ' + (incoming ? 'incoming' : 'outgoing') + ' links</div>';
    return list
      .map((pair) => {
        const other = projects[incoming ? pair.a : pair.b];
        const labels = [
          pair.reference ? 'Reference' : '',
          pair.source ? one(pair.source, 'source link') : '',
        ].filter(Boolean);
        return btn(
          'relation:' + pair.id,
          '<b>' +
            esc(other.name) +
            '</b><small>' +
            esc(labels.join(' · ') || 'Runtime only') +
            '</small>' +
            (pair.total ? observedTag(pair.total) : ''),
          'neighbor',
          other.name,
        );
      })
      .join('');
  }
  const p = projects[i];
  $('project-diagram').innerHTML =
    '<div class="project-map"><div>' +
    adjacent(true) +
    '</div>' +
    icon('arrow', 18) +
    btn(
      'project:' + i,
      icon('repo', 19) + '<b>' + esc(p.name) + '</b><small>' + one(p.files, 'file') + '</small>',
      'center-project',
    ) +
    icon('arrow', 18) +
    '<div>' +
    adjacent(false) +
    '</div></div>' +
    (measured
      ? '<div class="map-caption">' +
        caseFilter() +
        '<span class="small">Green counts are observed calls across projects.</span></div>'
      : '');
}

function relationship(i) {
  const pair = connections[i];
  const a = projects[pair.a],
    b = projects[pair.b];
  const reference = pair.reference ? 'Declared project reference' : 'No direct project reference';
  const pairs = pair.calls
    .slice(0, 120)
    .map((call) => {
      const row =
        btn('open:' + indices.get(call.from.id), clip(full(call.from)), 'item') +
        btn('open:' + indices.get(call.to.id), icon('arrow', 13) + clip(full(call.to)), 'item');
      return (
        '<div class="pair">' +
        row +
        '<div class="row small">' +
        (call.source ? 'Source link' : 'Runtime only') +
        (call.observed ? observedTag(call.observed) : '') +
        '</div></div>'
      );
    })
    .join('');
  $('right').innerHTML =
    panelHead('Across projects') +
    section(
      a.name + ' → ' + b.name,
      '<div class="small">' +
        reference +
        '</div>' +
        '<p>' +
        one(pair.source, 'source link') +
        (measured ? ' · ' + one(pair.total, 'observed call') : '') +
        '</p>' +
        btn('project:' + pair.b, icon('repo') + clip('Inspect ' + b.name), 'outline wide'),
    ) +
    (pairs
      ? section('Callers and targets', pairs)
      : section(
          'Source',
          '<p class="small">A project may supply types without any mapped method calls.</p>',
        )) +
    (pair.calls.length > 120 ? '<div class="note">Showing the first 120 links.</div>' : '');
  $('right').scrollTop = 0;
  for (const el of $('diff').querySelectorAll('.neighbor'))
    el.classList.toggle('picked', el.dataset.action === 'relation:' + i);
}

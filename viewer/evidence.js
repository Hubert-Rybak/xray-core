// Optional v1 metadata. Observations never change the static call graph.
const projects = head.projects || [];
const services = head.registrations || [];
function choiceRegistrations(choice, revision = current) {
  return (
    choice.registrations ||
    choice.registrationRefs?.map((i) => revision.registrations[i]).filter(Boolean) ||
    []
  );
}
const projectById = new Map(projects.map((p) => [p.id, p]));
const cases = head.runtime?.cases || [];
const skipped = new Map((head.runtime?.skipped || []).map((s) => [s.id, s.reason]));
let measured, scope, scopedHits;
const hits = new Map(),
  observedOut = new Map(),
  observedIn = new Map(),
  branchCounts = new Map();
const extra = [];
const observedTag = (amount) => '<span class="observed">' + icon('pulse', 13) + esc(amount) + '×</span>';
function append(map, id, row) {
  if (!map.has(id)) map.set(id, []);
  map.get(id).push(row);
}
function selectRun(run) {
  measured = run;
  hits.clear();
  extra.length = 0;
  for (const s of measured?.symbols || []) hits.set(s.id, s.count);
  for (const edge of measured?.edges || []) {
    const parent = current.nodes.get(edge.from);
    if (parent && !parent.targets.includes(edge.to)) extra.push(edge);
  }
  scope = undefined;
}
function scopeObservations() {
  const entry =
    mode === 'runtime' ? active() : mode === 'map' ? [...trail].reverse().find((n) => n.entry) : null;
  const next =
    entry?.entry && measured?.flows
      ? measured.flows.find((f) => f.entry === entry.id) || { entry: entry.id, edges: [], branches: [] }
      : measured;
  if (scope === next && scopedHits) return;
  scope = next;
  const scoped = scope !== measured;
  scopedHits = scoped ? new Map() : hits;
  if (scoped && hits.has(entry.id)) scopedHits.set(entry.id, hits.get(entry.id));
  for (const map of [observedOut, observedIn, branchCounts]) map.clear();
  for (const edge of scope?.edges || []) {
    if (!current.nodes.has(edge.from) || !current.nodes.has(edge.to)) continue;
    append(observedOut, edge.from, edge);
    append(observedIn, edge.to, edge);
    if (scoped && edge.to !== entry.id) scopedHits.set(edge.to, (scopedHits.get(edge.to) || 0) + edge.count);
  }
  for (const branch of scope?.branches || []) {
    if (!branchCounts.has(branch.id)) branchCounts.set(branch.id, new Map());
    branchCounts.get(branch.id).set(branch.decision, branch);
  }
}
selectRun(head.runtime);
function caseFilter() {
  if (!cases.length) return '';
  const options = [head.runtime, ...cases]
    .map(
      (run, i) =>
        '<option value="' +
        i +
        '"' +
        (measured === run ? ' selected' : '') +
        '>' +
        esc(i ? run.label : 'All runs') +
        '</option>',
    )
    .join('');
  return (
    '<label class="case-filter">' +
    icon('pulse', 15) +
    '<select id="test-case" aria-label="Filter by recorded test case">' +
    options +
    '</select></label>'
  );
}
document.addEventListener('change', (e) => {
  if (e.target.id !== 'test-case') return;
  selectRun(cases[Number(e.target.value) - 1] || head.runtime);
  const old = runtimeFocus;
  render();
  if (
    mode === 'runtime' &&
    old &&
    old !== active() &&
    Array.from($('diff').querySelectorAll('[data-observed]')).some(
      (el) => +el.dataset.observed === indices.get(old.id),
    )
  )
    runtimePanel(old);
});
const seenCalls = (from, to) => observedOut.get(from)?.find((e) => e.to === to)?.count;
function panelHead(text) {
  return (
    '<div class="bar"><h2>' +
    esc(text) +
    '</h2>' +
    btn('hide', icon('close'), '', 'Close inspector') +
    '</div>'
  );
}
function projectName(n) {
  return projectById.get(n.project)?.name || n.project || '';
}
function outcome(n, s) {
  const counts = branchCounts.get(n.id)?.get(s.decision);
  if (!counts) return '';
  const percent = (100 * counts.yes) / (counts.yes + counts.no || 1);
  return `<div class="outcome"><code>${esc(s.text)}</code>
    <div class="meter"><div style="width:${percent}%"></div></div>
    <div class="row small"><span>Yes · ${esc(counts.yes)}</span><span class="push">No · ${esc(counts.no)}</span></div></div>`;
}
function flattenSteps(list) {
  return list.flatMap((s) => [s, ...flattenSteps(s.yes || []), ...flattenSteps(s.no || [])]);
}
function evidence(n, s) {
  if (s.kind === 'branch') {
    const chart = outcome(n, s);
    return chart ? section('Observed outcomes', chart) : '';
  }
  const callback = s.callback
    ? section(
        'Delegate invocation',
        '<div class="binding"><strong>' +
          esc(s.callback.via) +
          '</strong><div>Parameter <code>' +
          esc(s.callback.parameter) +
          '</code></div>' +
          (s.callback.guard
            ? '<div>If <code>' + esc(s.callback.guard) + '</code></div>'
            : s.callback.conditional
              ? '<div>Conditional call</div>'
              : '') +
          path(s.callback) +
          '<p>The callback belongs to this call site. The wrapper can also serve unrelated callers.</p></div>',
      )
    : '';
  const descriptions = (s.kind === 'opaque' ? flattenSteps(s.yes || []) : [s]).filter(
    (step) => step.choices?.length,
  );
  return (
    callback +
    descriptions
      .map((step) => {
        const choices = step.choices
          .map((c) => {
            const target = current.nodes.get(c.target);
            if (!target) return '';
            const calls = seenCalls(n.id, c.target);
            const origins = (c.origins || [])
              .map(
                (origin) =>
                  '<details class="origin"><summary>' +
                  esc(origin.implementation) +
                  '</summary>' +
                  '<div>From <code>' +
                  esc(origin.via) +
                  '</code></div>' +
                  (origin.guard ? '<div>If <code>' + esc(origin.guard) + '</code></div>' : '') +
                  (origin.components?.length
                    ? '<div>Constructs ' +
                      origin.components.map((t) => '<code>' + esc(t) + '</code>').join(', ') +
                      '</div>'
                    : '') +
                  path(origin) +
                  '</details>',
              )
              .join('');
            const registration = choiceRegistrations(c)
              .map(
                (r) => `
        <div class="registration"><b>${esc(r.lifetime)}</b>${r.key != null ? ' · key <code>' + esc(r.key) + '</code>' : ''}
        ${r.conditional ? ' · conditional' : ''}${r.openGeneric ? ' · open generic' : ''}
        ${r.order ? ' · position ' + esc(r.order) : ''}
        ${r.guard ? '<div>If <code>' + esc(r.guard) + '</code></div>' : ''}
        ${r.via ? '<div>' + esc(r.via) + '()</div>' : ''}${path(r)}</div>`,
              )
              .join('');
            return `<div class="choice">${btn('drill:' + indices.get(c.target), clip(full(target)) + icon('right', 13), 'item')}
        <div class="row small">${esc(c.binding)}${calls ? observedTag(calls) : ''}</div>${step.dependency ? path(target) : ''}${origins}${registration}</div>`;
          })
          .join('');
        return section(
          step.dependency || 'Dispatch',
          '<code>' +
            esc(step.contract || step.text) +
            '</code>' +
            (step.dependency && step.choices.length > 1
              ? '<p class="small">Multiple definitions match. Check the deployed version.</p>'
              : '') +
            choices,
        );
      })
      .join('')
  );
}

let runtimeFocus;
const runtimePaths = new Map();
function runtimePanel(n) {
  runtimeFocus = n;
  if (!n) {
    $('right').innerHTML = panelHead('Runtime');
    return;
  }
  const incoming = observedIn.get(n.id) || [],
    outgoing = observedOut.get(n.id) || [];
  const measuredRelations = (list, key, title) =>
    list.length
      ? section(
          title,
          list
            .map((e) => {
              const v = current.nodes.get(e[key]);
              return btn('open:' + indices.get(v.id), clip(full(v)) + observedTag(e.count), 'item');
            })
            .join(''),
        )
      : '';
  const charts = flattenSteps(n.steps)
    .map((s) => outcome(n, s))
    .join('');
  $('right').innerHTML =
    panelHead('Runtime details') +
    `<div class="padded"><div class="symbol">${tag(n)}${clip(projectName(n) || n.owner)}${scopedHits.has(n.id) ? observedTag(scopedHits.get(n.id)) : ''}</div>
    <div class="title">${esc(full(n))}</div>${path(n)}
    ${btn('code:' + indices.get(n.id), icon('map') + 'Open code map', 'primary wide')}
    ${n !== active() ? btn('open:' + indices.get(n.id), icon('pulse') + 'Focus on this symbol', 'outline wide') : ''}</div>` +
    (skipped.has(n.id) ? section('No probe', '<p class="small">' + esc(skipped.get(n.id)) + '</p>') : '') +
    (charts ? section('Observed outcomes', charts) : '') +
    measuredRelations(incoming, 'from', 'Observed parents') +
    measuredRelations(outgoing, 'to', 'Observed children') +
    section(
      'What was recorded',
      '<p class="small">Each link connects the closest instrumented parent to a child. Uninstrumented code can sit between them. Blank counts mean no observation in these runs.</p>',
    );
  $('right').scrollTop = 0;
  for (const row of $('diff').querySelectorAll('[data-observed]'))
    row.classList.toggle('chosen', +row.dataset.observed === indices.get(n.id));
}
function runtimeView(n) {
  const area = $('diff');
  if (!n) {
    area.innerHTML = empty('No runtime observations');
    runtimePanel();
    return;
  }
  runtimePaths.clear();
  const rows = [];
  function trace(v, depth, edge, path) {
    if (rows.length >= 240) return;
    const repeated = runtimePaths.has(v.id);
    const route = [...path, v];
    if (!repeated) runtimePaths.set(v.id, route);
    const idx = indices.get(v.id);
    const additional = edge && !current.nodes.get(edge.from).targets.includes(v.id);
    const count = edge?.count ?? hits.get(v.id);
    const label = v.entry ? full(v) : v.owner + '.' + v.label;
    const meta = projectName(v) || v.file;
    rows.push(`<div class="tree-row" data-observed="${idx}" style="--level:${Math.min(depth, 10)}">
      ${btn(
        'inspect:' + idx,
        '<span class="glyph ' +
          (additional ? 'branch' : '') +
          '">' +
          icon(depth ? 'call' : 'entry', 18) +
          '</span>' +
          '<span class="run-label"><strong>' +
          esc(label) +
          '</strong><small>' +
          esc(meta) +
          (repeated ? ' · seen above' : '') +
          '</small></span>' +
          (additional ? '<span class="status impacted">Runtime only</span>' : '') +
          (count
            ? observedTag(count)
            : '<span class="small">' + (skipped.has(v.id) ? 'No probe' : 'No hits') + '</span>'),
        'tree-button',
        label,
      )}
      ${btn('code:' + idx, icon('right', 16), '', 'Open ' + label + ' in the code map')}</div>`);
    if (repeated || depth >= 24) return;
    const order = new Map(v.targets.map((id, i) => [id, i]));
    const out = [...(observedOut.get(v.id) || [])];
    out.sort((a, b) => (order.get(a.to) ?? Infinity) - (order.get(b.to) ?? Infinity));
    for (const child of out) trace(current.nodes.get(child.to), depth + 1, child, route);
  }
  trace(n, 0, null, []);
  const metric = (title, value) =>
    '<div><strong>' + esc(value) + '</strong><span>' + esc(title) + '</span></div>';
  area.innerHTML = `<div class="row"><h2>Observed calls</h2><span class="push small">${esc(measured.runs)} process${measured.runs === 1 ? '' : 'es'}</span></div>
    <div class="summary-metrics">${metric('Symbols reached', hits.size + ' / ' + head.nodes.length)}${metric('Observed links', measured.edges.length)}${metric('Runtime only', extra.length)}</div>
    <p class="small">The totals cover the selected runs. ${scope?.entry ? 'The tree and outcomes follow this entry point until another entry takes over.' : 'Each link counts calls across all entry points for that pair of symbols.'}</p>
    ${skipped.has(n.id) ? '<div class="note">' + esc(skipped.get(n.id)) + '</div>' : !hits.has(n.id) ? '<div class="note">This symbol was not observed in the selected runs. Choose an observed symbol in the explorer or switch runs.</div>' : ''}
    <div class="run-tree">${rows.join('')}</div>
    ${rows.length >= 240 ? '<div class="note">Showing the first 240 rows. Focus on a symbol to explore further.</div>' : ''}
    ${extra.length ? '<div class="note"><b>Runtime only</b> marks links absent from the source graph. These can reveal callbacks, reflection or calls through uninstrumented code.</div>' : ''}`;
  area.scrollTop = 0;
  runtimePanel(n);
}

function stepChoices(s) {
  return s.choices?.length ? s.choices : s.target ? [{ target: s.target, binding: s.binding }] : [];
}

// Compare semantic bindings independently of line movement and runtime counts.
// A change in wiring can affect a consumer whose own source is byte-identical.
function dispatchSummary(a, b) {
  if (!a || !b || a.fingerprint === b.fingerprint) return '';
  function entries(node, g) {
    return flattenSteps(node.steps).flatMap((step) =>
      (step.choices || []).flatMap((c) => {
        const target = g.nodes.get(c.target);
        const declarations = [...choiceRegistrations(c, g), ...(c.origins || [])];
        if (!declarations.length) declarations.push(null);
        return declarations.map((r) => {
          const contract = step.contract || step.text;
          const name = target ? full(target) : c.target;
          const fields = [
            c.target,
            contract,
            c.binding,
            r?.service,
            r?.implementation,
            r?.lifetime,
            r?.key,
            r?.conditional,
            r?.openGeneric,
            r?.guard,
            r?.order,
            r?.components,
            r?.lifetime ? null : r?.via,
          ];
          const description = [
            r?.lifetime || c.binding,
            r?.key != null ? 'key ' + r.key : '',
            r?.openGeneric ? 'open generic' : '',
            r?.order ? 'position ' + r.order : '',
            r?.guard ? 'if ' + r.guard : r?.conditional ? 'conditional' : '',
            r?.components?.join(', '),
          ]
            .filter(Boolean)
            .join(' · ');
          const detail =
            r?.implementation &&
            target &&
            !r.implementation.endsWith('.' + target.owner) &&
            r.implementation !== target.owner
              ? r.implementation + ' → ' + name
              : name;
          const html = btn(
            'open:' + indices.get(c.target),
            '<small>' +
              esc(contract) +
              '</small><b>' +
              esc(detail) +
              '</b><span>' +
              esc(description) +
              '</span>',
            'wiring',
          );
          return { key: JSON.stringify(fields), html };
        });
      }),
    );
  }
  const old = entries(a, before),
    next = entries(b, current);
  function difference(source, other) {
    const freq = new Map();
    for (const entry of other) freq.set(entry.key, (freq.get(entry.key) || 0) + 1);
    return source.filter((entry) => {
      const n = freq.get(entry.key);
      if (!n) return true;
      freq.set(entry.key, n - 1);
      return false;
    });
  }
  const minus = difference(old, next),
    plus = difference(next, old);
  if (!minus.length && !plus.length) return '';
  const column = (title, list) =>
    '<div><h4>' +
    title +
    '</h4>' +
    (list.map((e) => e.html).join('') || '<span class="small">None</span>') +
    '</div>';
  return (
    '<div class="sheet"><div class="handle">' +
    icon('map') +
    'Dispatch changes</div><div class="rules">' +
    column('Base', minus) +
    column('Current', plus) +
    '</div></div>'
  );
}

function observedImpact(node) {
  if (!measured?.flows || !hits.has(node.id)) return '';
  const rows = [];
  for (const flow of measured.flows) {
    const entry = current.nodes.get(flow.entry);
    if (!entry) continue;
    for (const edge of flow.edges) {
      if (edge.to !== node.id) continue;
      const caller = current.nodes.get(edge.from);
      if (!caller) continue;
      const dynamic = !caller.targets.includes(node.id);
      rows.push(
        btn(
          'observed:' + indices.get(entry.id),
          '<span class="group-label"><strong>' +
            esc(full(entry)) +
            '</strong><small>' +
            (entry === caller ? 'Called by the entry point' : 'From ' + esc(full(caller))) +
            '</small></span>' +
            (dynamic ? '<span class="status impacted">Runtime only</span>' : '') +
            observedTag(edge.count) +
            icon('right', 14),
          'architecture-row',
        ),
      );
    }
  }
  if (!rows.length) return '';
  return (
    '<div class="sheet"><div class="handle">' +
    icon('pulse') +
    'Observed in the current revision</div>' +
    rows.join('') +
    '<p class="small scope-note">These entry points reached this symbol in the selected runs. Observations do not change the static impact count.</p></div>'
  );
}

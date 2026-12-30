// Use the same boundaries as native impact analysis. A path is confined to
// one revision, one named case and one entry scope when those are available.
// Counts describe observed pairs and cannot prove an individual request order.
function recordedScopes(data, revision, label) {
  if (!data?.runtime) return [];
  const runtime = data.runtime;
  const series = runtime.cases || [];
  const scopes = [];
  function collect(run, edges, entry, direct = false) {
    if (!edges.length) return;
    const out = new Map(),
      incoming = new Map();
    for (const edge of edges) {
      append(out, edge.from, edge.to);
      append(incoming, edge.to, edge.from);
    }
    const title = [label, run.label || 'All runs', entry && full(entry), direct && 'Direct calls']
      .filter(Boolean)
      .join(' · ');
    scopes.push({ out, incoming, title, revision, run, direct });
  }
  function otherEdges(run, children) {
    const key = (e) => JSON.stringify([e.from, e.to]);
    const covered = new Set(children.flatMap((child) => child.edges.map(key)));
    collect(
      run,
      run.edges.filter((edge) => !covered.has(key(edge))),
      null,
      true,
    );
  }
  for (const run of series.length ? series : [runtime]) {
    if (!run.flows?.length) collect(run, run.edges);
    else {
      for (const flow of run.flows) collect(run, flow.edges, revision.nodes.get(flow.entry));
      otherEdges(run, run.flows);
    }
  }
  if (series.length && series.reduce((sum, c) => sum + c.runs, 0) < runtime.runs) otherEdges(runtime, series);
  return scopes;
}
let impactScopes;
function recordedPaths(root, reverse = false) {
  if (!delta || !(base?.runtime || head.runtime)) return [];
  impactScopes ??= [...recordedScopes(head, current, 'Current'), ...recordedScopes(base, before, 'Base')];
  const result = [];
  for (const scope of impactScopes) {
    if (measured && measured !== head.runtime && measured.label !== scope.run.label) continue;
    const adjacent = reverse ? scope.incoming : scope.out;
    if (!adjacent.has(root.id)) continue;
    const prev = new Map([[root.id, null]]),
      queue = [root.id];
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const to of adjacent.get(id) || []) {
        if (prev.has(to)) continue;
        prev.set(to, id);
        if (!scope.direct) queue.push(to);
        const status = statuses.get(to);
        if (reverse ? status !== 'recorded' : !['changed', 'added', 'removed'].includes(status)) continue;
        const path = [];
        for (let p = to; p != null; p = prev.get(p)) path.push(scope.revision.nodes.get(p));
        result.push({ title: scope.title, path: reverse ? path : path.reverse() });
        if (result.length >= 20) return result;
      }
    }
  }
  return result;
}
function recordedChains(n) {
  const paths = recordedPaths(n);
  return (
    paths
      .map(
        ({ title, path }) =>
          '<div class="sheet"><div class="handle">' +
          icon('pulse') +
          esc(title) +
          '</div><div class="chain">' +
          path
            .map((v) => btn('open:' + indices.get(v.id), clip(full(v)) + badge(v), 'outline', full(v)))
            .join(icon('arrow')) +
          '</div></div>',
      )
      .join('') ||
    '<div class="note">No recorded path to an edit in this selection. Select All runs to check other cases.</div>'
  );
}
function exposureChanges(a, b) {
  if (!a || !b || (!a.exposures && !b.exposures)) return '';
  const names = (n) =>
    (n.exposures || [])
      .map((e) =>
        [
          e.implementation,
          e.contract,
          e.name,
          e.declaredBy,
          e.address,
          e.action,
          e.project,
          e.registrationFile ? 'registered' : 'inferred',
        ]
          .filter(Boolean)
          .join(' · '),
      )
      .sort();
  const old = names(a),
    next = names(b);
  if (JSON.stringify(old) === JSON.stringify(next)) return '';
  const column = (label, values) =>
    '<div><h4>' +
    label +
    '</h4>' +
    (values.map((value) => '<code>' + esc(value) + '</code>').join('') || 'None') +
    '</div>';
  return (
    '<div class="sheet"><div class="handle">' +
    icon('entry') +
    'Service binding changes</div><div class="rules">' +
    column('Base', old) +
    column('Current', next) +
    '</div></div>'
  );
}

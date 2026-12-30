function source(n, focus) {
  return (
    '<pre>' +
    n.code
      .split(/\r?\n/)
      .map(
        (text, i) =>
          `<span class="line${focus === i + n.line ? ' focus' : ''}"><span class="num">${i + n.line}</span>${esc(text)}</span>`,
      )
      .join('') +
    '</pre>'
  );
}
function section(title, html) {
  return '<div class="section"><h4>' + esc(title) + '</h4>' + html + '</div>';
}
function related(title, list, action = 'drill') {
  return list.length
    ? section(
        title + ' · ' + list.length,
        list.map((v) => item(v, action, v.entry ? v.label : full(v))).join(''),
      )
    : '';
}
function inspector() {
  const n = active(),
    right = $('right');
  let title = mode === 'diff' ? 'Change details' : 'Inspector';
  if (tab === 'scenario') title = 'Run scenario';
  let html = `<div class="bar"><h2>${title}</h2>${btn('hide', icon('close'), '', 'Close inspector')}</div>`;
  if (!n) {
    right.innerHTML = html + empty('Select a symbol');
    return;
  }
  if (tab === 'scenario') {
    right.innerHTML = html + scenarioForm(n);
    return;
  }
  const target = displayTarget(selected);
  const object = target || n;
  const [name, kind] = selected ? describe(selected, n) : [symbolName(n), n.owner];
  html += `<div class="padded"><div class="symbol">${selected ? '<span class="glyph ' + esc(selected.kind) + '">' + icon(selected.kind, 19) + '</span>' : tag(n)}
    ${clip(selected ? kind : n.entry ? n.label : n.owner)}${badge(object)}</div>
    <div class="title">${esc(name)}</div>${path(n, selected?.line)}
    ${projectName(n) ? '<div class="small row">' + icon('repo', 13) + esc(projectName(n)) + '</div>' : ''}
    ${!selected && scopedHits.has(n.id) ? btn('runtime', icon('pulse') + one(scopedHits.get(n.id), 'observed call') + ' · View runtime', 'runtime-link') : ''}
    ${target ? btn('drill:' + indices.get(target.id), 'Open ' + clip(target.label) + icon('arrow'), 'primary wide') : ''}</div>`;
  if (mode === 'diff') {
    right.innerHTML = html + impactPanel(n);
    right.scrollTop = 0;
    return;
  }
  html +=
    '<div class="tabs">' +
    btn('details', 'Details', tab === 'details' ? 'active' : '') +
    btn('source', icon('call', 15) + 'Source', tab === 'source' ? 'active' : '') +
    '</div>';
  if (selected && tab === 'details') html += evidence(n, selected);
  if (tab === 'source') {
    html += source(n, selected?.line);
  } else if (selected && !target) {
    const value = scenario?.outcomes.get(selected);
    if (selected.kind === 'branch') {
      const branch = (arm, label) =>
        `<div class="row"><b>${label}</b>${value === arm ? '<span class="status added">Matched</span>' : ''}</div>` +
          clean(arm ? selected.yes : selected.no)
            .map((s) => `<div class="row"><code>${esc(s.text)}</code></div>`)
            .join('') || '';
      html += section('Condition', `<code>${esc(selected.text)}</code>`);
      html += section(
        'Outcomes',
        branch(true, 'Yes') +
          (!selected.yes.length ? 'Continue' : '') +
          branch(false, 'No') +
          (!selected.no.length ? 'Continue' : ''),
      );
    } else if (selected.kind === 'opaque') {
      html +=
        section(
          'Control flow',
          '<p class="small">This block needs source review. Calls within it are possible dependencies.</p>',
        ) +
        related(
          'Calls',
          flattenSteps(selected.yes)
            .filter((s) => !s.choices?.length)
            .map((s) => current.nodes.get(s.target))
            .filter(Boolean),
        );
    } else if (selected.kind === 'call' && !selected.choices?.length) {
      html += section(
        'Call',
        (selected.contract ? '<code>' + esc(selected.contract) + '</code>' : '') +
          '<p class="small">' +
          esc(selected.binding || 'No implementation could be bound in this source snapshot.') +
          '</p>',
      );
      const observed = (observedOut.get(n.id) || []).filter((e) => !n.targets.includes(e.to));
      if (observed.length)
        html += section(
          'Runtime only in this method',
          '<p class="small">These calls were observed in the method. The probe cannot tie them to this exact statement.</p>' +
            observed
              .map((edge) => item(current.nodes.get(edge.to), 'drill', full(current.nodes.get(edge.to))))
              .join(''),
        );
    }
    html += section(
      'At line ' + selected.line,
      '<code>' + esc(n.code.split(/\r?\n/)[selected.line - n.line]?.trim()) + '</code>',
    );
  } else {
    if (target)
      html += section(
        'Implementation',
        path(target) +
          '<div class="small">' +
          esc(
            scenario?.chosenCalls.get(selected)
              ? 'Scenario selection. All candidates remain in the impact analysis.'
              : selected.binding,
          ) +
          '</div>',
      );
    else if (n.entry && symbolName(n) !== n.label)
      html += section('Handler', '<code>' + esc(n.owner + '.' + symbolName(n)) + '</code>');
    html += exposurePanel(object);
    if (!object.group)
      html += section(
        'Parameters',
        object.parameters
          .map((p) => `<div class="row"><code>${esc(p.type)}</code>${esc(p.name)}</div>`)
          .join('') || '<span class="small">No parameters</span>',
      );
    html +=
      related(
        'Calls',
        object.targets.map((id) => current.nodes.get(id)).filter((v) => !v.group),
      ) +
      related(
        'Dependencies',
        object.targets.map((id) => current.nodes.get(id)).filter((v) => v.group),
      ) +
      related('Called by', current.callers.get(object.id) || [], 'open');
    const extraCallees = (observedOut.get(object.id) || [])
      .filter((e) => !object.targets.includes(e.to))
      .map((e) => current.nodes.get(e.to));
    html += related('Runtime only', extraCallees);
    if (!object.targets.length && !current.callers.has(object.id) && !extraCallees.length)
      html += section('Connections', '<p class="small">No internal calls found.</p>');
  }
  right.innerHTML = html;
  right.scrollTop = 0;
  if (tab === 'source') right.querySelector('.focus')?.scrollIntoView({ block: 'nearest' });
}
// Bounded line LCS. Large replacements use linear prefix/suffix trimming.
function lineDiff(a, b) {
  const A = a ? a.code.split(/\r?\n/) : [],
    B = b ? b.code.split(/\r?\n/) : [];
  let i = 0,
    j = 0,
    m = A.length,
    n = B.length;
  const rows = [];
  const emit = (op, x, y, text) =>
    rows.push(
      `<span class="line ${op === '+' ? 'add' : op === '-' ? 'del' : ''}"><span class="num">${x}</span><span class="num">${y}</span><i>${op}</i>${esc(text)}</span>`,
    );
  const same = () => emit(' ', a.line + i, b.line + j++, A[i++]);
  while (i < m && j < n && A[i] === B[j]) same();
  while (m > i && n > j && A[m - 1] === B[n - 1]) {
    m--;
    n--;
  }
  const table = [];
  if ((m - i) * (n - j) <= 500000 && m > i && n > j) {
    table[m] = new Uint32Array(n + 1);
    for (let x = m - 1; x >= i; x--) {
      const row = (table[x] = new Uint32Array(n + 1));
      for (let y = n - 1; y >= j; y--)
        row[y] = A[x] === B[y] ? 1 + table[x + 1][y + 1] : Math.max(table[x + 1][y], row[y + 1]);
    }
  }
  while (i < m || j < n) {
    if (i < m && j < n && A[i] === B[j]) same();
    else if (i < m && (j === n || !table.length || table[i + 1][j] >= table[i][j + 1]))
      emit('-', a.line + i, '', A[i++]);
    else emit('+', '', b.line + j, B[j++]);
  }
  while (i < A.length) same();
  return '<pre>' + rows.join('') + '</pre>';
}
function reachable(root, g, reverse) {
  if (!g?.nodes.has(root.id)) return [];
  const seen = new Set([root.id]),
    queue = [g.nodes.get(root.id)],
    found = [];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    for (const child of reverse ? g.callers.get(n.id) || [] : n.targets.map((id) => g.nodes.get(id))) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      queue.push(child);
      if (reverse ? child.entry : ['added', 'removed', 'changed'].includes(status(child)))
        found.push(all.get(child.id));
    }
  }
  return found;
}
function both(n, reverse) {
  return [...new Set([current, before].flatMap((g) => reachable(n, g, reverse)))];
}
function impactPanel(n) {
  const root = current.nodes.get(n.id);
  const upstream = both(n, true),
    downstream = both(n, false);
  return (
    (root
      ? '<div style="padding:0 20px 20px">' +
        btn('view', icon('map') + 'Open code map', 'outline wide') +
        '</div>'
      : '') +
    related('Affected entry points', upstream, 'open') +
    related(
      'Observed callers',
      [...new Set(recordedPaths(n, true).map((row) => all.get(row.path[0].id)))],
      'open',
    ) +
    related('Changes downstream', downstream, 'open') +
    exposurePanel(n) +
    section(
      'Review scope',
      '<p class="small">Static impact follows possible calls and dependencies in each revision. Observed callers add evidence from recorded links. Counts do not establish the order of one request.</p>',
    )
  );
}
// Keep the revisions separate. Combining their edges can manufacture a path
// that never existed. BFS records one shortest witness per reachable edit.
function impactPaths(root) {
  const found = new Map();
  for (const [g, label] of [
    [current, 'Current'],
    [before, 'Base'],
  ]) {
    if (!g?.nodes.has(root.id)) continue;
    const prev = new Map([[root.id, null]]),
      queue = [root.id];
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const to of g.nodes.get(id).targets) {
        if (prev.has(to)) continue;
        prev.set(to, id);
        queue.push(to);
        if (found.has(to) || !['added', 'removed', 'changed'].includes(statuses.get(to))) continue;
        const path = [];
        for (let p = to; p != null; p = prev.get(p)) path.push(g.nodes.get(p));
        found.set(to, { path: path.reverse(), label });
        if (found.size === 20) break;
      }
      if (found.size === 20) break;
    }
    if (found.size === 20) break;
  }
  return [...found.values()]
    .map(
      ({ path, label }) =>
        '<div class="sheet"><div class="handle">' +
        icon('map') +
        label +
        (path.some((n) => n.group) ? ' dependency path' : ' call path') +
        '</div><div class="chain">' +
        path
          .map((n) => btn('open:' + indices.get(n.id), clip(full(n)) + badge(n), 'outline', full(n)))
          .join(icon('arrow')) +
        '</div></div>',
    )
    .join('');
}
function ruleSummary(a, b) {
  if (!a || !b || a.fingerprint === b.fingerprint) return '';
  const rules = (list, kind) =>
    list.flatMap((s) => [
      ...(s.kind === kind ? [s.text] : []),
      ...rules(s.yes || [], kind),
      ...rules(s.no || [], kind),
    ]);
  let html = '';
  for (const [kind, title] of [
    ['branch', 'Conditions'],
    ['return', 'Return expressions'],
    ['throw', 'Exceptions'],
  ]) {
    const old = rules(a.steps, kind),
      next = rules(b.steps, kind);
    if (JSON.stringify(old) === JSON.stringify(next)) continue;
    const terms = (values) =>
      values.length
        ? values.map((s) => '<code>' + esc(s) + '</code>').join('')
        : '<span class="small">None</span>';
    html +=
      '<div class="sheet"><div class="handle">' +
      icon(kind) +
      title +
      '</div><div class="rules"><div><h4>Base</h4>' +
      terms(old) +
      '</div><div><h4>Current</h4>' +
      terms(next) +
      '</div></div></div>';
  }
  return html;
}

function drawDiff(n) {
  const area = $('diff');
  if (!n) {
    area.innerHTML = empty('No changes detected');
    return;
  }
  const a = before.nodes.get(n.id),
    b = current.nodes.get(n.id);
  const plus = (b?.targets || []).filter((id) => !a?.targets.includes(id));
  const minus = (a?.targets || []).filter((id) => !b?.targets.includes(id));
  let html = '<div class="row"><h2>' + esc(full(n)) + '</h2>' + badge(n) + '</div>' + path(n);
  if (status(n) === 'impacted') {
    html +=
      '<div class="note">This symbol has unchanged logic but can reach edited code. Select a dependency to inspect the change.</div>';
    html += impactPaths(n);
  }
  if (status(n) === 'recorded') {
    html +=
      '<div class="note">A test recorded links from this caller to edited code. The static graph alone did not reach that edit. Counts can combine several invocations.</div>';
    html += recordedChains(n);
  }
  if (a && b && full(a) !== full(b))
    html += '<div class="note">' + esc(full(a)) + ' → ' + esc(full(b)) + '</div>';
  html += exposureChanges(a, b) + dispatchSummary(a, b) + ruleSummary(a, b) + observedImpact(n);
  for (const [ids, word] of [
    [plus, 'Added'],
    [minus, 'Removed'],
  ])
    if (ids.length)
      html +=
        '<div class="sheet"><div class="handle">' +
        word +
        ' calls</div>' +
        ids.map((id) => item(all.get(id), 'open', full(all.get(id)))).join('') +
        '</div>';
  html +=
    '<div class="sheet"><div class="handle">' +
    icon('diff') +
    'Base → Current' +
    (a?.code === b?.code ? '<span class="small push">Source unchanged</span>' : '') +
    '</div>' +
    lineDiff(a, b) +
    '</div>';
  area.innerHTML = html;
  area.scrollTop = 0;
}

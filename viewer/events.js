document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (!button) return;
  const [action, value] = button.dataset.action.split(':'),
    i = Number(value);
  switch (action) {
    case 'catalog-tests':
      catalogState.entries = { group: '', project: '', page: 0, tests: !catalogState.entries.tests };
      catalog();
      break;
    case 'catalog-reset':
      catalogState[lens] = { group: '', project: '', page: 0 };
      $('search').value = '';
      render();
      break;
    case 'catalog-prev':
    case 'catalog-next':
      catalogState[lens].page += action === 'catalog-next' ? 1 : -1;
      catalog();
      break;
    case 'runtime':
      mode = 'runtime';
      navigate(
        hits.has(active()?.id)
          ? active()
          : head.nodes.find((n) => n.entry && hits.has(n.id)) || head.nodes.find((n) => hits.has(n.id)),
      );
      break;
    case 'observed':
      mode = 'runtime';
      navigate(nodes[i]);
      break;
    case 'inspect':
      runtimePanel(nodes[i]);
      showPanel();
      break;
    case 'code': {
      const prefix = runtimePaths.get(nodes[i].id)?.slice(0, -1);
      mode = 'map';
      trail = prefix || [];
      navigate(nodes[i], trail.length > 0);
      break;
    }
    case 'lens':
      lens = value;
      $('search').value = '';
      render();
      if (overlay()) showPanel(false);
      break;
    case 'project':
      projectPanel(i);
      if (overlay()) showPanel();
      $('diff').scrollTop = 0;
      break;
    case 'relation':
      relationship(i);
      showPanel();
      break;
    case 'registration':
      registrationPanel(i);
      showPanel();
      break;
    case 'overview':
      lens = 'components';
      if (mobile()) main.classList.add('hide-left');
      mode = 'overview';
      selected = null;
      tab = 'details';
      scenario = null;
      if (overlay()) showPanel(false);
      render();
      break;
    case 'group':
      overviewSelection = groups[i];
      highlight(overviewSelection);
      overviewPanel(overviewSelection);
      showPanel();
      break;
    case 'open':
      navigate(nodes[i]);
      break;
    case 'drill':
      navigate(nodes[i], true);
      break;
    case 'crumb':
      trail = trail.slice(0, i + 1);
      selected = null;
      tab = 'details';
      render();
      break;
    case 'pick':
      selected = i ? steps[i] : null;
      tab = 'details';
      showPanel();
      for (const el of world.querySelectorAll('.node'))
        el.classList.toggle('selected', +el.dataset.step === i);
      inspector();
      break;
    case 'details':
    case 'source':
      tab = action;
      inspector();
      break;
    case 'dismiss':
      $('about').close();
      break;
    case 'hide':
      showPanel(false);
      break;
    case 'view':
    case 'map':
      mode = 'map';
      navigate(current.nodes.get(active()?.id) || first);
      break;
    case 'diff':
      mode = 'diff';
      navigate(
        statuses.has(active()?.id)
          ? active()
          : nodes.find((n) => status(n) === 'changed') || nodes.find(status),
      );
      break;
    case 'in':
      scaleTo(zoom * 1.2);
      break;
    case 'out':
      scaleTo(zoom / 1.2);
      break;
    case 'reset':
      scaleTo(1);
      break;
    case 'fit':
      fit();
      break;
    case 'clear':
      scenario = null;
      draftId = null;
      render();
      break;
    case 'simulate':
      try {
        const data = JSON.parse(draft);
        if (!data || Array.isArray(data) || typeof data !== 'object') throw Error('Enter a JSON object.');
        const root = scenario?.root || active();
        const oldRoot = before?.nodes.get(root.id);
        const previous = oldRoot ? simulate(oldRoot, structuredClone(data), before) : null;
        scenario = { root, previous, ...simulate(root, data, current) };
        trail = [root];
        selected = null;
        render();
      } catch (err) {
        $('error').textContent = err.message;
      }
      break;
    case 'trace':
      trail = nodes[i] === scenario.root ? [scenario.root] : [scenario.root, nodes[i]];
      selected = null;
      render();
      if (overlay()) showPanel(false);
      break;
  }
});
document.addEventListener('keydown', (e) => {
  if ($('about').open) return;
  if (e.key === 'Escape') {
    if (e.target === $('search')) {
      $('search').value = '';
      $('search').oninput();
      $('search').blur();
    } else if (!main.classList.contains('hide-right') && overlay()) showPanel(false);
    else if (mobile()) main.classList.add('hide-left');
    else if (selected) {
      world.querySelector('button[data-action="pick:0"]')?.click();
    }
    return;
  }
  if (e.target.matches('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    main.classList.remove('hide-left');
    if (mobile()) showPanel(false);
    $('search').focus();
  }
  if (mode === 'map' && e.key === '0') fit();
});
// A CI index can link directly into a downloaded file. Only look up IDs
// already present in the report. The fragment never supplies source or code.
function openFragment() {
  const match = /^#(symbol|changes|runtime|entries|dependencies)(?:=(.*))?$/.exec(location.hash);
  if (!match) return false;
  const name = match[1];
  let id;
  try {
    id = match[2] && decodeURIComponent(match[2]);
  } catch {
    return false;
  }
  let target;
  if (name === 'symbol' && current.nodes.has(id)) {
    mode = 'map';
    target = current.nodes.get(id);
  } else if (name === 'changes' && delta) {
    mode = 'diff';
    target = statuses.has(id)
      ? all.get(id)
      : nodes.find((n) => status(n) === 'changed') || nodes.find(status);
  } else if (name === 'runtime' && measured) {
    mode = 'runtime';
    target = hits.has(id)
      ? current.nodes.get(id)
      : head.nodes.find((n) => n.entry && hits.has(n.id)) || head.nodes.find((n) => hits.has(n.id));
  } else if ((name === 'entries' && entryRows.length) || (name === 'dependencies' && dependencyRows.length)) {
    mode = 'overview';
    lens = name;
  } else return false;
  $('search').value = '';
  if (mode === 'overview') {
    scenario = selected = null;
    tab = 'details';
    if (mobile()) main.classList.add('hide-left');
    if (overlay()) showPanel(false);
    render();
  } else navigate(target);
  return true;
}
window.addEventListener('hashchange', openFragment);
if (!openFragment()) render();

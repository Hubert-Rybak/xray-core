document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (!button) return;
  const [action, value] = button.dataset.action.split(':'),
    i = Number(value);
  switch (action) {
    case 'overview':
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
        if (!data || Array.isArray(data) || typeof data !== 'object')
          throw Error('Enter a JSON object.');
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
      tree();
      $('search').blur();
    } else if (!main.classList.contains('hide-right') && overlay()) showPanel(false);
    else if (mobile()) main.classList.add('hide-left');
    else if (selected) {
      world.querySelector('button[data-action="pick:0"]')?.click();
    }
    return;
  }
  if (e.target.matches('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    main.classList.remove('hide-left');
    if (mobile()) showPanel(false);
    $('search').focus();
  }
  if (mode === 'map' && e.key === '0') fit();
});
render();

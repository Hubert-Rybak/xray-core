// Manual decisions are local to the scenario, call site and selected
// construction. A shared implementation need not have the same dependencies.
const pickedTargets = new Map(),
  pickedSites = new Map();

function uniqueMatch(items, test) {
  const values = items.map(test);
  if (!values.every((x) => typeof x === 'boolean')) return;
  if (values.filter(Boolean).length === 1) return items[values.indexOf(true)];
}
function siteKey(site) {
  return JSON.stringify([site.site, site.implementation, site.guard, site.components]);
}
function selectChoice(n, s, env, parent) {
  const ordinal = flattenSteps(n.steps)
    .filter((x) => x.choices?.length)
    .indexOf(s);
  const key = JSON.stringify([n.id, s.contract, s.text, ordinal, parent?.site]);
  const picked = s.choices.find((c) => c.target === pickedTargets.get(key));
  const guard = (origin) => evaluate(origin.when, env);
  // A single true predicate cannot rule out another unknown factory branch.
  const factory = uniqueMatch(s.choices, (c) => {
    if (!c.origins?.length) return;
    const values = c.origins.map(guard);
    if (values.every((x) => typeof x === 'boolean')) return values.some(Boolean);
  });
  const supplied = (c) => parent?.site && c.origins?.filter((o) => o.parent === parent.site);
  const argument = parent?.site && uniqueMatch(s.choices, (c) => !!supplied(c)?.length);
  const automatic = factory || argument;
  const binding = s.choices.find((c) => c.target === s.target) || picked || automatic;
  const origins = binding?.origins || [];
  const matches = binding && supplied(binding);
  const inherited = matches?.length === 1 && matches[0];
  const known = uniqueMatch(origins, guard) || inherited;
  const sites = origins.filter((o) => o.site && !o.parent);
  const chosen = sites.find((o) => siteKey(o) === pickedSites.get(key));
  return {
    key,
    n,
    s,
    binding,
    picked,
    automatic,
    sites,
    chosen,
    known,
    site: chosen || known,
    byArgument: !!argument && !factory,
    supplied,
  };
}
function siteName(site) {
  const parts = (site.components || [site.implementation]).map((name) => name.split('.').at(-1));
  return parts.join(' + ') + ' · ' + site.line;
}
function scenarioChoices() {
  if (!scenario?.dispatches.length) return '';
  const pickers = scenario.dispatches
    .map((choice, i) => {
      const { n, s, picked, automatic, byArgument, supplied, chosen, known, sites } = choice;
      let html = '';
      if (!s.target) {
        const options = s.choices
          .map((c) => {
            const v = current.nodes.get(c.target);
            const calls = seenCalls(n.id, c.target);
            const hint = supplied(c)?.length ? ' · constructor argument' : '';
            return (
              '<option value="' +
              indices.get(c.target) +
              '"' +
              (picked === c ? ' selected' : '') +
              '>' +
              esc(full(v)) +
              hint +
              (calls ? ' · ' + esc(calls) + '× observed' : '') +
              '</option>'
            );
          })
          .join('');
        html +=
          '<label class="dispatch-picker">' +
          esc(full(n)) +
          ' · ' +
          esc(s.line) +
          '<select data-dispatch="' +
          i +
          '"><option value="">' +
          (automatic
            ? (byArgument ? 'Constructor · ' : 'Factory · ') + esc(full(current.nodes.get(automatic.target)))
            : 'Stop at unresolved call') +
          '</option>' +
          options +
          '</select></label>';
      }
      if (sites.length) {
        const options = sites
          .map(
            (o, j) =>
              '<option value="' +
              j +
              '"' +
              (chosen === o ? ' selected' : '') +
              '>' +
              esc(siteName(o)) +
              '</option>',
          )
          .join('');
        html +=
          '<label class="dispatch-picker">Construction in ' +
          esc(sites[0].via) +
          '<select data-site="' +
          i +
          '"><option value="">' +
          (known ? 'Inferred · ' + esc(siteName(known)) : 'Leave construction open') +
          '</option>' +
          options +
          '</select></label>';
        const site = chosen || known;
        if (site)
          html +=
            '<details class="origin"><summary>Selected arguments · line ' +
            esc(site.line) +
            '</summary>' +
            path(site) +
            (site.guard ? '<div>If <code>' + esc(site.guard) + '</code></div>' : '') +
            (site.components || []).map((c) => '<div>' + esc(c) + '</div>').join('') +
            '</details>';
      }
      return html;
    })
    .join('');
  return (
    '<div class="dispatches"><h4>Implementation choices</h4>' +
    '<p class="small">Choose a target or construction to explore a possible path. Selections and inferred constructor arguments are assumptions.</p>' +
    pickers +
    '</div>'
  );
}
$('right').addEventListener('change', (e) => {
  if (!scenario) return;
  const { dispatch, site } = e.target.dataset;
  if (dispatch == null && site == null) return;
  const choice = scenario.dispatches[Number(dispatch ?? site)];
  const value = e.target.value;
  pickedSites.delete(choice.key);
  if (dispatch != null) {
    if (value === '') pickedTargets.delete(choice.key);
    else pickedTargets.set(choice.key, nodes[Number(value)].id);
  } else if (value !== '') pickedSites.set(choice.key, siteKey(choice.sites[Number(value)]));
  $('right').querySelector('[data-action="simulate"]').click();
});

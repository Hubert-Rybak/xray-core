// Interpret a small data-only expression language. Undefined means unknown.
// Property reads never walk the prototype chain.
const results = Symbol('call results');
function evaluate(e, env) {
  if (!e) return undefined;
  if (e.literal) return e.isNull ? null : e.value;
  if (e.result != null) return env[results]?.get(e.result);
  if (e.path) {
    let value = env;
    for (const key of e.path.split('.')) {
      if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
      value = value[key];
    }
    return value;
  }
  const a = evaluate(e.left, env);
  if (e.op === '&&' && a === false) return false;
  if (e.op === '||' && a === true) return true;
  const b = evaluate(e.right, env);
  if (b === undefined) return undefined;
  if (e.op === '!') return typeof b === 'boolean' ? !b : undefined;
  if (e.op === '-' && !('left' in e)) return typeof b === 'number' ? -b : undefined;
  if (a === undefined) return undefined;
  if (['==', '!='].includes(e.op)) {
    if (a !== null && b !== null && (typeof a !== typeof b || typeof a === 'object')) return undefined;
    return e.op === '==' ? a === b : a !== b;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    if (e.op === '&&') return a && b;
    if (e.op === '||') return a || b;
  }
  if (typeof a !== 'number' || typeof b !== 'number') return undefined;
  switch (e.op) {
    case '<':
      return a < b;
    case '>':
      return a > b;
    case '<=':
      return a <= b;
    case '>=':
      return a >= b;
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
  }
}
function sample(n) {
  const obj = Object.create(null);
  for (const p of n.parameters) {
    if (Object.hasOwn(p, 'example')) obj[p.name] = p.example;
  }
  function visit(e, guess = true, depth = 0) {
    if (!e) return;
    if (e.path) {
      const parts = e.path.split('.');
      if (depth && !n.parameters.some((p) => p.name === parts[0])) return;
      let cursor = obj;
      for (const part of parts.slice(0, -1)) {
        if (!cursor || typeof cursor !== 'object') return;
        cursor = cursor[part] ??= Object.create(null);
      }
      if (cursor && typeof cursor === 'object') cursor[parts.at(-1)] ??= guess;
    }
    const fallback = ['&&', '||', '!'].includes(e.op) ? true : 1;
    visit(e.left, e.right?.literal ? e.right.value : fallback, depth);
    visit(e.right, e.left?.literal ? e.left.value : fallback, depth);
  }
  const seen = new Set();
  function inspect(steps, depth) {
    for (const s of steps) {
      if (s.kind === 'branch') visit(s.expr, true, depth);
      if (s.callback?.when) visit(s.callback.when, true, depth);
      for (const choice of s.choices || [])
        for (const site of choice.origins || []) visit(site.when, true, depth);
      if (s.yes) inspect(s.yes, depth);
      if (s.no) inspect(s.no, depth);
      if (s.target && !s.dependency && depth < 3 && !seen.has(s.target)) {
        seen.add(s.target);
        const child = current.nodes.get(s.target);
        if (
          s.callback?.captures ||
          child.parameters.every((p) => n.parameters.some((parent) => parent.name === p.name))
        )
          inspect(child.steps, depth + 1);
      }
    }
  }
  inspect(n.steps, 0);
  for (const p of n.parameters) {
    if (!Object.hasOwn(obj, p.name)) obj[p.name] = Object.create(null);
  }
  return JSON.stringify(obj, null, 2);
}
function simulate(root, input, revision) {
  const visits = new Map(),
    outcomes = new Map(),
    chosenCalls = new Map(),
    log = [],
    dispatches = new Map(),
    stack = new Set();
  let budget = 2000;
  function run(n, env, output, parent) {
    if (stack.has(n.id) || stack.size >= 32) {
      log.push([n, 'Recursion limit', 'unknown']);
      return 'unknown';
    }
    stack.add(n.id);
    env[results] = new Map();
    if (!visits.has(n.id)) visits.set(n.id, new Set());
    function walk(list) {
      for (const s of list) {
        if (--budget < 0) return 'limit';
        visits.get(n.id).add(s);
        if (s.kind === 'branch') {
          const result = evaluate(s.expr, env);
          const known = typeof result === 'boolean';
          outcomes.set(s, known ? result : null);
          log.push([n, s.text, known ? (result ? 'yes' : 'no') : 'unknown']);
          if (!known) return 'unknown';
          const exit = walk(result ? s.yes : s.no);
          if (exit) return exit;
        } else if (s.kind === 'call' && s.dependency) {
          log.push([n, s.text + ' · dependency only', 'skipped']);
        } else if (s.kind === 'call' && (s.target || s.choices?.length)) {
          let target = s.target,
            binding,
            site;
          if (s.choices?.length) {
            const decision = selectChoice(n, s, env, parent);
            if (!target || decision.sites.length) dispatches.set(decision.key, decision);
            binding = decision.binding;
            site = decision.site;
            if (!target) {
              // One source line can execute more than once. Only draw a
              // chosen target when all visits to this step agree.
              const prior = chosenCalls.get(s);
              const assumed = !!decision.picked || decision.byArgument;
              if (!binding || (chosenCalls.has(s) && prior?.target !== binding.target))
                chosenCalls.set(s, null);
              else chosenCalls.set(s, { target: binding.target, assumed: assumed || prior?.assumed });
              if (!binding) {
                log.push([n, s.text + ' · multiple possible targets', 'unknown']);
                return 'unknown';
              }
              target = binding.target;
              const inferred = decision.byArgument && !decision.picked;
              log.push([
                n,
                'Use ' + full(revision.nodes.get(target)) + (inferred ? ' · constructor argument' : ''),
                decision.picked || inferred ? 'assumed' : 'factory',
              ]);
            }
            if (decision.chosen) log.push([n, 'Construct with ' + siteName(site), 'assumed']);
          }
          if (s.callback?.conditional) {
            const invoke = evaluate(s.callback.when, env);
            const label = s.callback.via + ' invokes ' + s.callback.parameter;
            if (invoke === false) {
              visits.get(n.id).delete(s);
              log.push([n, label, 'no']);
              continue;
            }
            log.push([n, label, invoke === true ? 'yes' : 'assumed']);
          }
          const args = Object.create(null);
          const expressions = binding?.args || s.args;
          if (s.callback?.captures) Object.assign(args, env);
          for (const [name, expr] of Object.entries(expressions || {})) args[name] = evaluate(expr, env);
          const child = revision.nodes.get(target);
          const returned = {};
          const exit = run(
            child,
            expressions || s.callback?.captures ? args : { ...env },
            returned,
            site || parent,
          );
          if (s.result != null) env[results].set(s.result, returned.value);
          if (exit === 'throw' || exit === 'limit') return exit;
          if (exit === 'unknown') log.push([n, 'Assume ' + child.label + ' completes', 'assumed']);
        } else if (s.kind === 'assign') {
          const keys = s.name.split('.');
          let cursor = env;
          for (const k of keys.slice(0, -1))
            cursor = cursor && Object.hasOwn(cursor, k) ? cursor[k] : undefined;
          if (cursor && typeof cursor === 'object' && keys.at(-1) !== '__proto__')
            cursor[keys.at(-1)] = evaluate(s.expr, env);
        } else if (s.kind === 'opaque') {
          log.push([n, 'Review this block at line ' + s.line, 'unknown']);
          return 'unknown';
        } else if (s.kind === 'throw' || s.kind === 'return') {
          if (s.kind === 'return') output.value = evaluate(s.expr, env);
          log.push([n, s.text, s.kind]);
          return s.kind;
        }
      }
    }
    const result = walk(n.steps);
    stack.delete(n.id);
    return result;
  }
  if (run(root, input, {}) === 'limit') log.push([root, 'Step limit reached', 'unknown']);
  return { visits, outcomes, chosenCalls, log, dispatches: [...dispatches.values()] };
}
function traceRows(run, interactive) {
  return (
    run.log
      .map(
        ([v, text, outcome]) => `<div class="result">
    ${interactive ? btn('trace:' + indices.get(v.id), clip(symbolName(v)) + icon('arrow', 13), 'small') : '<div class="small">' + esc(symbolName(v)) + '</div>'}
    <span class="status ${outcome === 'yes' ? 'added' : outcome === 'unknown' ? 'changed' : 'impacted'}">${esc(outcome)}</span> ${esc(text)}</div>`,
      )
      .join('') || '<p class="small">No decisions or explicit exits.</p>'
  );
}
function comparison() {
  if (!before) return '';
  const baseRun = scenario.previous;
  if (!baseRun) return '<div class="note">This symbol is new. No base trace is available.</div>';
  // Match by position only until the first divergence. The same method
  // can be reached multiple times with different arguments.
  const a = baseRun.log,
    b = scenario.log;
  let i = 0;
  while (i < a.length && i < b.length && a[i][0].id === b[i][0].id && a[i][2] === b[i][2]) {
    // A changed threshold can still produce the same answer for this input.
    if (['return', 'throw', 'factory', 'assumed'].includes(a[i][2]) && a[i][1] !== b[i][1]) break;
    i++;
  }
  const line = (r) =>
    r ? '<strong>' + esc(r[2]) + '</strong> · ' + esc(symbolName(r[0])) + ' · ' + esc(r[1]) : 'End of trace';
  const difference =
    i === a.length && i === b.length
      ? a.some((row) => ['unknown', 'assumed', 'skipped'].includes(row[2]))
        ? '<div class="note">No difference in the estimated steps. Some behavior remains unverified.</div>'
        : '<div class="note">Same estimated branch outcomes and exit expressions for this input.</div>'
      : `<div class="note"><h4>First outcome difference</h4>
        <div class="contrast"><span class="status removed">Base</span> ${line(a[i])}</div>
        <div class="contrast"><span class="status added">Current</span> ${line(b[i])}</div></div>`;
  return (
    difference +
    '<details><summary>' +
    icon('right') +
    'Full base trace</summary>' +
    traceRows(baseRun, false) +
    '</details>'
  );
}
let draft = '',
  draftId;
function scenarioForm(n) {
  const root = scenario?.root || n;
  if (root.id !== draftId) {
    pickedTargets.clear();
    pickedSites.clear();
    draft = sample(root);
    draftId = root.id;
  }
  return `<div class="padded"><h3>${esc(full(root))}</h3>
  <p class="small">Edit the JSON input to explore simple conditions. This estimate skips external calls and uses JavaScript numbers. It never executes source code.</p>
  <textarea id="input" aria-label="Scenario input" spellcheck="false">${esc(draft)}</textarea>
  <div class="row">${btn('simulate', icon('play') + 'Trace path', 'primary')}${btn('clear', 'Clear', 'outline')}${btn('details', 'Details', 'small')}</div>
  <div id="error" class="error" role="alert"></div>
  ${scenarioChoices()}
  ${
    scenario
      ? `${comparison()}<div class="note">Highlighted steps are possible with this input. Unknown conditions stop that flow. Calls can have other side effects.</div>
  <h4>Current trace · ${one(scenario.visits.size, 'symbol')}</h4>
  ${traceRows(scenario, true)}`
      : ''
  }</div>`;
}
$('scenario').onclick = () => {
  if (mode !== 'map') {
    mode = 'map';
    render();
  }
  tab = 'scenario';
  showPanel();
  inspector();
};
$('right').addEventListener('input', (e) => {
  if (e.target.id === 'input') draft = e.target.value;
});

# Write an Xray provider

A provider translates source into a graph. The core owns comparison, traversal, packaging and rendering. Providers can use any language or compiler API. They communicate through files, so they do not have to link against Blood.

[Example provider](examples/providers/python) · [JSON Schema](schema/snapshot-v1.schema.json) · [Conformance checker](scripts/check_snapshot.py)

## 1. Implement the executable

Choose a stable lowercase ID matching `[a-z][a-z0-9_-]*`. Name the executable `xray-provider-ID`. Xray passes exactly three arguments after the executable name.

```text
xray-provider-ID SOURCE_DIR OUTPUT.json DISPLAY_NAME
```

- Read source under the given directory. The CLI passes an absolute source path. Treat analyzed files as data. Avoid executing application code, dependency installers or project build tasks.
- Write a single UTF-8 snapshot to the supplied output file and return zero. Write diagnostics to stderr. Exit nonzero on failure. Xray stages the snapshot and leaves an existing destination alone when the provider fails.
- Use deterministic ordering. A `map` with a base invokes the same executable twice, once per tree. A `render` consumes saved snapshots and never invokes a provider.

The [Python example](examples/providers/python/xray-provider-python) shows the whole interface. Try a standalone implementation with an explicit path.

```bash
./build.sh
build/xray scan --provider ./examples/providers/python/xray-provider-python \
  examples/providers/python/sample shipping.json
build/xray render shipping.json shipping.html
```

## 2. Produce a v1 snapshot

The minimum useful example below describes one command with a return value. The viewer reads the supplied labels. It treats IDs as opaque identifiers.

```json
{
  "version": 1,
  "provider": "example",
  "language": "Python",
  "name": "Billing",
  "files": 1,
  "warnings": [],
  "nodes": [{
    "id": "billing.py::main",
    "fingerprint": "sum-v1",
    "entry": "CLI",
    "entryGroup": "Commands",
    "symbol": "main",
    "label": "Calculate invoice",
    "owner": "billing",
    "file": "billing.py",
    "line": 6,
    "code": "def main(total): return total",
    "parameters": [{"name": "total", "type": "int", "example": 120}],
    "targets": [],
    "steps": [{"kind":"return","text":"total","line":6,"expr":{"path":"total"}}]
  }]
}
```

### Identities and display

| Field | Meaning |
| --- | --- |
| `version` | Integer 1. Unknown versions fail the native graph check. |
| `provider`, `language` | Stable provider ID and human-readable language. Emit both for new providers. Older v1 snapshots may omit them. The core rejects diffs when both IDs are present and disagree. |
| `name`, `files`, `warnings` | Display name, number of inspected files and human-readable analysis warnings. |
| `nodes[].id` | Unique, nonempty string stable across line moves. Include enough context to disambiguate overloads. |
| `fingerprint` | Deterministic digest of relevant tokens and bindings. The core also compares `entry` and `targets`. Avoid hashing source locations or unrelated trivia. |
| `entry` | Short tag such as `GET`, `CLI` or `EVENT`. Use an empty string for internal symbols. |
| `entryGroup` | Optional explorer heading for entry points, such as “Commands”. The fallback is “Entry points”. |
| `label`, `symbol`, `owner` | Flow label, optional implementation name and enclosing component. The viewer groups internal symbols by owner and file. |
| `file`, `line`, `code` | Repository-relative path, one-based first source line and corresponding source excerpt. All step line numbers are absolute within the file. |
| `parameters` | Name and display type for each parameter. An optional primitive `example` seeds the scenario editor. |
| `targets` | Distinct direct internal callees in first-use order, including nested branches. Every target must exist in the same graph. |
| `steps` | Ordered control flow for this symbol. Use an empty array when only the symbol is available. |

### Steps and expressions

Each step has `kind`, `text` and `line`. Additional fields depend on the kind.

| Kind | Fields and behavior |
| --- | --- |
| `call` | Optional internal `target`, `binding` explanation, `args` keyed by formal parameter name and integer `result` key. Omit the target for external calls. An absent args object forwards the current environment to a handler. An empty object supplies no arguments. |
| `branch` | Required `yes` and `no` step arrays, either of which may be empty. Optional `expr` for the decision. |
| `return`, `throw` | End the path. A return may provide an `expr` to a caller. |
| `assign` | Destination `name` and optional `expr`. |
| `opaque` | Required `yes` array of possible calls for source review. The scenario stops at this block. |

Represent expressions as data. Use a dot-separated `path`, a prior call's `result` key, `literal: true` with a primitive `value` or `isNull: true`, or an `op` with `left` and `right` expressions. Unary `!` and `-` use only `right`. Binary operators are `== != < <= > >= && || + - *`. Leave unsupported expressions absent or null. The viewer does not evaluate arbitrary source strings.

### Optional project and dispatch evidence

These fields extend v1. A provider can omit them independently.

- `projects[]` has `id`, `name`, `files` and `references` (an array of project IDs). Use `nodes[].project` for ownership. Keep build references separate from call targets.
- `registrations[]` represents declared services. Each declaration needs `service`, `lifetime`, `file` and `line`. Supply `implementation`, `key`, `project`, `via` (declaring method), `conditional`, `guard`, `openGeneric` and one-based `order` when known. A declaration gives the user a source location and evidence for a binding.
- A call can supply `contract` and a nonempty `choices` array. Each choice contains a distinct internal `target`, a `binding` explanation and optional `registrations` in the same format as above. For one bound choice, set the call's `target` to that same ID. Omit the call's `target` when several choices remain. Include **all** candidate IDs in the node's `targets`, deduplicated in first-use order. The viewer can then show alternatives and the impact pass can traverse all of them.
- Include meaningful changes in dispatch metadata in `fingerprint` even when the caller's tokens are unchanged. Exclude line shifts, runtime counts and labels. The viewer compares candidate details when the symbol has changed.

### Optional runtime evidence

Collect runtime evidence separately from the normal provider invocation. An instrumented build may execute arbitrary code. Keep that operation explicit and restrict it to trusted inputs. Produce an ordinary v1 snapshot augmented with `runtime`, then use `xray render`. The core requires no runtime-specific executable.

| Field in `runtime` | Format |
| --- | --- |
| `runs` | Positive integer count of imported processes. |
| `symbols` | Unique `{id, count}` entries for reached symbols. Include invocations with no known parent. |
| `edges` | Unique `{from, to, count}` pairs between observed symbols. A measured link can be absent from static `targets`. |
| `branches` | Unique `{id, decision, yes, no}` outcomes. Set the corresponding branch step's `decision` to a nonnegative integer unique within its symbol. Omit unmeasured outcomes. |
| `skipped` | Optional top-level list of `{id, reason}` for symbols that could not be instrumented. Exclude them from `symbols`. |
| `flows` | Optional per-entry subsets of `{entry, edges, branches}`. Use the entry symbol ID. Attribute edges to the active entry of the caller and outcomes to the active entry of the decision. |
| `cases` | Optional named subsets with `label` (1–64 characters), `runs`, `symbols`, `edges`, `branches` and optional `flows`. Each run contributes to at most one label. |

Use positive, exactly representable integer counts up to 2<sup>53</sup> − 1. Either branch arm can be zero. Subset totals must fit the aggregate counts. Supply both aggregate and per-entry data for a named case when filtering by entry. Runtime data belongs to the exact source snapshot it describes. Leave static targets and fingerprints unchanged. Current observations can explain a change without altering the diff.

The [evidence fixture](tests/test_evidence.py) demonstrates two routes that share a service, take different branches and exercise a callback. The [C# runtime guide](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md) describes one collection strategy.

## 3. Check compatibility

```bash
python3 -m pip install jsonschema
python3 scripts/check_snapshot.py shipping.json
```

The [schema](schema/snapshot-v1.schema.json) checks viewer data. The checker also verifies unique IDs, references and the first-use ordering of targets. The native fast path checks the graph version, identities and links during scanning and rendering. Run the full checker in provider CI to catch malformed viewer metadata.

Test a base and head that contain a changed rule, an unchanged caller, a removed edge and a cycle. Verify that changing only formatting produces no semantic edit. The packaged HTML contains `head` and, for comparisons, `base` and `delta` with disjoint `changed`, `added`, `removed` and `impacted` ID arrays.

## 4. Install and select a provider

Copy the executable and any private dependencies into `build/providers/`. For a source distribution, include an executable `build.sh` that accepts one absolute provider directory, creates it if needed and installs `xray-provider-ID` there. Keep dependencies in an ID-specific subdirectory. This supports repeatable builds with multiple providers.

```bash
./build.sh --with-provider ../xray-csharp --with-provider examples/providers/python
build/xray providers
build/xray map --provider python examples/providers/python/sample shipping.html
build/xray map --provider csharp examples/Storefront storefront.html
```

The CLI resolves the provider in this order.

1. An explicit `--provider ID` or `--provider PATH` containing a slash.
2. `XRAY_PROVIDER` using the same syntax.
3. The older `XRAY_PLUGIN` executable override, which can resolve a command on PATH.
4. The only installed provider. Zero or multiple choices require explicit selection.

`XRAY_PROVIDER_DIR` replaces the default provider directory beside the CLI. `XRAY_NAME` overrides the repository label. Named providers are discovered only in the configured directory. The CLI does not search the source tree. Run only trusted providers and build scripts. They execute with the permissions of the invoking user.

### Upgrading from the original C# bundle

Core builds now omit language dependencies unless requested. Replace `XRAY_CSHARP=/path/to/xray-csharp ./build.sh` or a build that relied on a sibling checkout with `./build.sh --with-provider /path/to/xray-csharp`. Existing executable overrides and v1 reports remain usable. Build the core and provider from compatible revisions that include the new launcher.

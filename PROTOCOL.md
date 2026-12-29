# Xray snapshot v1

The CLI invokes a trusted analyzer as `PLUGIN SOURCE_DIR OUTPUT.json DISPLAY_NAME`. Return a nonzero exit status on failure. Write one UTF-8 JSON object to the output path. The file is the interface between language plugins and the native core.

```json
{
  "version": 1,
  "name": "Billing",
  "files": 1,
  "warnings": [],
  "nodes": [{
    "id": "M:Billing.Read(System.Int32)",
    "fingerprint": "revision-independent-content-digest",
    "entry": "GET",
    "label": "/invoice/{id}",
    "owner": "Billing",
    "file": "Billing.cs",
    "line": 6,
    "code": "int Read(int id) => id;",
    "parameters": [{"name": "id", "type": "int"}],
    "targets": [],
    "steps": [{"kind":"return","text":"id","line":6,"expr":{"path":"id"}}]
  }]
}
```

Use a deterministic order. Each nonempty ID must be unique within the snapshot, stable across revisions and independent of line numbers. Fingerprints should cover meaningful source tokens and relevant binding changes. The core decodes only `version` and the node fields `id`, `fingerprint`, `targets`, `entry`. It validates version 1, identity uniqueness and internal references. Other fields are required by the viewer and passed through. Produce them from a trusted plugin. Do not feed arbitrary HTML templates to the packager.

- `entry` is an HTTP verb, `MAIN`, `CMD`, `UI`, or the empty string for internal symbols. `label` names the route, action or method. The viewer groups internal symbols by `owner` and `file`.
- `file` is repository-relative. `line` is one-based. `code` starts on this source line. All step line numbers are absolute within the same file.
- `targets` lists distinct direct internal callees in first-use order, including branches. Unresolved or external calls have no target.
- Each step has `kind`, `text` and `line`. `call` may include an internal `target`, a `binding` explanation, `args` keyed by formal parameter name and an integer `result` key. A missing args object forwards the current environment to a handler. `branch` has `yes` and `no` step arrays and optional `expr`. Both may be empty. `return` and `throw` end the current path. `assign` has a destination `name` and optional `expr`. `opaque` puts possible calls in a `yes` array for source review and stops simulation.
- An optional expression is a JSON object with `path` (dot-separated), `literal: true` and `value` (or `isNull: true`), a prior call's `result` key, or `op` with `left` and `right` expressions. Unary `!` and `-` use only `right`. Binary operators are `== != < <= > >= && || + - *`. Unsupported expressions should be absent or null.
- The HTML data block contains `head`, optional `base` and optional `delta` with disjoint ID arrays `changed`, `added`, `removed` and `impacted`. The packager escapes opening angle brackets before embedding JSON. The browser formats text through escaped HTML or text nodes.

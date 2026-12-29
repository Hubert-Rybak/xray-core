# Xray

Xray turns a source directory into an interactive, single-file HTML code map. Give it a second snapshot to review the logic that changed and the callers that may be affected. A report opens offline in a modern browser. It contains source code from the analyzed revisions, so treat it like the repository itself.

The native [Blood](https://blood-lang.org) core indexes the call graph, checks symbol identities and edge targets, compares snapshots, traverses callers and packages the viewer. [xray-csharp](https://github.com/Hubert-Rybak/xray-csharp) provides the Roslyn source analyzer. Browser code draws the currently selected flow and interprets a limited expression format for input scenarios.

## Build and try it

The tested build environment is Linux x86-64, Bash, Clang 19, Blood 0.0.26, Python 3 and the .NET 10 SDK. Blood requires Clang 16 or newer. The compiler version is pinned in `package.blood` because Blood is pre-alpha. Install [Blood](https://blood-lang.org) and the [.NET SDK](https://dotnet.microsoft.com/download/dotnet/10.0) first. Use sibling checkouts named `xray-core` and `xray-csharp`, or point `XRAY_CSHARP` to the plugin checkout with an absolute path.

```bash
cd xray-core
./build.sh
./examples/demo.sh
```

Open `reports/storefront.html`. The app in `examples/Storefront` is a small C# library with an API controller and desktop event handlers. The demo creates a temporary earlier revision with two different business rules.

1. In **Overview**, select **Pricing**. Placing an order, requesting a quote and desktop checkout share this rule.
2. In **Code map**, choose **POST /api/orders**. Click the chevron on **ApplyDiscount** to enter it. Select the decision and choose **Source** to see the exact condition. Use the breadcrumb to return.
3. Choose **Run scenario** on **POST /api/orders/quote** and trace the input below. The base threshold is 150 and the current threshold is 100. A member with a total of 120 qualifies only in the current revision.
4. In **Changes**, select the quote endpoint. Its own code did not change. The call path leads to the changed condition in **Pricing.ApplyDiscount**.

```json
{"order":{"Quantity":1,"IsMember":true,"Total":120}}
```

Drag to pan, use the zoom buttons or Ctrl/Command + wheel to zoom, press **0** to fit a flow, and **/** to search. On small screens the buttons above the canvas open the explorer and inspector.

## CLI

Keep the contents of `build/` together. The packaged CLI uses Bash and the .NET 10 runtime. Compilers and Python are build-time dependencies.

```bash
build/xray map /path/to/app map.html
build/xray map /path/to/head diff.html /path/to/base

# Reuse snapshots when comparing multiple revisions.
build/xray scan /path/to/head head.json
build/xray scan /path/to/base base.json
build/xray render head.json diff.html base.json
```

The current revision always comes first. The output directory must already exist. Set `XRAY_NAME` to override the repository label. Set `XRAY_TIMINGS=1` for Roslyn stage timings. Set `XRAY_PLUGIN` to a trusted executable implementing the [snapshot contract](PROTOCOL.md) to use another analyzer. The lower-level interface is `build/xray-core build/viewer.html head.json report.html [base.json]`.

## GitHub Actions

Copy [examples/github/xray.yml](examples/github/xray.yml) to `.github/workflows/xray.yml` in the **application** repository after the tool revisions are available on GitHub.

- Set repository variables `XRAY_CORE_REF` and `XRAY_CSHARP_REF` to the full 40-character commit IDs of the trusted tool revisions.
- For the two private repositories, set Actions secret `XRAY_READ_TOKEN` to a fine-grained token with read-only Contents access to just those two repositories. Change the checkout owners if hosting elsewhere.
- Use this template only where all users able to change same-repository workflows are trusted with that read token. Fork PRs are skipped. Dependabot and restricted organizations may withhold secrets or comment permissions.
- The workflow uploads a 14-day ZIP on pushes. On same-repository PRs it checks out the head SHA, finds the merge base, analyzes both trees, uploads one report, then creates or updates a single bot comment. The comment job has PR write permission and no checkout. GitHub must allow that permission.
- GitHub artifact URLs require access to the repository. Download and extract the ZIP, then open `xray.html`. GitHub does not execute the report inline. For a build platform without GitHub Actions, archive the HTML emitted by `xray map`.

The inspected application's build scripts and dependencies are never run by the scanner. Keep tool checkouts, workflow code and viewer assets trusted. Treat application code and reports as sensitive. Reports embed code excerpts, input names and file paths from both revisions. There is no secret redaction.

## Interpretation and limits

- Identity is a plugin-defined stable symbol ID. A changed fingerprint, entry tag or target list marks a direct edit. Added and removed IDs are separate events. Renames and signature changes can appear as remove/add pairs. A changed token is a review signal and can be behavior-preserving.
- The core runs one reverse traversal per revision from all changed, added and removed symbols. A surviving, otherwise unchanged caller reached in either graph is **impacted**. This handles cycles and deleted edges without mixing two revisions into a fictitious path. Work and storage for the graph pass are linear in vertices plus edges, assuming constant-time hash lookups. The report stores snapshots in full.
- The overview groups methods by owner and source file. To keep it usable it shows up to 100 groups and 1,200 edges. Narrow it with search. The change view shows up to 20 witness paths per impacted symbol. The explorer and detail views retain the underlying symbols.
- A scenario is a static estimate. The browser never runs C# or evaluates source strings. It reads case-sensitive JSON paths, primitive literals, simple comparisons, Boolean expressions, arithmetic, assignments and supported return values. JavaScript numbers can differ from C# decimal and integer semantics. External effects, runtime state, async scheduling, dynamic dispatch and arbitrary control flow cannot be reproduced. Unknown conditions stop the current method. If analysis continues in its caller, the assumption is labeled. Traces are bounded to 32 call levels and 2,000 steps. Repeated visits can highlight multiple paths. The trace compares recorded decisions and exit expressions, not all side effects.
- The C# plugin is source-only. A missing edge does not establish that code is unreachable. Consult the analysis details in the report and the plugin README for coverage. Use application tests to confirm behavior.

## Verification

```bash
./build.sh
blood check && blood lint && blood test
python3 ../xray-csharp/tests/test_plugin.py
dotnet build examples/Storefront -c Release
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/test_viewer.py
python3 tests/test_demo.py
python3 tests/benchmark.py 100 3
```

Set `CHROMIUM` to an installed browser binary to skip the Playwright browser download. The benchmark generates 50 methods per file, exercises an entire chain of callers, checks edge and impact counts and prints median wall times including process startup and I/O. It excludes tool builds. For reference, one Linux run with four CPU cores available measured about 4.0 s to scan 5,000 synthetic methods, 0.26 s to render and 0.25 s to compare two saved snapshots and render. These numbers depend on the input, hardware and machine load.

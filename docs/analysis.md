# Reading an Xray report

Drag to pan and use the zoom buttons or Ctrl/Command + wheel to zoom. Press **0** to fit a flow and **/** to search. On small screens the buttons above the canvas open the explorer and inspector. Select a step to read its source and use the chevron on a resolved call to open the next symbol.

## What the results mean

- Identity is a stable symbol ID supplied by the provider. A changed fingerprint, entry tag or target list marks a direct edit. Added and removed IDs are separate events. Renames and signature changes can appear as remove/add pairs. A changed token is a review signal and can be behavior-preserving.
- The core runs one reverse traversal per revision from all changed, added and removed symbols. A surviving, otherwise unchanged caller reached in either graph is **impacted**. This handles cycles and deleted edges without mixing two revisions into a fictitious path. Work and storage for the graph pass are linear in vertices plus edges, assuming constant-time hash lookups. The report stores snapshots in full.
- The overview groups internal symbols by owner and source file. To keep it usable it shows up to 100 groups and 1,200 edges. Narrow it with search. The change view shows up to 20 witness paths per impacted symbol. The explorer and detail views retain the underlying symbols.
- A scenario is a static estimate. The browser never runs the application or evaluates source strings. It reads case-sensitive JSON paths, primitive literals, simple comparisons, Boolean expressions, arithmetic, assignments and supported return values. JavaScript numbers can differ from C# decimal and integer semantics. External effects, runtime state, async scheduling, dynamic dispatch and arbitrary control flow cannot be reproduced. Unknown conditions stop the current flow. If analysis continues in its caller, the assumption is labeled. Traces are bounded to 32 call levels and 2,000 steps. Repeated visits can highlight multiple paths. The trace compares recorded decisions and exit expressions. Other side effects can differ.
- An implementation list means the provider found several plausible targets. The impact traversal includes every candidate. A scenario stops at a choice it cannot resolve. A missing edge does not establish that code is unreachable.

## Projects and services

When a provider supplies project metadata, choose **Overview → Projects**. Select a row to place that project in the middle of the diagram. Select a neighbor to inspect the connections. A declared reference can supply only types. A source link represents a distinct pair of methods in the static graph, including possible implementations. Observed counts total calls across that boundary in the selected runs. A project can call implementations through an interface without directly referencing their project.

**Registrations** lists declared services, lifetime, key and source location. Select a registration to inspect its declaring method and possible consumers. Conditional guards, open generics and registration order provide context. The source cannot prove which configuration was active. **Changes → Dispatch changes** highlights changed bindings even when the consumer's source text is identical.

## Runtime evidence

The **Runtime** tab appears when the current snapshot contains observations. Select an entry point and switch the case filter to compare test workloads. The counters above the tree summarize all symbols and links in the selected runs. Select a row for observed parents, children and branch counts. Use the arrow to open the corresponding flow and source. Selecting an internal symbol directly in the explorer shows counts across all entry points.

When the provider records entry context, the tree follows the nearest active entry point. Opening another entry starts its own context. Other providers may supply only aggregate pairs. A repeated node expands once, and the tree stops at 240 rows or 24 levels. Focus on an individual symbol to continue. The tree groups links in source order where possible. It cannot reconstruct a chronological request trace.

**Runtime only** marks a pair absent from the source graph. The C# collector links the nearest instrumented methods, so uninstrumented calls can sit between them. Counts on a call step describe the caller and target pair across all its call sites. An empty count means the selected runs supplied no evidence. The **No probe** group lists symbols the provider explicitly skipped and explains why. Different inputs, environment settings and uninstrumented methods can change coverage.

The diff uses static targets and fingerprints from both revisions. A changed symbol can also list current entry points that reached it in observed runs, including callbacks absent from static impact paths. Observations never change the static status. See the [C# runtime guide](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md) for collection limits and data handling.

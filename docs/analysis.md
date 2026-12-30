# Reading an Xray report

Drag to pan and use the zoom buttons or Ctrl/Command + wheel to zoom. Press **0** to fit a flow and **/** to search. On small screens the buttons above the canvas open the explorer and inspector. Select a step to read its source and use the chevron on a resolved call to open the next symbol.

## Find the feature

Open **Overview → Entry points**. Choose a group and project, or search for a public name, address, contract, or source file. Each binding leads to the method that implements it. If two hosts share a method, the list has two rows and the code map has one body. Runtime counts belong to that body. Check the inspector for declaration and registration locations or an inference notice.

When both application and test entries are present, this list initially shows application entries. Choose **Include tests** to browse the rest. The explorer still searches all symbols. The filter leaves diff and runtime results unchanged.

Use **Overview → Dependencies** for source such as SQL scripts, procedures, and tables. Select a definition to see source and possible callers. Definitions from historical migrations can appear together. The report cannot infer the version deployed to a particular environment. The viewer skips dependency steps when tracing a scenario.

### Link to a specific view

An offline report index can link to `map.html#entries`, `map.html#dependencies`, `map.html#runtime`, or `map.html#changes`. To open a specific symbol, append `#symbol=` followed by the URL-encoded node ID from the snapshot. Use `#changes=` for its diff or `#runtime=` for observed calls. These links work with files extracted into the same directory.

## What the results mean

- Identity is a stable symbol ID supplied by the provider. A changed fingerprint, entry tag or target list marks a direct edit. Added and removed IDs are separate events. Renames and signature changes can appear as remove/add pairs. A changed token is a review signal and can be behavior-preserving.
- The core runs one reverse traversal per revision from all changed, added and removed symbols. A surviving, otherwise unchanged caller reached in either graph is **impacted**. This handles cycles and deleted edges without mixing two revisions into a fictitious path. Work and storage for the graph pass are linear in vertices plus edges, assuming constant-time hash lookups. The report stores snapshots in full.
- The overview groups internal symbols by owner and source file. On large graphs it opens a sample of connected components near the active flow and several entry groups. Search the entire graph to focus the diagram on up to 100 groups and 1,200 links. The entry and dependency lists page through all matches. The change view shows up to 20 paths per impacted symbol.
- A scenario is a static estimate. The browser never runs the application or evaluates source strings. It reads case-sensitive JSON paths, primitive literals, simple comparisons, Boolean expressions, arithmetic, assignments and supported return values. JavaScript numbers can differ from C# decimal and integer semantics. External effects, runtime state, async scheduling, dynamic dispatch and arbitrary control flow cannot be reproduced. Unknown conditions stop the current flow. If analysis continues in its caller, the assumption is labeled. Traces are bounded to 32 call levels and 2,000 steps. Repeated visits can highlight multiple paths. The trace compares recorded decisions and exit expressions. Other side effects can differ.
- An implementation list means the provider found several plausible targets. The impact traversal includes every candidate. A missing edge does not establish that code is unreachable.

## Explore an implementation choice

1. Select the call in **Code map**. Review its guard, possible targets, and construction sites. A callback can show the invoking wrapper and the original delegate parameter.
2. Choose **Run scenario** and enter a JSON object. If a supported factory predicate has one matching target and every alternative can be evaluated, the trace follows it. A feature flag or lookup outside the input can leave the call unresolved.
3. Use **Implementation choices** to try a target. If a controller has several construction sites, choose one to follow a possible constructor argument into the next call. The trace labels manual choices and inferred constructor arguments as assumptions. Clear the scenario to remove selections.
4. Compare the estimate with a trusted test run. A recorded pair may occur at several call sites. It cannot prove which statement made a call.

## Projects and services

When a provider supplies project metadata, choose **Overview → Projects**. Select a row to place that project in the middle of the diagram. Select a neighbor to inspect the connections. A declared reference can supply only types. A source link represents a distinct pair of methods in the static graph, including possible implementations. Observed counts total calls across that boundary in the selected runs. A project can call implementations through an interface without directly referencing their project.

**Registrations** lists declared services, lifetime, key and source location. Select a registration to inspect its declaring method and possible consumers. Conditional guards, open generics and registration order provide context. The source cannot prove which configuration was active. **Changes → Dispatch changes** highlights changed bindings even when the consumer's source text is identical.

## Runtime evidence

The **Runtime** tab appears when the current snapshot contains observations. Select an entry point and switch the case filter to compare test workloads. The counters above the tree summarize all symbols and links in the selected runs. Select a row for observed parents, children and branch counts. Use the arrow to open the corresponding flow and source. Selecting an internal symbol directly in the explorer shows counts across all entry points.

When the provider records entry context, the tree follows the nearest active entry point. Opening another entry starts its own context. Other providers may supply only aggregate pairs. A repeated node expands once, and the tree stops at 240 rows or 24 levels. Focus on an individual symbol to continue. The tree groups links in source order where possible. It cannot reconstruct a chronological request trace.

**Runtime only** marks a pair absent from the source graph. The C# collector links the nearest instrumented methods, so uninstrumented calls can sit between them. Counts on a call step describe the caller and target pair across all its call sites. An empty count means the selected runs supplied no evidence. The **No probe** group lists symbols the provider explicitly skipped and explains why. Different inputs, environment settings and uninstrumented methods can change coverage.

The diff uses static targets and fingerprints from both revisions. **Observed callers** adds unchanged callers connected to an edit by recorded links alone. Open a row to see the revision, case, and entry context when available. Xray keeps these contexts separate. In a partially labeled run set, an aggregate link outside the named cases contributes a direct caller only. If a provider supplies only aggregate data, even a complete path can combine multiple invocations.

Adding observations to identical revisions produces no edits. A changed symbol can also list current entry points that reached it in observed runs. See the [C# runtime guide](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md) for collection limits and data handling.

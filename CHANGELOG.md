# Xray Core release notes

## [0.1.1](https://www.nuget.org/packages/HubertRybak.Xray/0.1.1) · 2026-12-31

Xray Core, the viewer and the C# provider are now available under the [MIT License](LICENSE). The NuGet package declares the license and links to the source. Generated reports include the viewer's license alongside the HTML.

## [0.1.0](https://www.nuget.org/packages/HubertRybak.Xray/0.1.0) · 2026-12-31

Xray Core now compares two source trees or saved snapshots in a single interactive report. In the [Storefront example](README.md#review-a-pricing-change), changing a discount threshold brings a quote endpoint and a desktop checkout button into the review, even though neither handler changed.

### Highlights

- **Install from NuGet.** Run `dotnet tool install -g HubertRybak.Xray` with the .NET 10 SDK on Linux x86-64. One package includes Core, the offline viewer and the C# provider. Run `xray map` in a checkout to create `xray.html`.
- **Find an operation by its public name.** Filter entry points by group or project. Select a binding to inspect its implementation and host registration, including inherited operations that share a method.
- **Trace a choice through layers.** Scenarios can follow a supported factory predicate or let you select an implementation and construction site. The trace marks assumptions and preserves the other candidates for review.
- **Review database changes.** Providers can group file-backed dependencies such as SQL routines, tables, and migrations. Changes follow these links back to application code.
- **Find additional callers in test runs.** If the source graph misses a path, **Observed callers** can show it from either revision. Recorded paths stay within a revision, named case, and entry context when available.
- **Review a pull request offline.** The [GitHub Actions workflow](docs/ci.md) compares a pull request with its merge base and links the HTML report from a single comment. The report includes both revisions.
- **Compare scenarios.** Enter one JSON input to find the first decision or exit that differs between revisions. The viewer marks assumptions and stops a path when it cannot resolve a condition.
- **Inspect project boundaries.** The **Projects** view separates declared references, possible calls, and calls observed during tests. Open **Registrations** to see a service's key, lifetime, and source location.
- **Compare source with test evidence.** The **Runtime** view groups calls by entry point and test case. It can reveal a callback absent from the source graph. Test coverage leaves the static impact calculation unchanged.

![The application reaches infrastructure through four source links and eight observed calls without a direct project reference](docs/checkout-projects.png)

*In the [Checkout example](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md), Application references Contracts. The service container supplies implementations from Infrastructure.*

### Upgrading from the bundled C# analyzer

`./build.sh` now builds Core and the viewer alone. If your build relied on a sibling C# checkout or `XRAY_CSHARP`, install the provider explicitly.

```bash
./build.sh --with-provider ../xray-csharp
build/xray providers
```

Pass `--provider csharp` when multiple providers are installed. Existing `XRAY_PLUGIN` executable overrides still work. The [provider guide](PROTOCOL.md) covers discovery, installation, and the [Python reference implementation](examples/providers/python).

### Compatibility

Build Xray Core with [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28). The [package manifest](package.blood), CI and example PR workflow pin the same compiler version.

The [snapshot format](PROTOCOL.md) remains **v1**. Binding, callback, construction, dependency, and runtime metadata are optional. Older snapshots can still be rendered. Report consumers can read `delta.observed` separately from `delta.impacted`. To compare revisions, use the same provider and toolchain for both scans. Core rejects a comparison when the snapshots identify different providers.

[Build from source](README.md#build-from-source) · [Report interpretation](docs/analysis.md) · [C# release notes](https://github.com/Hubert-Rybak/xray-csharp/blob/master/CHANGELOG.md)

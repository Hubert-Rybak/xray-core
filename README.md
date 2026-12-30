# Xray Core

[![Core and viewer tests](https://github.com/Hubert-Rybak/xray-core/actions/workflows/test.yml/badge.svg?branch=master)](https://github.com/Hubert-Rybak/xray-core/actions/workflows/test.yml)
[![Blood 0.0.26](https://img.shields.io/badge/Blood-0.0.26-b62642)](https://blood-lang.org)
[![Snapshot v1](https://img.shields.io/badge/snapshot-v1-285add)](PROTOCOL.md)

**Explore what a repository does and see how a pull request changes its behavior.** Xray turns source code into one interactive HTML file. Start at an API route, desktop action or command. Follow decisions and calls down to the source line, or compare the same input across two revisions.

[Quick start](#quick-start) · [C# provider](https://github.com/Hubert-Rybak/xray-csharp) · [Write a provider](PROTOCOL.md) · [GitHub Actions](docs/ci.md) · [Contributing](CONTRIBUTING.md)

![Xray showing a POST request, its quantity check, an early return and the calls that reserve stock, apply a discount and save the order](docs/code-map.png)

## What can I review?

| Question | Where to look |
| --- | --- |
| Which features share this business rule? | **Overview** connects entry points with the components they call. |
| Why was an order rejected? | **Code map** shows conditions, exits and calls. Select a step to inspect its source. |
| Which callers could a change affect? | **Changes** separates direct edits from unchanged callers and shows the paths between them. |
| Would the same input take a different path? | **Run scenario** compares supported decisions and exits against the base revision. |

The report works offline. It contains source excerpts from each revision. Share it only with people who can read that code.

## Quick start

The core build needs Bash, [Blood 0.0.26](https://blood-lang.org), Clang 16+ and Python 3.10+. Linux x86-64 is the tested platform. Language dependencies live with each provider.

### Map a C# project

Install the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) for the C# provider. Clone the two repositories side by side.

```bash
git clone https://github.com/Hubert-Rybak/xray-core.git
git clone https://github.com/Hubert-Rybak/xray-csharp.git
cd xray-core
./build.sh --with-provider ../xray-csharp
build/xray map --provider csharp examples/Storefront storefront.html
```

Open `storefront.html` in a browser. Replace `examples/Storefront` with your own source directory to map it.

### Try a different provider

From the core checkout, run the bundled [Python example](examples/providers/python). This path needs no C# checkout or .NET installation.

```bash
./build.sh --with-provider examples/providers/python
build/xray providers
build/xray map --provider python examples/providers/python/sample shipping.html
```

Open `shipping.html`, choose **Run scenario** and try totals of 49 and 50. The sample shipping charge falls from 5 to 0 at the threshold.

## Review a change

With the C# provider installed, run `./examples/demo.sh` and open `reports/storefront.html`. The demo constructs a base revision in a temporary directory.

1. In **Overview**, select **Pricing**. Placing an order, requesting a quote and desktop checkout share the discount rule.
2. In **Changes**, select **POST /api/orders/quote**. Follow the call path to **Pricing.ApplyDiscount**. The quote handler itself did not change.
3. Select the quote endpoint and choose **Run scenario**. Enter the JSON below and select **Trace path**. The member qualifies for the new threshold of 100 but misses the previous threshold of 150.

```json
{"order":{"IsMember":true,"Total":120}}
```

![Storefront overview connecting four HTTP routes and two desktop actions to shared components](docs/overview.png)

Scenarios are static estimates. The viewer marks unknown conditions and assumptions. Use application tests to confirm runtime behavior. See [how analysis works](docs/analysis.md) for coverage and limits.

## CLI

```bash
build/xray providers
build/xray scan --provider csharp ./src head.json
build/xray map --provider csharp ./head changes.html ./base
build/xray render head.json changes.html base.json
```

The current revision comes first. The base is optional. Use `scan` to cache a snapshot and `render` to reuse it without installing a provider. Run `./build.sh` alone to build only the core and viewer. Keep the contents of `build/` together when moving the CLI.

## Providers

A provider is an executable that reads source and writes a [versioned JSON snapshot](PROTOCOL.md). The native Blood core validates graph identities, computes caller impact and packages the offline viewer. Adding a language requires no changes to the graph engine or viewer.

| Provider | ID | Scope |
| --- | --- | --- |
| [Xray for C#](https://github.com/Hubert-Rybak/xray-csharp) | `csharp` | Roslyn analysis of ASP.NET routes, desktop actions and C# symbols |
| [Python example](examples/providers/python) | `python` | Small reference implementation for top-level functions in one module at a time |

Use `--provider ID` to select an installed provider or `--provider /path/to/executable` to try a new one. With one installed provider the CLI selects it automatically. [Build your own provider](PROTOCOL.md) using the example and [JSON Schema](schema/snapshot-v1.schema.json).

## CI and contributing

[Set up GitHub Actions](docs/ci.md) to attach a report to builds and keep a PR comment updated with the download link. The [example workflow](examples/github/xray.yml) uses the C# provider.

The [contributor guide](CONTRIBUTING.md) covers the project layout, local checks and provider tests. Please use a small, sanitized example when [reporting a problem](https://github.com/Hubert-Rybak/xray-core/issues).

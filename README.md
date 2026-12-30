<div align="center">

<img src="docs/xray.png" alt="Xray logo" width="80" height="80">

# Xray Core

**Interactive code maps and pull request diffs in one offline HTML file.**

[![View core and viewer test runs][tests-badge]][tests] [![Blood 0.0.28][blood-badge]][blood] [![Snapshot v1][snapshot-badge]][snapshot]

[Quick start](#quick-start) · [Providers](#language-providers) · [Release notes](CHANGELOG.md)

</div>

Run Xray in your terminal or [in CI](docs/ci.md). Start at an API route, service operation, desktop action, or command and follow each decision to its source. Compare two revisions to find the features that depend on a changed rule, even when their own code stayed the same.

![Storefront map linking four HTTP routes and two desktop actions to Inventory, Pricing, and OrderStore](docs/overview.png)

*One discount rule, three callers. The [Storefront example](examples/Storefront) uses `Pricing.ApplyDiscount` when a customer requests a quote, places an order, or checks out on the desktop.*

## Quick start

Install **Xray Core and the [C# provider](https://github.com/Hubert-Rybak/xray-csharp)** together on Linux x86-64, including Ubuntu on WSL2. Sign in to [GitHub CLI](https://cli.github.com/) with `gh auth login` using an account that can read both private repositories.

```bash
gh api repos/Hubert-Rybak/xray-core/contents/install.sh -H Accept:application/vnd.github.raw | bash
```

The installer puts `xray` in `~/.local/bin` and prints a PATH command if needed. The download includes the .NET runtime and Roslyn. You can skip the compiler and SDK setup.

From your C# repository, run

```bash
xray map
```

Open `xray.html` in a browser. Select a route in **Overview** and follow a call in **Code map**. No server is required. To refresh the report, run `xray map . xray.html`.

### Install as a .NET tool

Prefer to manage Xray with the .NET 10 SDK? Choose this command in place of the direct install.

```bash
gh api repos/Hubert-Rybak/xray-core/contents/install.sh -H Accept:application/vnd.github.raw | bash -s -- --dotnet
```

The command installs or updates `HubertRybak.Xray` as a global tool. Use the same `xray map` command. See the [installation guide](docs/install.md) for a local NuGet feed, offline installs, Core alone and removal.

## Build from source

Build the example on Linux x86-64 with Bash, [Blood 0.0.28](https://blood-lang.org), Clang 16+, Python 3.10+, and the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0). Only the [C# provider](https://github.com/Hubert-Rybak/xray-csharp) needs .NET. For a smaller example, [try the Python provider](examples/providers/python).

```bash
git clone https://github.com/Hubert-Rybak/xray-core.git
git clone https://github.com/Hubert-Rybak/xray-csharp.git
cd xray-core
./build.sh --with-provider ../xray-csharp
./examples/demo.sh
```

Open `reports/storefront.html` in a browser. In **Overview**, select **Pricing** to highlight its three callers. The demo compares the checked-in source with a temporary base revision. Anyone with the report can explore it offline without a server or an Xray installation.

### Review a pricing change

The member discount threshold drops from **150 to 100**. Does that change the quote for a member spending 120?

1. In **Changes**, select `POST /api/orders/quote` under **Impacted**. The path leads from the unchanged handler to `Pricing.ApplyDiscount`.
2. Select **Run scenario**, paste the input below, and choose **Trace path**.
3. Look for **First outcome difference**. The discount condition evaluates to **No** in the base revision and **Yes** in the current revision. Try 150 to see both revisions agree.

```json
{"order": {"IsMember": true, "Total": 120}}
```

Scenarios evaluate supported expressions without running the application. When a call has several possible targets, inspect the factory conditions or choose an implementation to explore. The report labels assumptions and keeps every candidate in the impact analysis.

![The order endpoint checks quantity before reserving inventory, applying the discount, and saving the order](docs/code-map.png)

*In **Code map**, select a decision and choose **Source** to see the condition. Use the arrow on a call to open the next method.*

<details>
<summary><strong>Follow a request across four C# projects with runtime data</strong></summary>

The [Checkout sample](https://github.com/Hubert-Rybak/xray-csharp/blob/master/examples/Checkout/Host/Program.cs) runs three orders through a real service container. From the Core checkout, build the standalone provider and run the trusted sample.

```bash
../xray-csharp/build.sh
../xray-csharp/examples/trace-checkout.sh
build/xray render ../xray-csharp/reports/checkout.json checkout.html \
  ../xray-csharp/reports/checkout-base.json
```

Open `checkout.html` and choose **Runtime**. Compare `approved` and `declined` to see which order reached storage. In **Overview → Projects**, select **Application**, then **Infrastructure**. You can see calls between the two projects even though Application references only Contracts.

Collect runtime data only in trusted builds. The [C# runtime guide](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md) explains how to instrument your own tests.

</details>

## Map your repository

Use `xray` after installation or `build/xray` from a source build. Replace the example paths with your source directories. The current revision comes first.

```bash
# Explore a single checkout
xray map ./app map.html

# Compare a pull request with its merge base
xray map ./app changes.html ./base
```

For repeated comparisons, save each revision once. Rendering saved snapshots only needs the core.

```bash
xray scan ./app head.json
xray scan ./base base.json
xray render head.json changes.html base.json
```

The [GitHub Actions workflow](examples/github/xray.yml) uploads the HTML report on a push. On a same-repository pull request it compares the head with the merge base and updates one comment with the artifact link. [Configure the workflow](docs/ci.md) to pin tool revisions and set permissions.

### Find your way through a large map

| Start with | What you can see |
| --- | --- |
| **Overview → Entry points** | Filter by project or group. Search for a route, operation alias, contract, or address. Multiple public names can lead to the same method. |
| **Overview → Dependencies** | Inspect source dependencies such as SQL routines and tables. Select a definition to find its callers. |
| **Code map** | Follow a callback into its body, compare candidate implementations, and inspect how a factory constructs each one. |
| **Changes** | Follow possible callers in either revision. **Observed callers** adds paths found only in test data. |

Available views depend on the provider and the evidence it supplies. See [Reading an Xray report](docs/analysis.md) for examples and limits.

> [!IMPORTANT]
> Reports embed file paths and source excerpts from both revisions, including SQL when available. Give reports and snapshots the same access controls as the source.

## Language providers

A provider reads source and writes a [versioned JSON snapshot](PROTOCOL.md). The native Blood core validates the graph, finds affected callers in each revision, and packages the viewer. Providers can run as standalone executables in any language.

| Provider | What it maps |
| --- | --- |
| [C#](https://github.com/Hubert-Rybak/xray-csharp) (`csharp`) | ASP.NET Core, WCF and CoreWCF, Roslyn symbols, callbacks, DI, factories, SQL dependencies, and optional .NET test observations |
| [Python example](examples/providers/python) (`python`) | Top-level functions, branches, and direct calls within a module. A small reference for provider authors. |

Run `xray providers` to list installed providers. If you have only one, Xray selects it automatically. Otherwise, pass an ID or executable path to `--provider`. To build Core alone, run `./build.sh` and keep the contents of `build/` together.

## Documentation and contributing

- [Read a report](docs/analysis.md) to interpret impact paths, project boundaries, and runtime counts.
- [Write a provider](PROTOCOL.md) and validate its output against the [snapshot schema](schema/snapshot-v1.schema.json).
- [Contribute to Xray](CONTRIBUTING.md) or [report an issue](https://github.com/Hubert-Rybak/xray-core/issues) with a minimal, sanitized example.

[tests-badge]: https://img.shields.io/badge/CI-test%20runs-1f6feb.svg?logo=githubactions&logoColor=white
[tests]: https://github.com/Hubert-Rybak/xray-core/actions/workflows/test.yml
[blood-badge]: https://img.shields.io/badge/Blood-0.0.28-b62642
[blood]: https://blood-lang.org
[snapshot-badge]: https://img.shields.io/badge/snapshot-v1-285add
[snapshot]: PROTOCOL.md

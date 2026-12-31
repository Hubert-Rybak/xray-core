# Contributing to Xray Core

The core accepts snapshots from language providers. For changes to C# symbol binding or entry-point detection, use [xray-csharp](https://github.com/Hubert-Rybak/xray-csharp). A new language can live in its own repository and implement the [provider protocol](PROTOCOL.md).

## Local checks

Start with the [core prerequisites](README.md#build-from-source). Use a Python environment with Playwright and jsonschema for the browser and compatibility tests.

```bash
./build.sh
blood check && blood lint && blood test
python3 -m pip install playwright jsonschema
python3 -m playwright install chromium
python3 tests/test_providers.py
python3 tests/test_viewer.py
python3 tests/test_evidence.py
python3 tests/test_extensions.py
./scripts/package.sh
python3 tests/test_install.py
```

Set `CHROMIUM` to an installed executable to skip the browser download. These tests run without .NET. With the .NET 10 SDK, `python3 tests/test_install.py --dotnet` also exercises global tool installation and removal in a temporary home. For cross-repository changes, check out the C# provider beside the core and install the .NET 10 SDK.

```bash
./build.sh --with-provider ../xray-csharp
dotnet build examples/Storefront -c Release
python3 tests/test_demo.py
python3 tests/benchmark.py 100 3
```

The optional benchmark creates 50 methods per file, exercises an entire chain of callers and checks edge and impact counts. It reports median wall times including startup and I/O. It excludes tool builds.

## NuGet releases

The [release guide](docs/nuget.md) covers preparing the Linux package, testing it in a separate GitHub Actions run and publishing with a short-lived NuGet credential.

## Project layout

| Path | Responsibility |
| --- | --- |
| [main.blood](main.blood) | Graph checks, diff, reverse traversal and HTML packaging |
| [scripts/xray](scripts/xray) | CLI and provider selection |
| [viewer/](viewer/) | Offline interface, flow layout and scenario evaluator |
| [schema/](schema/) | Versioned snapshot schema |
| [examples/providers/python/](examples/providers/python/) | Standalone provider example |
| [tests/](tests/) | CLI, browser, integration and throughput checks |

## Logo

The viewer embeds the [Xray mark](docs/xray.svg) for the mobile header and favicon, and the [full logo](docs/xray-on-dark.svg) for the desktop header. Both work offline. Use the [dark text version](docs/xray-on-light.svg) on light backgrounds. Keep the symbol consistent across all three SVGs.

Both READMEs use a [transparent PNG](docs/xray.png) from their own repository. When changing the mark, export it once and copy the same file to the sibling provider.

```bash
inkscape docs/xray.svg --export-width=512 --export-filename=docs/xray.png
cp docs/xray.png ../xray-csharp/docs/xray.png
```

## Sending changes

Include a focused test with a small, sanitized fixture. Describe what changes for someone reviewing a repository and show screenshots for visible changes. Keep the viewer offline and treat all snapshot strings as untrusted text. Keep provider implementations out of the core. Document backwards compatibility when changing the snapshot format.

For a bug report, include the CLI command, platform, provider and tool versions, expected behavior and a minimal reproduction. Avoid uploading real application reports or source containing secrets.

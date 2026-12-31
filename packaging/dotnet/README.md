# Xray for C#

Follow a request from an API route to the business rules and storage calls it reaches. Compare two revisions to see which callers a change can affect, even when the callers themselves stayed the same.

Xray packages the map as a single interactive HTML file. The scan reads your C# and SQL locally without restoring, building or running the application.

## Get started

Use the .NET 10 SDK on **Linux x86-64** with Bash and glibc. Ubuntu 24.04 and Ubuntu on WSL2 are supported. The package includes Xray Core, the C# provider, Roslyn and the .NET runtime. Native Windows, macOS and ARM binaries are not included.

```bash
dotnet tool install --global HubertRybak.Xray
```

Run `xray map` in a checkout, then open `xray.html` in a browser. If your shell cannot find `xray`, add `$HOME/.dotnet/tools` to your PATH.

1. In **Overview**, select an endpoint, desktop command or other entry point.
2. In **Code map**, follow a call or select a decision to inspect the source.
3. Use **Run scenario** to explore supported conditions with sample input. Multiple possible targets indicate a choice the static analysis could not resolve.

## Compare two revisions

Use the current checkout first and the base checkout last.

```bash
xray map ./current changes.html ./base
```

Open `changes.html` and select **Changes**. Follow an impacted operation to the changed method or registration. Impact paths show possible callers. They do not prove which path ran in production.

## Useful commands

```bash
xray providers
xray map ./src report.html
xray scan ./src snapshot.json
xray render snapshot.json report.html
xray --help
```

**Keep reports private.** They can include source excerpts, SQL and paths from both revisions, including files ignored by Git. Anyone with the HTML file can read it offline.

## License and source

[Xray Core](https://github.com/Hubert-Rybak/xray-core) and the [C# provider](https://github.com/Hubert-Rybak/xray-csharp) use the [MIT License](https://github.com/Hubert-Rybak/xray-core/blob/master/LICENSE). The license covers Xray's software, including the report viewer. Your application code retains its own license.

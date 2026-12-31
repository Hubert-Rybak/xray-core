# Install Xray

The [NuGet package](https://www.nuget.org/packages/HubertRybak.Xray) includes the native Blood core, offline viewer and C# provider. Anyone can install the stable release without signing in to GitHub.

| Choose | Requirements | Command location |
| --- | --- | --- |
| .NET global tool | Linux x86-64, Bash, glibc and the .NET 10 SDK | `~/.dotnet/tools/xray` |
| Direct install from GitHub Actions | Same platform, standard .NET [native dependencies](https://learn.microsoft.com/dotnet/core/install/linux-ubuntu#dependencies) and repository access | `~/.local/bin/xray` |

Ubuntu 24.04 on x64, including WSL2, is the CI target. The prebuilt binaries do not support native Windows, macOS, ARM or Alpine Linux. The direct install includes the .NET runtime. Recording runtime observations still requires the tools to build and run your own application.

## Install from NuGet.org

```bash
dotnet tool install -g HubertRybak.Xray
```

If `xray` isn't on PATH, run `export PATH="$HOME/.dotnet/tools:$PATH"`. Run `xray providers` to check that `csharp` is listed. To upgrade an existing global tool, use `dotnet tool update -g HubertRybak.Xray`.

## Map a checkout

```bash
xray map                            # Scan this checkout and write ./xray.html
xray map ./src                      # Scan ./src and write ./xray.html
xray map ./src report.html          # Name the output explicitly to replace it
xray map ./src changes.html ./base  # Compare two directories
```

The default output is protected from accidental replacement. Keep reports private because they contain source excerpts. For custom providers, use `--provider /path/to/executable` or set `XRAY_PROVIDER_DIR` to a separate directory you manage.

## Install from private GitHub repositories

Use the direct installer to scan without the SDK or to try the latest changes on `master`.

Sign in with [GitHub CLI](https://cli.github.com/) using `gh auth login`. Your account needs to read repository contents and Actions artifacts in `Hubert-Rybak/xray-core` and `Hubert-Rybak/xray-csharp`. To review the [installer](../install.sh) before running it, save it in an empty directory.

```bash
gh api repos/Hubert-Rybak/xray-core/contents/install.sh -H Accept:application/vnd.github.raw > install.sh
bash install.sh --help
```

Choose one command. Rerun it to update.

```bash
bash install.sh                      # Per-user install
bash install.sh --dotnet             # .NET global tool
bash install.sh --prefix "$HOME/tools"  # Custom location under tools/bin
bash install.sh --core-only          # Viewer and CLI, no C# download
```

The installer selects successful `master` builds from pushes or manual runs of each repository's `test.yml`. It checks each archive against the SHA-256 sidecar in the same artifact and renders a temporary report before installation. The checksum detects damaged files. Trust comes from the repository and workflow you download from. For reproducible PR checks, use the [CI workflow](ci.md) with pinned revisions.

A direct install never edits your shell profile. If `xray` isn't on PATH, run `export PATH="$HOME/.local/bin:$PATH"` in your shell. Direct updates replace the managed install directory.

## Use a local NuGet feed

The .NET option assembles the two private builds locally into one tool package. It uses `dotnet tool update --global`, which also handles the first install. To keep the package for repeat installations, use `--pack` on a machine with access to both repositories.

```bash
bash install.sh --pack ./feed
```

Copy that folder to the target machine. If you already have the `HubertRybak.Xray.*.nupkg` file, just put it in `feed/`. Install from this folder with the .NET 10 SDK.

```bash
dotnet tool install --global HubertRybak.Xray --prerelease --source ./feed
xray map
```

Use `dotnet tool update` in place of `dotnet tool install` to pick up a newer package. The explicit source keeps this install local. No public NuGet package or registry credentials are required.

## Work offline or refresh expired builds

GitHub Actions artifacts expire according to repository retention settings. If a download has expired, a maintainer can open **Actions** in that repository and run the test workflow on `master` again. Installed copies and saved packages keep working.

For an offline direct install, save `install.sh` and extract both Actions artifact ZIPs into one directory. Keep the two `.tar.gz` files and their `.sha256` files together, then run `bash install.sh --offline ./artifacts`. Only use files from a trusted source.

To produce the same inputs from [source checkouts](../README.md#build-from-source), run these commands from `xray-core` with `xray-csharp` beside it.

```bash
./build.sh
./scripts/package.sh
../xray-csharp/scripts/package.sh
mkdir -p artifacts
cp dist/xray-core-linux-x64.tar.gz* ../xray-csharp/dist/xray-csharp-linux-x64.tar.gz* artifacts/
bash install.sh --offline ./artifacts --pack ./feed
```

## Remove Xray

For the global tool, run `dotnet tool uninstall --global HubertRybak.Xray`.

For a direct install, remove the `bin/xray` symlink and its managed directory under `lib/xray` in your chosen prefix. These are the default locations.

```bash
unlink "$HOME/.local/bin/xray"
rm -r "$HOME/.local/lib/xray"
```

Your snapshots and reports stay in the directories where you created them.

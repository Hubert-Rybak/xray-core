# Publish the .NET tool

A stable release combines the same Linux x64 CLI, viewer and C# provider as the [direct installer](install.md). The public package includes the offline viewer source, shell launchers and compiled components. Review it before publishing. NuGet.org does not allow an existing package version to be replaced.

## Configure NuGet once

On [Trusted Publishing](https://www.nuget.org/account/trustedpublishing), choose the account or organization that will own the package. Create a GitHub policy for repository owner `Hubert-Rybak`, repository `xray-core`, workflow file `publish.yml` and environment `nuget`. Limit the package pattern to `HubertRybak.Xray` and allow new packages and new versions. A new private repository policy can have a [seven-day activation window](https://learn.microsoft.com/nuget/nuget-org/trusted-publishing).

Only the publishing job has permission to request an OIDC token. Restrict the GitHub `nuget` environment to `master` in the repository settings where supported.

## Prepare a release

Keep the versions in [package.blood](../package.blood) and the [NuGet manifest](../packaging/dotnet/HubertRybak.Xray.nuspec) in sync. Download the two successful master build artifacts and extract the ZIP files into a clean `artifacts/` directory. Keep both archives and their SHA-256 files. Record the two run IDs with the release.

```bash
./install.sh --offline artifacts --pack feed --stable
version=0.1.0
package="feed/HubertRybak.Xray.$version.nupkg"
sha=$(sha256sum < "$package" | cut -d' ' -f1)
unzip -l "$package"
echo "$sha"
```

Check the archive for unexpected files and test the tool against a sample application. The stable flag uses the manifest version. Omitting it produces the usual private preview.

## Verify the exact package

Both source repositories are private. Transfer only the reviewed package to a temporary branch with no common history, so the workflow needs no cross-repository token. From the Core checkout, run the following in the same shell.

```bash
branch="nuget-staging/$version"
blob=$(git hash-object -w "$package")
tree=$(printf '100644 blob %s\t%s\n' "$blob" "${package##*/}" | git mktree)
commit=$(git commit-tree "$tree" -m "Stage Xray $version for NuGet verification")
git push --force-with-lease="refs/heads/$branch:" origin "$commit:refs/heads/$branch"
gh workflow run publish.yml --ref master -f version="$version" -f sha256="$sha"
```

The [workflow](../.github/workflows/publish.yml) checks the digest, installs the tool and maps a C# program. It saves the verified package for 30 days. With no NuGet username, it cannot publish. Find the successful verification run in [Actions](https://github.com/Hubert-Rybak/xray-core/actions/workflows/publish.yml). After verifying its artifact, remove only the staging branch you created.

```bash
git push --force-with-lease="refs/heads/$branch:$commit" origin ":refs/heads/$branch"
```

## Publish the verified build

Use the verification run's numeric ID and your NuGet profile name. The release job checks the package again on a fresh runner, obtains a short-lived key from NuGet and uploads the same bytes. To rehearse the download and install without publishing, omit the `nuget_user` input.

```bash
gh workflow run publish.yml --ref master -f version="$version" -f sha256="$sha" \
  -f source_run="$run_id" -f nuget_user="$nuget_username"
```

After NuGet finishes validation and indexing, check the [package page](https://www.nuget.org/packages/HubertRybak.Xray). In a clean .NET 10 environment on Linux x64, run `dotnet tool install -g HubertRybak.Xray` and confirm `xray providers` lists `csharp`.

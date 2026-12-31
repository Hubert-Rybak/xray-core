# Publish Xray reports in GitHub Actions

Copy [the C# workflow](../examples/github/xray.yml) to `.github/workflows/xray.yml` in the application repository. A push uploads a standalone map. An internal pull request compares the head with its merge base and adds or updates a single comment linking to the artifact.

## Configure access

1. Set the Actions repository variables `XRAY_CORE_REF` and `XRAY_CSHARP_REF` to full 40-character commit IDs of compatible tool revisions. Use each tool checkout's `git rev-parse HEAD` after verifying that commit is on GitHub.
2. The public Xray repositories work with the default GitHub Actions token. If you use private forks, change the checkout owners and set `XRAY_READ_TOKEN` to a fine-grained token with read-only Contents access to the two forks.
3. Ensure the repository allows the comment job to use `pull-requests: write`. The analysis job has read-only repository access. The comment job checks out no code.
4. Open a same-repository pull request. Download and extract the ZIP from the comment and open `xray.html` locally. GitHub requires repository access and the template expires artifacts after 14 days.

Fork PRs skip these jobs. Dependabot and restricted organizations may withhold secrets or comment permissions. Snapshots can include source excerpts from both revisions. On public repositories anyone with a GitHub account can download the artifacts. Check the scan root before enabling the workflow.

## Choose a scan root

For a large application, select the same relative directory in both revisions. Include the service hosts, shared projects, and relevant SQL scripts. A dedicated application directory keeps test methods out of the default map. Scan the full checkout when you need test callers. For example, with a `src` directory in both checkouts, run the following command after building the tools.

```bash
xray-core/build/xray map --provider csharp app/src xray.html baseline/src
```

Pin the same provider revision for both scans. Reports can include SQL script content and historical definitions. Review artifact access when widening the scan root.

## Change the language

Replace the provider checkout, pinned revision and toolchain installation with those required by the new provider. The core accepts a trusted provider directory at build time or a direct executable at scan time.

```bash
./xray-core/build.sh --with-provider xray-core/examples/providers/python
xray-core/build/xray map --provider python app xray.html baseline
```

The example requires Python source in both trees. On another CI platform, archive the output of the same CLI invocation. Omit the baseline directory for a single-revision report.

## Attach evidence from trusted tests

The example PR workflow scans application source without running it. Use a separate trusted build job for runtime collection. Building or testing a checkout executes code with the job's permissions. Avoid running untrusted changes with secrets, elevated tokens or production access. Keep the comment job separate.

The following Bash step assumes the tools are already built in `xray-core/build`, the application is checked out in `app`, and an optional base checkout is in `baseline`. Replace the test project path with your VSTest project.

```bash
set -eu
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
xray="$PWD/xray-core/build/xray"
provider="$PWD/xray-core/build/providers/xray-provider-csharp"

"$provider" instrument app "$work/plan" "Application"
dotnet test app/tests/Integration.Tests -c Release --artifacts-path "$work/build" \
  "-p:CustomAfterMicrosoftCommonTargets=$work/plan/Xray.targets" \
  -e "XRAY_TRACE_DIR=$work/traces" -e "XRAY_TRACE_CASE=integration"
"$provider" observe "$work/plan" "$work/traces" "$work/head.json"

args=()
if [[ -d baseline ]]; then
  "$xray" scan --provider csharp baseline "$work/base.json"
  args+=("$work/base.json")
fi
"$xray" render "$work/head.json" xray.html "${args[@]}"
```

To include baseline observations, repeat the trusted test build in a separate directory for the baseline and pass its observed snapshot as the final argument to `render`. Keep each revision's plans and traces separate. **Observed callers** supplements static impact when test data reaches an edit through a path missing from source.

Upload only `xray.html` with the same access controls as the repository. Discard the temporary source overlay, raw observations and instrumented binaries. Use the [provider runtime guide](https://github.com/Hubert-Rybak/xray-csharp/blob/master/docs/runtime.md) for case filters, checkpointing and coverage.

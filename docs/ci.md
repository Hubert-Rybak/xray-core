# Publish Xray reports in GitHub Actions

Copy [the C# workflow](../examples/github/xray.yml) to `.github/workflows/xray.yml` in the application repository. A push uploads a standalone map. An internal pull request compares the head with its merge base and adds or updates a single comment linking to the artifact.

## Configure access

1. Set the Actions repository variables `XRAY_CORE_REF` and `XRAY_CSHARP_REF` to full 40-character commit IDs of compatible tool revisions. Use each tool checkout's `git rev-parse HEAD` after verifying that commit is on GitHub.
2. For private tool repositories set the secret `XRAY_READ_TOKEN` to a fine-grained token with read-only Contents access to just the two tools. Change the checkout owners when hosting elsewhere.
3. Ensure the repository allows the comment job to use `pull-requests: write`. The analysis job has read-only repository access. The comment job checks out no code.
4. Open a same-repository pull request. Download and extract the ZIP from the comment and open `xray.html` locally. GitHub requires repository access and the template expires artifacts after 14 days.

Use the template where same-repository workflow authors are trusted with the read token. Fork PRs skip these jobs. Dependabot and restricted organizations may withhold secrets or comment permissions. Snapshots can include source excerpts from both revisions. Keep reports within the repository's access boundary.

## Change the language

Replace the provider checkout, pinned revision and toolchain installation with those required by the new provider. The core accepts a trusted provider directory at build time or a direct executable at scan time.

```bash
./xray-core/build.sh --with-provider xray-core/examples/providers/python
xray-core/build/xray map --provider python app xray.html baseline
```

The example requires Python source in both trees. On another CI platform, archive the output of the same CLI invocation. Omit the baseline directory for a single-revision report.

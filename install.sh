#!/usr/bin/env bash
# Install trusted CI builds without checking out or compiling either project.
set -euo pipefail

fail() { printf 'xray install: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'HELP'
Usage: bash install.sh [--dotnet | --prefix DIR | --pack DIR [--stable]] [--offline DIR] [--core-only]

By default, install Core and the C# provider under ~/.local on Linux x86-64.
  --dotnet       Install or update the global .NET 10 tool HubertRybak.Xray
  --pack DIR     Write the same .nupkg to DIR without installing it
  --stable       With --pack, use the release version in the package manifest
  --prefix DIR   Install to DIR/bin and DIR/lib instead of ~/.local
  --core-only    Skip the provider for a standalone Core install
  --offline DIR  Read trusted .tar.gz files and .sha256 sidecars from DIR
HELP
}

unpack() {
  local repo="Hubert-Rybak/xray-$1" name="xray-$1-linux-x64" run hash
  if [[ -z $offline ]]; then
    # Never select PR artifacts, even if they have the same name or head branch.
    run=$(gh api --hostname github.com "repos/$repo/actions/workflows/test.yml/runs?branch=master&status=success&per_page=50" \
      --jq ".workflow_runs | map(select(.head_repository.full_name == \"$repo\" and
        .path == \".github/workflows/test.yml\" and (.event == \"push\" or .event == \"workflow_dispatch\"))) | .[0].id // empty") \
      || fail "Cannot read $repo. Check gh auth status and Actions read access."
    [[ $run =~ ^[0-9]+$ ]] || fail "No successful master build found for $repo."
    printf 'Downloading %s from %s (run %s)\n' "$name" "$repo" "$run"
    # Some gh versions include a signed storage URL in network error messages.
    gh run download "$run" -R "github.com/$repo" -n "$name" -D "$downloads" 2>"$work/gh.log" \
      || fail "Cannot download $name. Check Actions read access and network access to GitHub artifact storage. Expired builds can be refreshed by running test.yml on master."
    version+=".$run"
  fi
  local archive="$downloads/$name.tar.gz"
  [[ -f $archive && -f $archive.sha256 ]] || fail "Expected $name.tar.gz and its .sha256 file in $downloads"
  hash=$(sha256sum < "$archive")
  hash=${hash%% *}
  [[ $(< "$archive.sha256") == "$hash  $name.tar.gz" ]] || fail "Checksum mismatch for $name"
  if [[ -n $offline ]]; then version+=".local-${hash:0:12}"; fi
  tar -xzf "$archive" -C "$stage" --no-same-owner
}

# Link a complete, tested directory in one rename. Only retire our own installs.
link_cli() {
  local bin="$prefix/bin" lib="$prefix/lib/xray" old
  mkdir -p -- "$bin" "$lib"
  old=$(readlink -- "$bin/xray" || true)
  if [[ -e "$bin/xray" || -L "$bin/xray" ]]; then
    [[ $old =~ ^\.\./lib/xray/(install\.[[:alnum:]]{8})/xray$ ]] \
      || fail "Refusing to overwrite $bin/xray. Choose another --prefix."
    old="$lib/${BASH_REMATCH[1]}"
    [[ -f $old/.xray-install && ! -L $old ]] || fail "Unmanaged installation at $old"
  fi
  new=$(mktemp -d "$lib/install.XXXXXXXX")
  mv -- "$stage"/{xray,xray-core,viewer.html,providers} "$new/"
  if [[ -d $stage/notices ]]; then mv -- "$stage/notices" "$new/"; fi
  printf '%s\n' "$version" > "$new/.xray-install"
  ln -s "../lib/xray/${new##*/}/xray" "$new/link"
  mv -Tf -- "$new/link" "$bin/xray"
  new=''
  if [[ -n $old ]]; then rm -rf -- "$old"; fi
  printf 'Installed %s/xray\n' "$bin"
  if [[ :$PATH: != *:"$bin":* ]]; then
    printf "Add Xray to this shell\n  export PATH=%q:\$PATH\n" "$bin"
  fi
}

main() {
  local mode='' prefix='' offline='' output='' core_only=false stable=false
  while (($#)); do
    case "$1" in
      --dotnet|--pack|--prefix)
        [[ -z $mode ]] || fail 'Choose one of --dotnet, --pack or --prefix.'
        mode=$1
        if [[ $mode == --pack ]]; then output=${2:?--pack needs a directory}; shift; fi
        if [[ $mode == --prefix ]]; then prefix=${2:?--prefix needs a directory}; shift; fi ;;
      --offline) offline=${2:?--offline needs a directory}; shift ;;
      --core-only) core_only=true ;;
      --stable) stable=true ;;
      -h|--help) usage; return ;;
      *) fail "Unknown option: $1. Run with --help for usage." ;;
    esac
    shift
  done
  if [[ $(uname -sm) != 'Linux x86_64' ]] || ! getconf GNU_LIBC_VERSION >/dev/null 2>&1; then
    fail 'Prebuilt packages require Linux x86-64 with glibc (including Ubuntu on WSL2).'
  fi
  [[ $stable == false || $mode == --pack ]] || fail '--stable requires --pack DIR.'
  if [[ $mode == --dotnet || $mode == --pack ]]; then
    [[ $core_only == false ]] || fail 'The .NET tool includes C#. Use --core-only with a direct install.'
    command -v dotnet >/dev/null || fail 'Install the .NET 10 SDK or use the direct install.'
  fi
  [[ -n $offline ]] || command -v gh >/dev/null || fail 'Install GitHub CLI and sign in with gh auth login.'

  umask 077
  work=$(mktemp -d)
  new=''
  trap 'rm -rf -- "$work"; if [[ -n $new ]]; then rm -rf -- "$new"; fi' EXIT
  local downloads=${offline:-"$work/downloads"} stage="$work/tool" version
  mkdir -p "$stage/providers"
  version=0.1.0-preview
  unpack core
  if [[ $core_only == false ]]; then unpack csharp; fi

  # Verify the runtime and report renderer without reading any user files.
  unset XRAY_PROVIDER_DIR XRAY_PROVIDER XRAY_PLUGIN XRAY_NAME
  if [[ $core_only == false ]]; then
    mkdir "$work/check"
    echo 'class Program { static void Main() {} }' > "$work/check/Program.cs"
    "$stage/xray" map --provider csharp "$work/check" "$work/check.html" >/dev/null
  else
    echo '{"version":1,"name":"Check","files":0,"warnings":[],"nodes":[]}' > "$work/check.json"
    "$stage/xray" render "$work/check.json" "$work/check.html" >/dev/null
  fi
  [[ -s $work/check.html ]] || fail 'The package failed its report check.'

  if [[ $mode == --dotnet || $mode == --pack ]]; then
    local feed=${output:-"$work/feed"}
    mkdir -p -- "$feed"
    feed=$(cd -- "$feed" && pwd)
    # Pack only the verified files. Do not evaluate a project in the caller's checkout.
    local -a version_args=()
    if [[ $stable == false ]]; then version_args=(--version "$version"); fi
    (cd "$stage" && dotnet pack HubertRybak.Xray.nuspec "${version_args[@]}" -o "$feed")
    if [[ $mode == --pack ]]; then return; fi
    (cd "$work" && dotnet tool update --global HubertRybak.Xray --version "$version" --source "$feed")
  else
    prefix=${prefix:-"$HOME/.local"}
    link_cli
  fi
  if [[ $core_only == false ]]; then printf 'Run this in your C# repository\n  xray map\n'; fi
}

main "$@"

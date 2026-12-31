#!/usr/bin/env bash
# Package only the outputs of ./build.sh. A local build/ can contain extra providers.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'Packaging requires Linux x86-64.' >&2; exit 1; }
mkdir -p dist
archive=xray-core-linux-x64.tar.gz
toolchain=$(dirname "$(readlink -f "$(command -v blood)")")
notices=$(mktemp -d)
trap 'rm -rf -- "$notices"' EXIT
mkdir -p "$notices/notices/blood"
install -Dm 644 LICENSE "$notices/notices/xray-core/LICENSE"
cp "$toolchain"/{LICENSE,UNICODE-LICENSE.txt,THIRD-PARTY-NOTICES.md} "$notices/notices/blood/"
tar -czf "dist/$archive" -C build xray xray-core viewer.html \
  -C ../packaging/dotnet HubertRybak.Xray.nuspec DotnetToolSettings.xml README.md \
  -C ../../docs xray.png -C "$notices" notices
(cd dist && sha256sum "$archive" > "$archive.sha256")

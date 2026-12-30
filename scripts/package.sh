#!/usr/bin/env bash
# Package only the outputs of ./build.sh. A local build/ can contain extra providers.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'Packaging requires Linux x86-64.' >&2; exit 1; }
mkdir -p dist
archive=xray-core-linux-x64.tar.gz
tar -czf "dist/$archive" -C build xray xray-core viewer.html \
  -C ../packaging/dotnet HubertRybak.Xray.nuspec DotnetToolSettings.xml README.md \
  -C ../../docs xray.png
(cd dist && sha256sum "$archive" > "$archive.sha256")

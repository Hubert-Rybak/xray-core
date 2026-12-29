#!/usr/bin/env bash
# Build the trusted tools before scanning the application.
set -euo pipefail
cd "$(dirname "$0")"
plugin=${XRAY_CSHARP:-../xray-csharp}
mkdir -p build
blood build --release -o build/xray-core
python3 scripts/bundle.py build/viewer.html
dotnet publish "$plugin/src/Xray.CSharp.csproj" --configuration Release \
  --output "$PWD/build/csharp" --no-self-contained
cp scripts/xray build/xray
chmod +x build/xray

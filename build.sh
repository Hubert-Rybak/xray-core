#!/usr/bin/env bash
# Build the core independently. Only run provider builds named by the caller.
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")" && pwd)
providers=()
while (($#)); do
  case "$1" in
    --with-provider)
      if [[ $# -lt 2 || ! -x "$2/build.sh" ]]; then
        echo 'Expected --with-provider DIR containing an executable build.sh' >&2
        exit 2
      fi
      providers+=("$(cd -- "$2" && pwd)")
      shift 2 ;;
    -h|--help) echo 'Usage: ./build.sh [--with-provider DIR]...'; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

cd "$root"
mkdir -p build/providers
install -Dm 644 LICENSE build/notices/xray-core/LICENSE
blood build --release -o build/xray-core
python3 scripts/bundle.py build/viewer.html
install -m 755 scripts/xray build/xray
for provider in "${providers[@]}"; do
  "$provider/build.sh" "$root/build/providers"
done

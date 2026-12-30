#!/usr/bin/env bash
set -euo pipefail
mkdir -p -- "$1"
install -m 755 "$(dirname "$0")/xray-provider-python" "$1/xray-provider-python"

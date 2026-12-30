#!/usr/bin/env bash
# Produce a repeatable comparison without modifying the sample checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cp -R examples/Storefront "$tmp/base"
sed -i 's/Total >= 100/Total >= 150/' "$tmp/base/Domain/Orders.cs"
sed -i 's/Quantity < 1/Quantity < 0/' "$tmp/base/Api/OrdersController.cs"
mkdir -p reports
build/xray map --provider csharp examples/Storefront reports/storefront.html "$tmp/base"

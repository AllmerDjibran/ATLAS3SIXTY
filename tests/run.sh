#!/usr/bin/env bash
# Jalankan seluruh tes ATLAS 3SIXTY (JS unit + API integration).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "== Unit test JavaScript =="
node "$ROOT/tests/js/utils.test.js"

echo
echo "== Tes integrasi API =="
bash "$ROOT/tests/api.sh"
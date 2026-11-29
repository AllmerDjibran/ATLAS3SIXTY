#!/usr/bin/env bash
# Jalankan seluruh tes ATLAS 3SIXTY (JS unit + API integration).
set -euo pipefail

# Child processes never inherit the application's live database selection.
unset ATLAS_DB_PATH ATLAS_DB_JOURNAL ATLAS_TEST_DB_OWNER_FILE
export ATLAS_DB_NAME=''

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "== Unit test JavaScript =="
node "$ROOT/tests/js/utils.test.js"

echo
echo "== Kulit CSS (token dan kartu) =="
node "$ROOT/tests/js/css-skin.test.js"

echo
echo "== Teks antarmuka berbahasa Inggris =="
node "$ROOT/tests/js/english-ui.test.js"

echo
echo "== Kode galat tetap sama dengan baseline =="
php "$ROOT/tests/fixtures/error_code_inventory.php" --check "$ROOT/tests/fixtures/error-codes-baseline.json"

echo
echo "== Tes integrasi API =="
bash "$ROOT/tests/api.sh"
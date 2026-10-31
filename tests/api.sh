#!/usr/bin/env bash
# ==========================================================
# ATLAS 3SIXTY - API integration tests
#
# Menjalankan salinan aplikasi di folder sementara dengan database dan
# folder uploads sendiri. Data asli (database/database.db, uploads/, port
# 8000) tidak pernah disentuh.
#
# Usage: bash tests/api.sh
# Env  : ATLAS_TEST_PORT (default 8099)
# ==========================================================
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${ATLAS_TEST_PORT:-8099}"
BASE="http://127.0.0.1:$PORT"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/atlas_api.XXXXXX")" || { echo "Gagal membuat folder sementara"; exit 1; }
APP="$TMP/app"
DB="$TMP/database.sqlite"
COOKIES="$TMP/cookies"
SERVER_PID=""
SERVER_LOG="$TMP/server.log"
LAST_BODY="$TMP/last.body"
LAST_STATUS=""
PASS=0
FAIL=0

cleanup() {
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        kill "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" 2>/dev/null || true
    fi
    rm -rf "$TMP"
}
trap cleanup EXIT INT TERM

ok() { PASS=$((PASS + 1)); }
bad() {
    FAIL=$((FAIL + 1))
    printf '  FAIL  %s\n' "$*"
    if [ -s "$LAST_BODY" ]; then
        printf '        body: %s\n' "$(tr -d '\n' < "$LAST_BODY" | head -c 300)"
    fi
}
section() { printf '\n=== %s ===\n' "$1"; }

expect_status() {
    if [ "$LAST_STATUS" = "$1" ]; then ok; else bad "$2: HTTP $LAST_STATUS (harusnya $1)"; fi
}
json_get() {
    php "$ROOT/tests/fixtures/json_get.php" "$LAST_BODY" "$1" 2>/dev/null
}
expect_json() {
    local actual
    actual="$(json_get "$1")"
    if [ "$actual" = "$2" ]; then ok; else bad "$3: $1=[$actual] (harusnya [$2])"; fi
}
expect_contains() {
    if grep -qF -- "$1" "$LAST_BODY"; then ok; else bad "$2: body tidak memuat [$1]"; fi
}
expect_file() {
    if [ -f "$APP/$1" ]; then ok; else bad "$2: file $1 tidak ada"; fi
}
expect_no_file() {
    if [ ! -e "$APP/$1" ]; then ok; else bad "$2: file $1 seharusnya sudah dihapus"; fi
}
count_files() { find "$1" -maxdepth 1 -type f 2>/dev/null | wc -l | tr -d ' '; }
db_scalar() {
    ATLAS_DB_PATH="$DB" php -r '$p = new PDO("sqlite:" . getenv("ATLAS_DB_PATH")); echo $p->query($argv[1])->fetchColumn();' "$1"
}

# ---------- Siapkan aplikasi & database sementara ----------
mkdir -p "$APP" "$COOKIES"
cp "$ROOT"/*.php "$APP"/
cp -r "$ROOT/partials" "$APP/"
mkdir -p "$APP/uploads/panos" "$APP/uploads/observations" "$APP/tools"
cp "$ROOT/tools/audit_uploads.php" "$APP/tools/"

ATLAS_DB_PATH="$DB" php "$ROOT/tests/fixtures/seed.php" "$APP" >/dev/null || { echo "Seed database gagal"; exit 1; }

# Gambar uji: PNG 1x1 valid dan file palsu ber-ekstensi .png
php -r 'file_put_contents($argv[1], base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII="));' "$TMP/valid.png"
printf 'bukan gambar' > "$TMP/fake.png"
# PNG valid + padding di atas kuota uji (1 MB) untuk menguji penolakan kuota.
php -r 'file_put_contents($argv[1], base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII=") . str_repeat("\0", 1200000));' "$TMP/big.png"

token_for() {
    curl -sS -b "$1" -c "$1" "$BASE/index.php" 2>/dev/null \
        | sed -n 's/.*<meta name="csrf-token" content="\([^"]*\)".*/\1/p' \
        | head -n 1
}

login() { # jar username password
    local jar="$1" user="$2" pass="$3" token
    token="$(token_for "$jar")"
    LAST_BODY="$TMP/login.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" \
        --data-urlencode "csrf=$token" \
        --data-urlencode "action_type=login" \
        --data-urlencode "inputUser=$user" \
        --data-urlencode "inputPass=$pass" \
        "$BASE/auth.php")"
}

api_get() { # path jar
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$2" -c "$2" "$BASE$1")"
}
api_form() { # method path jar key=value...
    local method="$1" path="$2" jar="$3" token
    shift 3
    token="$(token_for "$jar")"
    local args=(-sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" -X "$method" -H "X-CSRF-Token: $token")
    local kv
    for kv in "$@"; do args+=(--data-urlencode "$kv"); done
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl "${args[@]}" "$BASE$path")"
}
api_json() { # method path jar json
    local token
    token="$(token_for "$3")"
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$3" -c "$3" \
        -X "$1" -H "X-CSRF-Token: $token" -H 'Content-Type: application/json' \
        --data-binary "$4" "$BASE$2")"
}
api_upload() { # method path jar file field key=value...
    local method="$1" path="$2" jar="$3" file="$4" field="$5" token
    shift 5
    token="$(token_for "$jar")"
    local args=(-sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" -X "$method" -H "X-CSRF-Token: $token" -F "$field=@$file")
    local kv
    for kv in "$@"; do args+=(-F "$kv"); done
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl "${args[@]}" "$BASE$path")"
}

# ---------- Jalankan server uji ----------
ATLAS_DB_PATH="$DB" ATLAS_UPLOAD_QUOTA_MB=1 php -S "127.0.0.1:$PORT" -t "$APP" "$APP/router.php" > "$SERVER_LOG" 2>&1 &
SERVER_PID=$!

READY=0
for _ in $(seq 1 50); do
    if curl -sS -o /dev/null --max-time 2 "$BASE/index.php" 2>/dev/null; then READY=1; break; fi
    sleep 0.2
done
if [ "$READY" != "1" ]; then
    echo "Server uji gagal dijalankan di port $PORT. Log:"
    cat "$SERVER_LOG"
    exit 1
fi

echo "Server uji: $BASE (data sementara: $TMP)"

JAR_GUEST="$COOKIES/guest.jar"
JAR_ADMIN="$COOKIES/admin.jar"
JAR_CONTRIB="$COOKIES/contributor.jar"
JAR_VISITOR="$COOKIES/visitor.jar"
JAR_PENDING="$COOKIES/pending.jar"

# ==========================================================
section "Autentikasi & CSRF"
# ==========================================================
api_get "/getScenes.php" "$JAR_GUEST"
expect_status 401 "GET getScenes tanpa login"
expect_json "status" "error" "GET getScenes tanpa login"

api_get "/dashboardController.php" "$JAR_GUEST"
expect_status 401 "GET dashboard tanpa login"

api_get "/reportController.php?what=snippets" "$JAR_GUEST"
expect_status 401 "GET reports tanpa login"

api_form POST "/tagController.php" "$JAR_GUEST" "scene_id=1" "label=X" "pitch=0" "yaw=0"
expect_status 401 "POST tag tanpa login (CSRF valid)"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_GUEST" -c "$JAR_GUEST" \
    -X POST --data-urlencode "scene_id=1" "$BASE/tagController.php")"
expect_status 403 "POST tag tanpa token CSRF"

login "$JAR_ADMIN" "admin" "TestPass#2026"
expect_status 302 "Login admin"
login "$JAR_CONTRIB" "contributor" "TestPass#2026"
expect_status 302 "Login contributor"
login "$JAR_VISITOR" "visitor" "TestPass#2026"
expect_status 302 "Login visitor"
login "$JAR_PENDING" "pending" "TestPass#2026"
expect_status 302 "Login akun pending"

api_get "/getScenes.php" "$JAR_PENDING"
expect_status 403 "GET getScenes akun pending"

api_get "/getScenes.php" "$JAR_VISITOR"
expect_status 200 "GET getScenes visitor"
expect_json "status" "success" "GET getScenes visitor"

# ==========================================================
section "Scene & panorama (P0)"
# ==========================================================
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-A" "area=Area A" "latitude=-2.9" "longitude=104.7" \
    "captureDateTime=2026-01-02T10:00" "default_yaw=10" "default_pitch=0" "hfov=100" "cfgNorthOffset=0"
expect_status 200 "Tambah scene A"
expect_json "status" "success" "Tambah scene A"
SCENE_A_ID="$(json_get id)"
SCENE_A_PANO="$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_A_ID")"
expect_file "$SCENE_A_PANO" "Panorama scene A tersimpan"

local_pano_before="$(count_files "$APP/uploads/panos")"
api_form POST "/configFormController.php" "$JAR_ADMIN" \
    "sceneId=SCN-NOFILE" "latitude=0" "longitude=0"
expect_status 400 "Tambah scene tanpa file"
[ "$(count_files "$APP/uploads/panos")" = "$local_pano_before" ] && ok || bad "Tambah scene tanpa file meninggalkan file"

api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/fake.png" "panoramaUpload" \
    "sceneId=SCN-FAKE" "latitude=0" "longitude=0"
expect_status 400 "Tambah scene dengan gambar palsu"
[ "$(count_files "$APP/uploads/panos")" = "$local_pano_before" ] && ok || bad "Gambar palsu meninggalkan file"

api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-B" "area=Area B" "latitude=-2.8" "longitude=104.8" \
    "default_yaw=0" "default_pitch=0" "hfov=100" "cfgNorthOffset=0"
expect_status 200 "Tambah scene B"
SCENE_B_ID="$(json_get id)"

api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "id=$SCENE_A_ID" "sceneId=SCN-A2" "area=Area A" "latitude=-2.9" "longitude=104.7" \
    "default_yaw=20" "default_pitch=0" "hfov=100" "cfgNorthOffset=0"
expect_status 200 "Edit scene A dengan panorama baru"
SCENE_A_PANO_NEW="$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_A_ID")"
expect_file "$SCENE_A_PANO_NEW" "Panorama baru scene A tersimpan"
expect_no_file "$SCENE_A_PANO" "Panorama lama scene A dihapus setelah commit"

pano_before_missing="$(count_files "$APP/uploads/panos")"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "id=999999" "sceneId=SCN-GHOST" "latitude=0" "longitude=0"
expect_status 404 "Edit scene yang tidak ada"
[ "$(count_files "$APP/uploads/panos")" = "$pano_before_missing" ] && ok || bad "Edit scene hilang meninggalkan file"

api_get "/getScenes.php" "$JAR_ADMIN"
expect_status 200 "Daftar scene admin"
expect_contains "SCN-A2" "Daftar scene memuat scene A"

# ==========================================================
section "Tag"
# ==========================================================
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=Tag A" "pitch=5" "yaw=10" "icon=📌"
expect_status 200 "Tambah tag"
TAG_ID="$(json_get id)"

api_get "/tagController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_status 200 "Daftar tag per scene"
expect_contains "Tag A" "Daftar tag memuat label"

TAG_JSON="$(printf '{"updates":[{"id":%s,"label":"Tag A Updated"}]}' "$TAG_ID")"
api_json POST "/tagController.php" "$JAR_ADMIN" "$TAG_JSON"
expect_status 200 "Bulk update tag"
expect_json "saved" "1" "Bulk update tag tersimpan"

api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"link":"javascript:alert(1)"}]}' "$TAG_ID")"
expect_status 422 "Tag menolak URL berbahaya"

api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=999999" "label=Hantu" "pitch=0" "yaw=0"
expect_status 404 "Tambah tag ke scene yang tidak ada"

api_form POST "/tagController.php" "$JAR_VISITOR" \
    "scene_id=$SCENE_A_ID" "label=Visitor" "pitch=0" "yaw=0"
expect_status 403 "Visitor tidak boleh menambah tag"

api_form POST "/tagController.php" "$JAR_CONTRIB" \
    "scene_id=$SCENE_A_ID" "label=Tag Contributor" "pitch=1" "yaw=2"
expect_status 200 "Contributor boleh menambah tag"
TAG_CONTRIB_ID="$(json_get id)"

api_form POST "/tagController.php" "$JAR_ADMIN" "action=unknown"
expect_status 422 "POST tag tanpa scene_id"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_ADMIN" -c "$JAR_ADMIN" \
    -X DELETE -H "X-CSRF-Token: $(token_for "$JAR_ADMIN")" \
    --data-urlencode "id=$TAG_ID" "$BASE/tagController.php")"
expect_status 200 "Hapus tag"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_ADMIN" -c "$JAR_ADMIN" \
    -X DELETE -H "X-CSRF-Token: $(token_for "$JAR_ADMIN")" \
    --data-urlencode "id=$TAG_ID" "$BASE/tagController.php")"
expect_status 404 "Hapus tag yang sudah hilang"

# ==========================================================
section "Nav link"
# ==========================================================
api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$SCENE_B_ID" \
    "label=Ke B" "symbol=up" "pitch=0" "yaw=90" "target_pitch=0" "target_yaw=0"
expect_status 200 "Tambah nav link"

api_get "/navLinkController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_status 200 "Daftar nav link"
NAV_ID="$(json_get data.0.id)"
expect_json "data.0.target_scene_id" "$SCENE_B_ID" "Nav link menunjuk scene B"

api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$SCENE_A_ID" "label=Sama" "symbol=up"
expect_status 409 "Nav link ke scene sendiri"

api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=999999" "label=Hantu" "symbol=up"
expect_status 404 "Nav link ke scene yang tidak ada"

api_form PUT "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$SCENE_B_ID" "label=X" "symbol=up"
expect_status 405 "Metode nav link tidak didukung"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_ADMIN" -c "$JAR_ADMIN" \
    -X DELETE -H "X-CSRF-Token: $(token_for "$JAR_ADMIN")" \
    --data-urlencode "id=$NAV_ID" "$BASE/navLinkController.php")"
expect_status 200 "Hapus nav link"

# ==========================================================
section "Observation & media"
# ==========================================================
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs A" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" \
    "type=Corrosion" "status=Open" "description=Deskripsi" "pic=Tim" "due_date=2026-12-31"
expect_status 200 "Tambah observation"
OBS_ID="$(json_get data.id)"
OBS_PUBLIC_ID="$(json_get data.observation_id)"

api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_status 200 "Daftar observation per scene"
expect_contains "Obs A" "Daftar observation memuat judul"

api_get "/observationController.php?id=$OBS_ID" "$JAR_ADMIN"
expect_status 200 "Detail observation"
expect_json "data.status" "Open" "Status observation awal"

api_form POST "/observationController.php" "$JAR_ADMIN" "action=set_status" "id=$OBS_ID" "status=In Progress"
expect_status 200 "Ubah status observation"
expect_json "data.status" "In Progress" "Status observation baru"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Salah" "scene_id=999999" "pitch=0" "yaw=0"
expect_status 404 "Observation ke scene yang tidak ada"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Pitch" "scene_id=$SCENE_A_ID" "pitch=100" "yaw=0"
expect_status 422 "Observation pitch di luar batas"

api_form POST "/observationController.php" "$JAR_ADMIN" "action=unknown"
expect_status 405 "Aksi observation tidak dikenal"

api_upload POST "/observationController.php" "$JAR_ADMIN" "$TMP/valid.png" "file" "action=upload_media"
expect_status 200 "Upload media observation"
MEDIA_PATH="$(json_get path)"
expect_file "$MEDIA_PATH" "Media observation tersimpan"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "id=$OBS_ID" "title=Obs A" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" \
    "type=Corrosion" "status=In Progress" "description=Deskripsi" "pic=Tim" "due_date=2026-12-31" \
    "has_media_field=1" "media_paths[]=$MEDIA_PATH"
expect_status 200 "Simpan observation dengan media"
expect_json "data.media_count" "1" "Media observation terhubung"

api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$OBS_ID"
expect_status 200 "Hapus observation"
expect_no_file "$MEDIA_PATH" "Media observation ikut dihapus"
api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$OBS_ID"
expect_status 404 "Hapus observation yang sudah hilang"

# ==========================================================
section "User management"
# ==========================================================
api_form POST "/userManagement.php" "$JAR_CONTRIB" "action=add_user" "username=x" "password=StrongPass#2026"
expect_status 403 "Contributor tidak boleh menambah user"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=testuser" "password=StrongPass#2026" "role=visitor"
expect_status 200 "Admin menambah user"
TEST_USER_ID="$(db_scalar "SELECT id FROM users WHERE username = 'testuser'")"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=testuser" "password=StrongPass#2026" "role=visitor"
expect_status 409 "Username duplikat ditolak"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=weak" "password=123" "role=visitor"
expect_status 422 "Password lemah ditolak"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=update_user" "id=$TEST_USER_ID" "username=testuser" "status=approved" "role=contributor"
expect_status 200 "Update user"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=update_user" "id=999999" "username=ghost" "status=approved" "role=visitor"
expect_status 404 "Update user yang tidak ada"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=1"
expect_status 409 "Admin tidak boleh menghapus diri sendiri"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=unknown"
expect_status 405 "Aksi user tidak dikenal"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=$TEST_USER_ID"
expect_status 200 "Hapus user uji"

api_get "/getAccounts.php?ajax=1" "$JAR_ADMIN"
expect_status 200 "Admin membaca daftar akun"
expect_contains "admin" "Daftar akun memuat admin"

api_get "/getAccounts.php?ajax=1" "$JAR_CONTRIB"
expect_status 403 "Contributor tidak boleh membaca daftar akun"

# ==========================================================
section "PI, dashboard, reports, procedures"
# ==========================================================
api_get "/piController.php?action=settings" "$JAR_VISITOR"
expect_status 200 "Visitor membaca pengaturan PI"

api_form POST "/piController.php?action=settings" "$JAR_CONTRIB" "base_url=https://example.invalid/piwebapi"
expect_status 403 "Contributor tidak boleh mengubah pengaturan PI"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" "base_url=bukan-url"
expect_status 422 "Base URL PI tidak valid"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" \
    "base_url=https://example.invalid/piwebapi" "username=uji" "poll_interval=60"
expect_status 200 "Admin mengubah pengaturan PI"

api_get "/piController.php?action=settings" "$JAR_ADMIN"
expect_status 200 "Admin membaca pengaturan PI"
expect_json "data.baseUrl" "https://example.invalid/piwebapi" "Base URL PI tersimpan"
expect_json "data.hasPassword" "false" "Password PI kosong"

api_json POST "/piController.php?action=batch" "$JAR_ADMIN" '{"paths":[]}'
expect_status 200 "Batch PI tanpa path"
expect_json "data" "[]" "Batch PI tanpa path kosong"

api_get "/dashboardController.php" "$JAR_ADMIN"
expect_status 200 "Dashboard admin"
expect_json "status" "success" "Dashboard admin"
api_get "/dashboardController.php" "$JAR_PENDING"
expect_status 403 "Dashboard akun pending"

api_get "/reportController.php?what=snippets" "$JAR_VISITOR"
expect_status 200 "Reports snippets visitor"
api_get "/reportController.php?what=email_config" "$JAR_VISITOR"
expect_status 403 "Email config hanya admin"
api_get "/reportController.php?what=email_config" "$JAR_ADMIN"
expect_status 200 "Email config admin"
api_get "/reportController.php?what=bogus" "$JAR_ADMIN"
expect_status 400 "Parameter reports tidak dikenal"

api_get "/proceduresController.php?what=scenarios" "$JAR_VISITOR"
expect_status 200 "Procedures scenarios visitor"
api_get "/proceduresController.php?what=users" "$JAR_VISITOR"
expect_status 403 "Daftar user procedures hanya admin"
api_get "/proceduresController.php?what=bogus" "$JAR_ADMIN"
expect_status 422 "Parameter procedures tidak dikenal"

api_json POST "/proceduresController.php" "$JAR_CONTRIB" \
    '{"action":"save_scenario","scenario":{"id":"sc1","title":"Skenario"}}'
expect_status 403 "Contributor tidak boleh menyimpan skenario"

api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc1","title":"Skenario Uji","steps":[]}}'
expect_status 200 "Admin menyimpan skenario"

api_get "/proceduresController.php?what=scenarios" "$JAR_ADMIN"
expect_status 200 "Admin membaca skenario"
expect_contains "Skenario Uji" "Skenario tersimpan"

api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"save_run","run":{"id":"run1","scenarioId":"sc1","score":80,"passed":true}}'
expect_status 200 "Visitor menyimpan hasil simulasinya"
api_get "/proceduresController.php?what=runs" "$JAR_VISITOR"
expect_status 200 "Visitor membaca run miliknya"
expect_contains "run1" "Run visitor tersimpan"

api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc1"}'
expect_status 200 "Admin menghapus skenario"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc1"}'
expect_status 404 "Hapus skenario yang sudah hilang"

api_json POST "/proceduresController.php" "$JAR_ADMIN" 'bukan-json'
expect_status 422 "Body JSON procedures tidak valid"

# ==========================================================
section "Hapus scene & cascade"
# ==========================================================
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-DEL" "latitude=0" "longitude=0"
expect_status 200 "Tambah scene untuk dihapus"
SCENE_DEL_ID="$(json_get id)"
SCENE_DEL_PANO="$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_DEL_ID")"
expect_file "$SCENE_DEL_PANO" "Panorama scene hapus tersimpan"

api_form POST "/deleteScene.php" "$JAR_ADMIN" "id=$SCENE_DEL_ID"
expect_status 200 "Hapus scene"
expect_no_file "$SCENE_DEL_PANO" "Panorama scene ikut dihapus"

api_form POST "/deleteScene.php" "$JAR_ADMIN" "id=$SCENE_DEL_ID"
expect_status 404 "Hapus scene yang sudah hilang"

api_form POST "/deleteScene.php" "$JAR_VISITOR" "id=$SCENE_A_ID"
expect_status 403 "Visitor tidak boleh menghapus scene"

# ==========================================================
section "Keamanan upload (P3-1)"
# ==========================================================
pano_before_quota="$(count_files "$APP/uploads/panos")"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/big.png" "panoramaUpload" \
    "sceneId=SCN-BIG" "latitude=0" "longitude=0"
expect_status 413 "Panorama melebihi kuota ditolak"
[ "$(count_files "$APP/uploads/panos")" = "$pano_before_quota" ] && ok || bad "Panorama melebihi kuota meninggalkan file"

media_before_quota="$(count_files "$APP/uploads/observations")"
api_upload POST "/observationController.php" "$JAR_ADMIN" "$TMP/big.png" "file" "action=upload_media"
expect_status 413 "Media observation melebihi kuota ditolak"
[ "$(count_files "$APP/uploads/observations")" = "$media_before_quota" ] && ok || bad "Media melebihi kuota meninggalkan file"

api_get "/uploads/evil.php" "$JAR_GUEST"
expect_status 403 "Router menolak skrip di folder uploads"

UPLOAD_EVENTS="$(db_scalar "SELECT COUNT(*) FROM upload_events WHERE action = 'upload'")"
DELETE_EVENTS="$(db_scalar "SELECT COUNT(*) FROM upload_events WHERE action = 'delete'")"
[ "${UPLOAD_EVENTS:-0}" -gt 0 ] && ok || bad "Audit log tidak mencatat upload"
[ "${DELETE_EVENTS:-0}" -gt 0 ] && ok || bad "Audit log tidak mencatat delete"

# ==========================================================
section "Audit uploads (tools/audit_uploads.php)"
# ==========================================================
printf 'orphan-baru' > "$APP/uploads/panos/orphan_test.jpg"
printf 'orphan-lama' > "$APP/uploads/panos/orphan_old.jpg"
touch -d '3 days ago' "$APP/uploads/panos/orphan_old.jpg" 2>/dev/null || true
PANO_REF="$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_A_ID")"

AUDIT_OUT="$(ATLAS_DB_PATH="$DB" php "$APP/tools/audit_uploads.php" 2>&1)"
if printf '%s' "$AUDIT_OUT" | grep -q 'Orphan *: 2'; then ok; else bad "Audit uploads: orphan tidak terdeteksi"; printf '%s\n' "$AUDIT_OUT"; fi
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit dry-run menghapus file terpakai"

AUDIT_OUT="$(ATLAS_DB_PATH="$DB" php "$APP/tools/audit_uploads.php" --delete --older-than=24h 2>&1)"
[ ! -e "$APP/uploads/panos/orphan_old.jpg" ] && ok || bad "Audit gagal menghapus orphan lama"
[ -e "$APP/uploads/panos/orphan_test.jpg" ] && ok || bad "Audit menghapus orphan yang masih baru"
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit menghapus panorama yang dipakai"

AUDIT_OUT="$(ATLAS_DB_PATH="$DB" php "$APP/tools/audit_uploads.php" --delete 2>&1)"
[ ! -e "$APP/uploads/panos/orphan_test.jpg" ] && ok || bad "Audit gagal menghapus orphan baru"
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit full-delete menghapus panorama yang dipakai"

# ==========================================================
printf '\nHasil: %d lulus, %d gagal\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ] || exit 1
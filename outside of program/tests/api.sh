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

TEST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$TEST_DIR/../.." && pwd)"
PORT="${ATLAS_TEST_PORT:-8099}"
BASE="http://127.0.0.1:$PORT"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/atlas_api.XXXXXX")" || { echo "Gagal membuat folder sementara"; exit 1; }
APP="$TMP/app"
DB_HELPER="$TEST_DIR/fixtures/mysql_test_database.php"
# Never pass an inherited live database name (or legacy file settings) to a child.
unset ATLAS_DB_PATH ATLAS_DB_JOURNAL ATLAS_TEST_DB_OWNER_FILE
export ATLAS_DB_NAME=''
export ATLAS_TEST_DB_OWNER_FILE="$TMP/mysql-owner.json"
COOKIES="$TMP/cookies"
SERVER_PID=""
SERVER_LOG="$TMP/server.log"
LAST_BODY="$TMP/last.body"
LAST_STATUS=""
PASS=0
FAIL=0

cleanup() {
    local status=$?
    trap - EXIT INT TERM
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        kill "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" 2>/dev/null || true
    fi
    if [ -f "$ATLAS_TEST_DB_OWNER_FILE" ]; then
        if ! php "$DB_HELPER" drop; then
            printf 'Cleanup database gagal; receipt dan scratch dipertahankan: %s\n' "$TMP" >&2
            exit 1
        fi
    fi
    rm -rf "$TMP"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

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
    php "$TEST_DIR/fixtures/json_get.php" "$LAST_BODY" "$1" 2>/dev/null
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
expect_no_dir() {
    if [ ! -d "$APP/$1" ]; then ok; else bad "$2: folder $1 seharusnya sudah dihapus"; fi
}
count_files() { find "$1" -maxdepth 1 -type f 2>/dev/null | wc -l | tr -d ' '; }
db_scalar() {
    php "$DB_HELPER" scalar "$1"
}
api_get_headers() { # path jar
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -D "$TMP/headers" -o "$LAST_BODY" -w '%{http_code}' -b "$2" -c "$2" "$BASE$1")"
}
expect_header() { # name value label
    if grep -qi "^$1: *$2" "$TMP/headers" 2>/dev/null; then ok; else bad "$3: header $1 tidak sesuai"; fi
}
expect_not_contains() {
    if grep -qF -- "$1" "$LAST_BODY"; then bad "$2: body seharusnya tidak memuat [$1]"; else ok; fi
}
api_json_no_token() { # path jar json
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$2" -c "$2" \
        -X POST -H 'Content-Type: application/json' --data-binary "$3" "$BASE$1")"
}

# ---------- Siapkan aplikasi & database sementara ----------
mkdir -p "$APP" "$COOKIES"
cp "$ROOT"/*.php "$APP"/
cp -r "$ROOT/app" "$ROOT/config" "$ROOT/routes" "$ROOT/views" "$APP"/
mkdir -p "$APP/uploads/panos" "$APP/uploads/observations" "$APP/database"
mkdir -p "$APP/outside of program/tools" "$APP/database"
printf 'rahasia' > "$APP/outside of program/secret.txt"
printf 'ATLAS_TEST_SECRET=rahasia-env' > "$APP/.env"
cp "$ROOT/outside of program/tools/audit_uploads.php" "$APP/outside of program/tools/"
cp "$ROOT/database/schema_mysql.sql" "$APP/database/" || exit 1
# Buku panduan untuk helpManual.php (docs/ sendiri diblokir router).
mkdir -p "$APP/docs/tools"
cp "$ROOT"/docs/Buku_Panduan_*_ATLAS_3SIXTY.docx "$APP/docs/" || exit 1
cp "$ROOT/outside of program/docs/tools/build_manual_books.py" "$APP/docs/tools/" || exit 1

DB_NAME="$(php -r 'echo "atlas_test_" . bin2hex(random_bytes(16));')" || exit 1
[[ "$DB_NAME" =~ ^atlas_test_[a-f0-9]{32}$ ]] || { echo "Nama database uji tidak valid"; exit 1; }
export ATLAS_DB_NAME="$DB_NAME"
php "$DB_HELPER" create "$APP" || exit 1
php "$TEST_DIR/fixtures/seed.php" "$APP" >/dev/null || { echo "Seed database gagal"; exit 1; }

# Gambar uji: PNG 1x1 valid dan file palsu ber-ekstensi .png
php -r 'file_put_contents($argv[1], base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII="));' "$TMP/valid.png"
printf 'bukan gambar' > "$TMP/fake.png"
# PNG valid + padding di atas kuota uji (1 MB) untuk menguji penolakan kuota.
php -r 'file_put_contents($argv[1], base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII=") . str_repeat("\0", 1200000));' "$TMP/big.png"
printf 'bukan video' > "$TMP/fake.mp4"
printf '%%PDF-1.4\n%%EOF\n' > "$TMP/sample.pdf"
printf 'bukan pdf' > "$TMP/fake.pdf"
printf '<html></html>' > "$TMP/page.html"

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

# Suite ini mengirim ratusan request dari satu sesi admin dalam < 2 menit. Server
# utama berjalan dengan batas throttle tinggi (lihat awal server di bawah) agar
# pemeriksaan fungsional tidak tersandung; batas default 10/menit per pengguna
# diuji terpisah pada server sementara dengan setelan default.
refresh_admin() {
    login "$JAR_ADMIN" "admin" "TestPass#2026"
}

register() { # jar username password password2
    local jar="$1" user="$2" pass="$3" pass2="$4" token
    token="$(token_for "$jar")"
    LAST_BODY="$TMP/register.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" \
        --data-urlencode "csrf=$token" \
        --data-urlencode "action_type=register" \
        --data-urlencode "regUser=$user" \
        --data-urlencode "regPass=$pass" \
        --data-urlencode "regPass2=$pass2" \
        "$BASE/auth.php")"
}

api_get() { # path jar
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$2" -c "$2" "$BASE$1")"
}
api_form() { # method path jar key=value...
    local method="$1" path="$2" jar="$3" token
    shift 3
    LAST_BODY="$TMP/last.body"
    token="$(token_for "$jar")"
    local args=(-sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" -X "$method" -H "X-CSRF-Token: $token")
    local kv
    for kv in "$@"; do args+=(--data-urlencode "$kv"); done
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
    LAST_BODY="$TMP/last.body"
    token="$(token_for "$jar")"
    local args=(-sS -o "$LAST_BODY" -w '%{http_code}' -b "$jar" -c "$jar" -X "$method" -H "X-CSRF-Token: $token" -F "$field=@$file")
    local kv
    for kv in "$@"; do args+=(-F "$kv"); done
    LAST_STATUS="$(curl "${args[@]}" "$BASE$path")"
}

# ---------- Jalankan server uji ----------
# Refuse an occupied port before making HTTP requests (it may belong to a live app).
php -r '$s = @stream_socket_server("tcp://127.0.0.1:" . $argv[1], $errno, $error); if (!$s) { fwrite(STDERR, "Port uji tidak tersedia: $error\n"); exit(1); } fclose($s);' "$PORT" || exit 1
ATLAS_DB_NAME="$DB_NAME" ATLAS_UPLOAD_QUOTA_MB=1 \
    ATLAS_RATE_LIMIT_PER_MINUTE=100000 ATLAS_RATE_LIMIT_ANON_PER_MINUTE=100000 ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE=100000 \
    php -S "127.0.0.1:$PORT" -t "$APP" "$APP/router.php" > "$SERVER_LOG" 2>&1 &
SERVER_PID=$!

READY=0
for _ in $(seq 1 50); do
    kill -0 "$SERVER_PID" 2>/dev/null || break
    if curl --fail -sS -o /dev/null --max-time 2 "$BASE/index.php" 2>/dev/null; then READY=1; break; fi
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
JAR_THROW="$COOKIES/throwaway.jar"
JAR_REG="$COOKIES/register.jar"
JAR_LOCK="$COOKIES/lock.jar"
JAR_LOGOUT="$COOKIES/logout.jar"
JAR_TESTUSER="$COOKIES/testuser.jar"
JAR_TESTUSER2="$COOKIES/testuser2.jar"
JAR_ACCT="$COOKIES/acct.jar"
JAR_ACCT2="$COOKIES/acct2.jar"
JAR_RESET_TARGET="$COOKIES/reset-target.jar"

# ==========================================================
refresh_admin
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

api_get_headers "/index.php" "$JAR_GUEST"
expect_status 200 "Halaman login"
expect_header "X-Content-Type-Options" "nosniff" "Header nosniff"
expect_header "X-Frame-Options" "DENY" "Header frame options"
expect_header "Content-Security-Policy" ".*frame-ancestors 'none'" "Header CSP"

api_get_headers "/getScenes.php" "$JAR_GUEST"
expect_status 401 "Error JSON tanpa login"
expect_header "Content-Type" "application/json" "Error JSON content type"

api_get "/auth.php?action=session_check" "$JAR_GUEST"
expect_status 200 "Session check guest"
expect_json "valid" "false" "Session check guest tidak valid"
api_get "/auth.php?action=session_check" "$JAR_ADMIN"
expect_status 200 "Session check admin"
expect_json "valid" "true" "Session check admin valid"

api_form POST "/auth.php" "$JAR_GUEST" "action_type=session_activity"
expect_status 200 "Session activity guest"
expect_json "ok" "false" "Session activity guest ditolak"
api_form POST "/auth.php" "$JAR_ADMIN" "action_type=session_activity"
expect_status 200 "Session activity admin"
expect_json "ok" "true" "Session activity admin diterima"

api_json_no_token "/tagController.php" "$JAR_ADMIN" '{"updates":[]}'
expect_status 403 "POST JSON tanpa token CSRF"

login "$JAR_THROW" "contributor" "PasswordSalah#2026"
expect_status 302 "Login password salah"
api_get "/index.php" "$JAR_THROW"
expect_contains "Incorrect username or password" "Pesan login gagal"

register "$JAR_REG" "admin" "StrongPass#2026" "StrongPass#2026"
api_get "/index.php" "$JAR_REG"
expect_contains "Username is already registered" "Registrasi username duplikat"

register "$JAR_REG" "weakuser" "123" "123"
api_get "/index.php" "$JAR_REG"
expect_contains "Password must be at least 8 characters" "Registrasi password lemah"

register "$JAR_REG" "batas7" "Ab3#xyz" "Ab3#xyz"
api_get "/index.php" "$JAR_REG"
expect_contains "Password must be at least 8 characters" "Registrasi password 7 karakter ditolak"

register "$JAR_REG" "batas8" "Ab3#xyzw" "Ab3#xyzw"
api_get "/index.php" "$JAR_REG"
expect_contains "Registration saved successfully" "Registrasi password 8 karakter diterima"

register "$JAR_REG" "mismatch" "StrongPass#2026" "OtherPass#2026"
api_get "/index.php" "$JAR_REG"
expect_contains "Passwords do not match" "Registrasi password tidak sama"

register "$JAR_REG" "locktest" "LockPass#2026" "LockPass#2026"
api_get "/index.php" "$JAR_REG"
expect_contains "Registration saved successfully" "Registrasi valid"
[ "$(db_scalar "SELECT status FROM users WHERE username = 'locktest'")" = "pending" ] && ok || bad "User baru tidak berstatus pending"

for _ in 1 2 3 4 5; do login "$JAR_LOCK" "locktest" "SalahPass#2026"; done
login "$JAR_LOCK" "locktest" "LockPass#2026"
api_get "/index.php" "$JAR_LOCK"
expect_contains "Too many failed sign-in attempts" "Login terkunci setelah 5 kegagalan"
LOCK_ID="$(db_scalar "SELECT id FROM users WHERE username = 'locktest'")"
api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=$LOCK_ID"
expect_status 200 "Hapus user locktest"

login "$JAR_LOGOUT" "visitor" "TestPass#2026"
api_get "/getScenes.php" "$JAR_LOGOUT"
expect_status 200 "Visitor login sebelum logout"
api_get "/auth.php?logout=1" "$JAR_LOGOUT"
expect_status 302 "Logout tanpa CSRF"
api_get "/getScenes.php" "$JAR_LOGOUT"
expect_status 200 "Sesi bertahan setelah logout tanpa CSRF"
LOGOUT_TOKEN="$(token_for "$JAR_LOGOUT")"
api_get "/auth.php?logout=1&csrf=$LOGOUT_TOKEN" "$JAR_LOGOUT"
expect_status 302 "Logout dengan CSRF"
api_get "/getScenes.php" "$JAR_LOGOUT"
expect_status 401 "Sesi berakhir setelah logout"
api_get "/getScenes.php" "$JAR_VISITOR"
expect_status 401 "Token sesi lama tetap tidak valid setelah logout sesi terbaru"
login "$JAR_VISITOR" "visitor" "TestPass#2026"
api_get "/getScenes.php" "$JAR_VISITOR"
expect_status 200 "Visitor masuk kembali untuk pengujian berikutnya"

# Sesi tidak boleh berakhir karena idle: session_check tetap valid tanpa heartbeat
sleep 2
api_get "/auth.php?action=session_check" "$JAR_ADMIN"
expect_status 200 "Session check tanpa aktivitas"
expect_json "valid" "true" "Sesi tetap valid saat idle"

# ==========================================================
refresh_admin
section "Pengaturan akun & lupa kata sandi"
# ==========================================================
# Akun uji khusus agar perubahan nama/sandi tidak mengganggu akun seed.
register "$JAR_REG" "acct.test" "AwalPass#2026" "AwalPass#2026"
db_scalar "UPDATE users SET status = 'approved', role = 'visitor' WHERE username = 'acct.test'" >/dev/null
ACCT_ID="$(db_scalar "SELECT id FROM users WHERE username = 'acct.test'")"
login "$JAR_ACCT" "acct.test" "AwalPass#2026"
expect_status 302 "Login akun pengaturan akun"

api_get "/accountController.php" "$JAR_GUEST"
expect_status 401 "GET pengaturan akun tanpa login"

api_get "/accountController.php" "$JAR_PENDING"
expect_status 403 "GET pengaturan akun saat akun pending"

api_get "/accountController.php" "$JAR_ACCT"
expect_status 200 "GET pengaturan akun"
expect_json "status" "success" "Pengaturan akun berformat JSON"
expect_json "data.username" "acct.test" "Nama akun di pengaturan"
expect_json "data.role" "visitor" "Peran akun di pengaturan"

api_form POST "/accountController.php" "$JAR_ACCT" "action=verify_password" "current_password="
expect_status 422 "Verifikasi sandi kosong ditolak"
expect_contains "E-913" "Kode sandi sekarang wajib diisi"

api_form POST "/accountController.php" "$JAR_ACCT" "action=verify_password" "current_password=SalahPass#2026"
expect_status 422 "Verifikasi sandi salah ditolak"
expect_contains "E-913" "Kode sandi sekarang salah"

api_form POST "/accountController.php" "$JAR_ACCT" "action=verify_password" "current_password=AwalPass#2026"
expect_status 200 "Verifikasi sandi sekarang benar"

api_form POST "/accountController.php" "$JAR_ACCT" "action=change_password" \
    "current_password=SalahPass#2026" "new_password=BaruAkun#2026" "confirm_password=BaruAkun#2026"
expect_status 422 "Ganti sandi dengan sandi lama salah ditolak"

api_form POST "/accountController.php" "$JAR_ACCT" "action=change_password" \
    "current_password=AwalPass#2026" "new_password=BaruAkun#2026" "confirm_password=LainAkun#2026"
expect_status 422 "Konfirmasi sandi baru berbeda ditolak"
expect_contains "E-914" "Kode konfirmasi sandi tidak sama"

api_form POST "/accountController.php" "$JAR_ACCT" "action=change_password" \
    "current_password=AwalPass#2026" "new_password=pendek" "confirm_password=pendek"
expect_status 422 "Sandi baru lemah ditolak"
expect_contains "at least 8 characters" "Pesan kebijakan sandi baru"

api_form POST "/accountController.php" "$JAR_ACCT" "action=change_password" \
    "current_password=AwalPass#2026" "new_password=BaruAkun#2026" "confirm_password=BaruAkun#2026"
expect_status 200 "Ganti sandi sendiri berhasil"

login "$JAR_ACCT2" "acct.test" "AwalPass#2026"
expect_status 302 "Login dengan sandi lama dialihkan"
api_get "/index.php" "$JAR_ACCT2"
expect_contains "Incorrect username or password" "Sandi lama tidak berlaku lagi"
login "$JAR_ACCT2" "acct.test" "BaruAkun#2026"
expect_status 302 "Login dengan sandi baru berhasil"
api_get "/getScenes.php" "$JAR_ACCT2"
expect_status 200 "Sesi sandi baru bisa membaca scene"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=update_username" "username="
expect_status 422 "Nama pengguna kosong ditolak"
expect_contains "E-915" "Kode nama pengguna wajib diisi"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=update_username" "username=admin"
expect_status 409 "Nama pengguna yang sudah dipakai ditolak"
expect_contains "E-902" "Kode nama pengguna sudah digunakan"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=update_username" "username=bad<name"
expect_status 422 "Nama pengguna dengan karakter terlarang ditolak"
expect_contains "E-915" "Kode nama pengguna tidak valid"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=update_username" "username=acct.renamed"
expect_status 200 "Ubah nama pengguna sendiri berhasil"
expect_json "username" "acct.renamed" "Nama baru dikembalikan"
api_get "/accountController.php" "$JAR_ACCT2"
expect_json "data.username" "acct.renamed" "Nama akun tersimpan"
[ "$(db_scalar "SELECT username FROM users WHERE id = $ACCT_ID")" = "acct.renamed" ] && ok || bad "Nama pengguna tidak berubah di database"

api_upload POST "/accountController.php" "$JAR_ACCT2" "$TMP/fake.png" "avatar" "action=upload_avatar"
expect_status 422 "Foto profil palsu ditolak"
expect_contains "E-916" "Kode isi foto profil tidak valid"

api_upload POST "/accountController.php" "$JAR_ACCT2" "$TMP/fake.mp4" "avatar" "action=upload_avatar"
expect_status 422 "Format foto profil selain gambar ditolak"
expect_contains "Profile photos must be" "Pesan format foto profil"

api_upload POST "/accountController.php" "$JAR_ACCT2" "$TMP/valid.png" "avatar" "action=upload_avatar"
expect_status 200 "Unggah foto profil berhasil"
AVATAR_PATH="$(json_get "path")"
case "$AVATAR_PATH" in
    uploads/avatars/av_${ACCT_ID}_*.png) ok ;;
    *) bad "Path foto profil tidak sesuai pola: $AVATAR_PATH" ;;
esac
expect_file "$AVATAR_PATH" "File foto profil tersimpan"
[ "$(db_scalar "SELECT avatar FROM users WHERE id = $ACCT_ID")" = "$AVATAR_PATH" ] && ok || bad "Path foto profil tidak tersimpan di database"
api_get "/accountController.php" "$JAR_ACCT2"
expect_json "data.avatar" "$AVATAR_PATH" "GET pengaturan akun memuat foto profil"

api_upload POST "/accountController.php" "$JAR_ACCT2" "$TMP/valid.png" "avatar" "action=upload_avatar"
expect_status 200 "Ganti foto profil berhasil"
AVATAR_PATH2="$(json_get "path")"
expect_no_file "$AVATAR_PATH" "Foto profil lama dihapus saat diganti"
[ "$AVATAR_PATH" != "$AVATAR_PATH2" ] && ok || bad "Path foto profil baru tidak berbeda"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=remove_avatar"
expect_status 200 "Hapus foto profil berhasil"
expect_no_file "$AVATAR_PATH2" "File foto profil dihapus dari disk"
[ -z "$(db_scalar "SELECT COALESCE(avatar, '') FROM users WHERE id = $ACCT_ID")" ] && ok || bad "Kolom avatar tidak dikosongkan"

api_form POST "/accountController.php" "$JAR_ACCT2" "action=unknown"
expect_status 405 "Aksi pengaturan akun tidak dikenal"

# ---- Lupa kata sandi (layar Masuk) ----
api_get "/index.php?mode=reset" "$JAR_GUEST"
expect_status 200 "Halaman lupa kata sandi tampil"
expect_contains "Forgot password" "Judul lupa kata sandi"
expect_contains 'id="resetForm"' "Formulir lupa kata sandi"
expect_not_contains 'id="loginForm"' "Formulir masuk disembunyikan pada mode reset"

api_form POST "/auth.php" "$JAR_GUEST" "action_type=reset_request" "resetUser="
expect_status 302 "Permintaan reset tanpa username dialihkan"
api_get "/index.php?mode=reset" "$JAR_GUEST"
expect_contains "Username is required" "Pesan username wajib diisi"
expect_contains "E-109" "Kode username wajib diisi"

api_form POST "/auth.php" "$JAR_GUEST" "action_type=reset_request" "resetUser=ghost.user"
expect_status 302 "Permintaan reset akun tak dikenal dialihkan"
api_get "/index.php?mode=reset" "$JAR_GUEST"
expect_contains "Request sent. An admin will set a new password and share it with you." "Pesan permintaan reset terkirim"
[ "$(db_scalar "SELECT COUNT(*) FROM password_reset_requests WHERE username = 'ghost.user'")" = "0" ] && ok || bad "Akun tak dikenal tidak boleh membuat permintaan"

api_form POST "/auth.php" "$JAR_GUEST" "action_type=reset_request" "resetUser=acct.renamed"
expect_status 302 "Permintaan reset akun dikenal dialihkan"
api_get "/index.php?mode=reset" "$JAR_GUEST"
expect_contains "Request sent. An admin will set a new password and share it with you." "Konfirmasi permintaan reset tampil"
RESET_ID="$(db_scalar "SELECT id FROM password_reset_requests WHERE username = 'acct.renamed' AND handled_at IS NULL")"
[ -n "$RESET_ID" ] && ok || bad "Permintaan reset tersimpan di antrean"
RESET_AT="$(db_scalar "SELECT requested_at FROM password_reset_requests WHERE id = $RESET_ID")"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log WHERE action = 'auth.password_reset_request'")" = "1" ] && ok || bad "Permintaan reset tercatat di log"

api_form POST "/auth.php" "$JAR_GUEST" "action_type=reset_request" "resetUser=acct.renamed"
expect_status 302 "Permintaan ulang dialihkan"
api_get "/index.php?mode=reset" "$JAR_GUEST"
[ "$(db_scalar "SELECT COUNT(*) FROM password_reset_requests WHERE username = 'acct.renamed'")" = "1" ] && ok || bad "Permintaan ganda digabung jadi satu"
[ "$(db_scalar "SELECT requested_at FROM password_reset_requests WHERE id = $RESET_ID")" = "$RESET_AT" ] && ok || bad "Waktu permintaan berulang tidak berubah"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log WHERE action = 'auth.password_reset_request'")" = "1" ] && ok || bad "Permintaan berulang tidak menambah log"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_GUEST" -c "$JAR_GUEST" \
    -X POST --data-urlencode "action_type=reset_request" --data-urlencode "resetUser=admin" "$BASE/auth.php")"
expect_status 302 "Permintaan reset tanpa CSRF dialihkan"
api_get "/index.php?mode=reset" "$JAR_GUEST"
expect_contains "E-106" "Permintaan reset tanpa CSRF diberi kode E-106"

api_get "/passwordResetController.php" "$JAR_GUEST"
expect_status 401 "Antrean reset tanpa login"
api_get "/passwordResetController.php" "$JAR_CONTRIB"
expect_status 403 "Contributor tidak boleh melihat antrean reset"
api_get "/passwordResetController.php" "$JAR_ADMIN"
expect_status 200 "Admin membaca antrean reset"
expect_json "status" "success" "Antrean reset berformat JSON"
expect_contains "acct.renamed" "Antrean reset memuat akun peminta"

api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=done" "id=0"
expect_status 422 "Tandai selesai tanpa ID ditolak"
expect_contains "E-918" "Kode ID permintaan tidak valid"

api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=done" "id=$RESET_ID"
expect_status 200 "Tandai permintaan selesai"
[ -n "$(db_scalar "SELECT handled_at FROM password_reset_requests WHERE id = $RESET_ID")" ] && ok || bad "Permintaan tidak ditandai selesai"
api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=done" "id=$RESET_ID"
expect_status 404 "Permintaan yang sudah ditangani tidak ditemukan"
expect_contains "E-918" "Kode permintaan sudah ditangani"

register "$JAR_REG" "reset.target" "AwalPass#2026" "AwalPass#2026"
db_scalar "UPDATE users SET status = 'approved', role = 'visitor' WHERE username = 'reset.target'" >/dev/null
api_form POST "/auth.php" "$JAR_GUEST" "action_type=reset_request" "resetUser=reset.target"
api_get "/index.php?mode=reset" "$JAR_GUEST"
TARGET_REQ="$(db_scalar "SELECT id FROM password_reset_requests WHERE username = 'reset.target' AND handled_at IS NULL")"
[ -n "$TARGET_REQ" ] && ok || bad "Permintaan reset akun target tersimpan"

api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=reset_password" "id=$TARGET_REQ" "new_password=pendek"
expect_status 422 "Reset admin menolak sandi lemah"
api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=unknown" "id=$TARGET_REQ"
expect_status 405 "Aksi antrean reset tidak dikenal"

api_form POST "/passwordResetController.php" "$JAR_ADMIN" "action=reset_password" "id=$TARGET_REQ" "new_password=TargetBaru#2026"
expect_status 200 "Admin mereset sandi dari antrean"
expect_json "username" "reset.target" "Akun hasil reset dikembalikan"
login "$JAR_RESET_TARGET" "reset.target" "TargetBaru#2026"
expect_status 302 "Login dengan sandi hasil reset berhasil"
api_get "/getScenes.php" "$JAR_RESET_TARGET"
expect_status 200 "Sesi sandi hasil reset aktif"
[ -n "$(db_scalar "SELECT handled_at FROM password_reset_requests WHERE id = $TARGET_REQ")" ] && ok || bad "Permintaan reset target ditandai selesai"

api_get "/passwordResetController.php" "$JAR_ADMIN"
expect_not_contains "reset.target" "Antrean reset bersih setelah ditangani"

# ==========================================================
refresh_admin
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
expect_contains '"panorama"' "Daftar scene lengkap memuat panorama"
api_get "/getScenes.php?fields=list" "$JAR_ADMIN"
expect_status 200 "Daftar scene ringkas (fields=list)"
expect_contains '"area":"Area A"' "Daftar scene ringkas memuat area"
expect_not_contains '"panorama"' "Daftar scene ringkas tanpa kolom panorama"

api_get "/configFormController.php" "$JAR_ADMIN"
expect_status 405 "GET configForm ditolak"
api_form POST "/getScenes.php" "$JAR_ADMIN" "x=1"
expect_status 405 "POST getScenes ditolak"

pano_before_invalid="$(count_files "$APP/uploads/panos")"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-LAT" "latitude=91" "longitude=0"
expect_status 422 "Latitude di luar batas"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-LON" "latitude=0" "longitude=181"
expect_status 422 "Longitude di luar batas"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-TXT" "latitude=abc" "longitude=0"
expect_status 422 "Koordinat bukan angka"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-PITCH" "latitude=0" "longitude=0" "default_pitch=100"
expect_status 422 "Default pitch di luar batas"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-FOV" "latitude=0" "longitude=0" "hfov=0"
expect_status 422 "HFOV tidak valid"
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-DATE" "latitude=0" "longitude=0" "captureDateTime=bukan-tanggal"
expect_status 422 "Tanggal capture tidak valid"
[ "$(count_files "$APP/uploads/panos")" = "$pano_before_invalid" ] && ok || bad "Simpan tidak valid meninggalkan panorama"

api_form POST "/configFormController.php" "$JAR_ADMIN" \
    "id=$SCENE_A_ID" "sceneId=SCN-A2" "area=Area A" "latitude=-2.9" "longitude=104.7" \
    "default_yaw=20" "default_pitch=0" "hfov=100" "cfgNorthOffset=0"
expect_status 200 "Edit scene tanpa panorama baru"
[ "$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_A_ID")" = "$SCENE_A_PANO_NEW" ] && ok || bad "Edit tanpa file mengubah panorama"

# ==========================================================
refresh_admin
section "Tag"
# ==========================================================
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=Tag A" "pitch=5" "yaw=10" "icon=📌" "pi_stale_minutes=15"
expect_status 200 "Tambah tag"
TAG_ID="$(json_get id)"
[ "$(db_scalar "SELECT pi_stale_minutes FROM tags WHERE id = $TAG_ID")" = "15" ] && ok || bad "Batas stale tag tidak tersimpan"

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
    "tag_id=$TAG_ID" "scene_id=$SCENE_A_ID" "label=Tag A" "pitch=5" "yaw=10" "pi_stale_minutes=0"
expect_status 422 "Tag menolak batas stale 0"
api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"pi_stale_minutes":99999}]}' "$TAG_ID")"
expect_status 422 "Bulk tag menolak batas stale di luar rentang"
[ "$(db_scalar "SELECT pi_stale_minutes FROM tags WHERE id = $TAG_ID")" = "15" ] && ok || bad "Batas stale tag berubah setelah bulk ditolak"
api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"pi_stale_minutes":null}]}' "$TAG_ID")"
expect_status 200 "Bulk tag mengosongkan batas stale"
[ "$(db_scalar "SELECT pi_stale_minutes IS NULL FROM tags WHERE id = $TAG_ID")" = "1" ] && ok || bad "Batas stale tag tidak dikosongkan"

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

api_get "/tagController.php?scene_id=abc" "$JAR_ADMIN"
expect_status 422 "Tag dengan scene tidak valid"
api_get "/tagController.php?all=1" "$JAR_ADMIN"
expect_status 200 "Daftar semua tag"
expect_contains "Tag Contributor" "Daftar semua tag memuat contributor"

api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=Tag Pitch" "pitch=100" "yaw=0"
expect_status 422 "Tag menolak pitch di luar batas"
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=Tag Pitch" "pitch=abc" "yaw=0"
expect_status 422 "Tag menolak pitch bukan angka"
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=Tag Yaw" "pitch=0" "yaw=370"
expect_status 200 "Tag menormalisasi yaw"
TAG_YAW_ID="$(json_get id)"
[ "$(db_scalar "SELECT CAST(ROUND(yaw) AS SIGNED) FROM tags WHERE id = $TAG_YAW_ID")" = "10" ] && ok || bad "Yaw tag tidak dinormalisasi"

api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"pitch":100}]}' "$TAG_CONTRIB_ID")"
expect_status 422 "Bulk tag menolak pitch di luar batas"
api_get "/tagController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_contains "Tag Contributor" "Tag tetap utuh setelah bulk ditolak"

# Pesan bulk memakai bentuk tunggal/jamak bahasa Inggris yang benar.
api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"model":"M-1"}]}' "$TAG_CONTRIB_ID")"
expect_status 200 "Bulk tag satu baris"
expect_contains "(1 row)" "Pesan bulk tag satu baris memakai bentuk tunggal"
api_json POST "/tagController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"model":"M-2"},{"id":%s,"model":"M-2"}]}' "$TAG_CONTRIB_ID" "$TAG_YAW_ID")"
expect_status 200 "Bulk tag dua baris"
expect_contains "(2 rows)" "Pesan bulk tag dua baris memakai bentuk jamak"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_ADMIN" -c "$JAR_ADMIN" \
    -X DELETE -H "X-CSRF-Token: $(token_for "$JAR_ADMIN")" \
    --data-urlencode "id=$TAG_YAW_ID" "$BASE/tagController.php")"
expect_status 200 "Hapus tag yaw uji"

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
refresh_admin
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

api_get "/navLinkController.php?scene_id=abc" "$JAR_ADMIN"
expect_status 422 "Nav link dengan scene tidak valid"
api_get "/navLinkController.php?all=1" "$JAR_ADMIN"
expect_status 200 "Daftar semua nav link"
expect_contains "Ke B" "Daftar semua nav link memuat label"

api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$SCENE_B_ID" "label=Arah" "symbol=diagonal"
expect_status 422 "Simbol nav link tidak valid"
api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$SCENE_B_ID" "label=Terlalu Tinggi" "symbol=up" "pitch=100"
expect_status 422 "Pitch nav link di luar batas"

api_json POST "/navLinkController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"label":"Ke B Updated"}]}' "$NAV_ID")"
expect_status 200 "Bulk update nav link"
api_get "/navLinkController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_contains "Ke B Updated" "Bulk update nav link tersimpan"
api_json POST "/navLinkController.php" "$JAR_ADMIN" \
    "$(printf '{"updates":[{"id":%s,"symbol":"diagonal"}]}' "$NAV_ID")"
expect_status 422 "Bulk nav link menolak simbol tidak valid"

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
refresh_admin
section "Observation & media"
# ==========================================================
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs A" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" \
    "type=Corrosion" "status=Open" "description=Deskripsi" "pic=Tim" "due_date=2026-12-31"
expect_status 200 "Tambah observation"
OBS_ID="$(json_get data.id)"
OBS_PUBLIC_ID="$(json_get data.observation_id)"
# Waktu temuan (found_at, UTC): bawaan = waktu input; bisa diisi mundur; edit tanpa found_at mempertahankannya.
expect_json "data.found_at" "$(json_get data.created_at)" "Waktu temuan bawaan sama dengan waktu input"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Found" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" "found_at=2026-12-01 08:30:00"
expect_status 200 "Tambah observation dengan waktu temuan"
expect_json "data.found_at" "2026-12-01 08:30:00" "Waktu temuan tersimpan"
OBS_FOUND_ID="$(json_get data.id)"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "id=$OBS_FOUND_ID" "title=Obs Found 2" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2"
expect_status 200 "Edit observation tanpa waktu temuan"
expect_json "data.found_at" "2026-12-01 08:30:00" "Edit tanpa found_at mempertahankan waktu temuan"
for FOUND_BAD in "2999-01-01 00:00:00" "2026-02-30 10:00:00" "1999-12-31 23:59:59" "kemarin"; do
    api_form POST "/observationController.php" "$JAR_ADMIN" \
        "action=save" "title=Obs Found Salah" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" "found_at=$FOUND_BAD"
    expect_status 422 "Waktu temuan ditolak: $FOUND_BAD"
done
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Found Salah" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" "found_at=2999-01-01 00:00:00"
expect_contains "The found date cannot be in the future." "Pesan waktu temuan di masa depan"
api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$OBS_FOUND_ID"
expect_status 200 "Hapus observation uji waktu temuan"

api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_status 200 "Daftar observation per scene"
expect_contains "Obs A" "Daftar observation memuat judul"

api_get "/observationController.php?id=$OBS_ID" "$JAR_ADMIN"
expect_status 200 "Detail observation"
expect_json "data.status" "Open" "Status observation awal"

api_form POST "/observationController.php" "$JAR_ADMIN" "action=set_status" "id=$OBS_ID" "status=In Progress"
expect_status 200 "Ubah status observation"
expect_json "data.status" "In Progress" "Status observation baru"
api_get "/dashboardController.php" "$JAR_ADMIN"
expect_contains "In progress" "Aktivitas dashboard memakai status bahasa Inggris"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Salah" "scene_id=999999" "pitch=0" "yaw=0"
expect_status 404 "Observation ke scene yang tidak ada"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Pitch" "scene_id=$SCENE_A_ID" "pitch=100" "yaw=0"
expect_status 422 "Observation pitch di luar batas"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Pitch" "scene_id=$SCENE_A_ID" "pitch=-91" "yaw=0"
expect_status 422 "Observation pitch negatif di luar batas"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Tipe" "scene_id=$SCENE_A_ID" "pitch=0" "yaw=0" "type=Tidak Ada"
expect_status 422 "Tipe observation tidak dikenal"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Status" "scene_id=$SCENE_A_ID" "pitch=0" "yaw=0" "status=Hacked"
expect_status 422 "Status observation tidak valid"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Date" "scene_id=$SCENE_A_ID" "pitch=0" "yaw=0" "due_date=2026-02-30"
expect_status 422 "Due date tidak valid"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=" "scene_id=$SCENE_A_ID" "pitch=0" "yaw=0"
expect_status 422 "Judul observation wajib"

api_get "/observationController.php?id=999999" "$JAR_ADMIN"
expect_status 404 "Detail observation tidak ditemukan"

api_upload POST "/observationController.php" "$JAR_ADMIN" "$TMP/fake.mp4" "file" "action=upload_media"
expect_status 422 "Video palsu ditolak"
api_upload POST "/observationController.php" "$JAR_ADMIN" "$TMP/fake.png" "file" "action=upload_media"
expect_status 422 "Gambar palsu observation ditolak"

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
api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_ADMIN"
expect_status 200 "Daftar observation membawa media"
expect_json "data.0.media.0" "$MEDIA_PATH" "Media per baris daftar observation"
api_get "/observationController.php?compact=1" "$JAR_ADMIN"
expect_status 200 "Daftar observation ringkas membawa media"
expect_json "data.0.media.0" "$MEDIA_PATH" "Media per baris daftar ringkas"
api_get "/observationController.php?summary=1" "$JAR_ADMIN"
expect_status 200 "Ringkasan observation"
expect_json "data.total" "$(db_scalar "SELECT COUNT(*) FROM observations")" "Total observation ringkas"
expect_json "data.open" "$(db_scalar "SELECT COALESCE(SUM(CASE WHEN status <> 'Closed' THEN 1 ELSE 0 END), 0) FROM observations")" "Observation belum selesai"

api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "id=$OBS_ID" "title=Obs A" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" \
    "type=Corrosion" "status=In Progress" "description=Deskripsi" "pic=Tim" "due_date=2026-12-31" \
    "has_media_field=1" "media_paths[]=uploads/observations/../panos/x.png"
expect_status 422 "Media path traversal ditolak"
api_get "/observationController.php?id=$OBS_ID" "$JAR_ADMIN"
expect_json "data.media_count" "1" "Media lama tetap utuh"

api_json POST "/observationController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"bulk_update","updates":[{"id":%s,"status":"Closed"}]}' "$OBS_ID")"
expect_status 200 "Bulk update status observation"
expect_json "data.0.status" "Closed" "Status observation hasil bulk"
[ "$(db_scalar "SELECT COUNT(*) FROM observation_status_history WHERE observation_id = '$OBS_PUBLIC_ID'")" = "3" ] && ok || bad "Riwayat status tidak bertambah"

api_json POST "/observationController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"bulk_update","updates":[{"id":%s,"status":"Hacked"}]}' "$OBS_ID")"
expect_status 422 "Bulk observation menolak status tidak valid"
api_json POST "/observationController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"bulk_update","updates":[{"id":%s,"due_date":"2026-02-30"}]}' "$OBS_ID")"
expect_status 422 "Bulk observation menolak due date tidak valid"
api_json POST "/observationController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"bulk_update","updates":[{"id":%s,"pitch":100}]}' "$OBS_ID")"
expect_status 422 "Bulk observation menolak pitch di luar batas"
api_json POST "/observationController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"bulk_update","updates":[{"id":%s,"type":"Tidak Ada"}]}' "$OBS_ID")"
expect_status 422 "Bulk observation menolak tipe tidak dikenal"
api_get "/observationController.php?id=$OBS_ID" "$JAR_ADMIN"
expect_json "data.status" "Closed" "Status observation tidak berubah setelah bulk ditolak"

for i in 1 2 3 4 5 6; do printf 'extra' > "$APP/uploads/observations/extra$i.png"; done
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "id=$OBS_ID" "title=Obs A" "scene_id=$SCENE_A_ID" "pitch=1" "yaw=2" \
    "type=Corrosion" "status=Closed" "description=Deskripsi" "pic=Tim" "due_date=2026-12-31" \
    "has_media_field=1" \
    "media_paths[]=uploads/observations/extra1.png" "media_paths[]=uploads/observations/extra2.png" \
    "media_paths[]=uploads/observations/extra3.png" "media_paths[]=uploads/observations/extra4.png" \
    "media_paths[]=uploads/observations/extra5.png" "media_paths[]=uploads/observations/extra6.png"
expect_status 422 "Observation menolak lebih dari 5 media"
rm -f "$APP"/uploads/observations/extra*.png

api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$OBS_ID"
expect_status 200 "Hapus observation"
expect_no_file "$MEDIA_PATH" "Media observation ikut dihapus"
api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$OBS_ID"
expect_status 404 "Hapus observation yang sudah hilang"

# ==========================================================
refresh_admin
section "User management"
# ==========================================================
api_form POST "/userManagement.php" "$JAR_CONTRIB" "action=add_user" "username=x" "password=StrongPass#2026"
expect_status 403 "Contributor tidak boleh menambah user"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=testuser" "password=StrongPass#2026" "role=visitor"
expect_status 200 "Admin menambah user"
TEST_USER_ID="$(db_scalar "SELECT id FROM users WHERE username = 'testuser'")"

login "$JAR_TESTUSER" "testuser" "StrongPass#2026"
expect_status 302 "Login user baru"
api_get "/getScenes.php" "$JAR_TESTUSER"
expect_status 200 "User baru membaca scene"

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
    "action=reset_password" "id=$TEST_USER_ID" "new_password=123"
expect_status 422 "Reset password lemah ditolak"
api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=reset_password" "id=$TEST_USER_ID" "new_password=NewStrong#2026"
expect_status 200 "Reset password user"
api_get "/getScenes.php" "$JAR_TESTUSER"
expect_status 401 "Sesi user dicabut setelah reset password"
login "$JAR_TESTUSER2" "testuser" "NewStrong#2026"
expect_status 302 "Login dengan password baru"
api_get "/getScenes.php" "$JAR_TESTUSER2"
expect_status 200 "User login dengan password baru"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=update_user" "id=999999" "username=ghost" "status=approved" "role=visitor"
expect_status 404 "Update user yang tidak ada"

api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=update_user" "id=1" "username=admin" "status=approved" "role=visitor"
expect_status 409 "Admin tidak boleh menurunkan role sendiri"
[ "$(db_scalar "SELECT role FROM users WHERE id = 1")" = "admin" ] && ok || bad "Role admin berubah setelah update ditolak"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=1"
expect_status 409 "Admin tidak boleh menghapus diri sendiri"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=unknown"
expect_status 405 "Aksi user tidak dikenal"

db_scalar "INSERT INTO user_presence (username, last_seen) VALUES ('testuser', UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE last_seen = VALUES(last_seen)" >/dev/null
[ "$(db_scalar "SELECT COUNT(*) FROM user_presence WHERE username = 'testuser'")" = "1" ] && ok || bad "Presence user uji tidak tersimpan"

api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=$TEST_USER_ID"
expect_status 200 "Hapus user uji"
[ "$(db_scalar "SELECT COUNT(*) FROM user_presence WHERE username = 'testuser'")" = "0" ] && ok || bad "Presence akun terhapus masih ada"
api_get "/getScenes.php" "$JAR_TESTUSER2"
expect_status 401 "Sesi user berakhir setelah akun dihapus"

api_get "/getAccounts.php?ajax=1" "$JAR_ADMIN"
expect_status 200 "Admin membaca daftar akun"
expect_json "status" "success" "Daftar akun berformat JSON"
expect_contains "admin" "Daftar akun memuat admin"
api_get "/getAccounts.php?ajax=true&page=1&search_username=admin" "$JAR_ADMIN"
expect_status 200 "Pencarian akun"
expect_contains "admin" "Pencarian akun menemukan admin"
api_get "/getAccounts.php?ajax=true&search_username=zzz" "$JAR_ADMIN"
expect_contains "No data found" "Pencarian akun kosong"

api_get "/getAccounts.php?ajax=1" "$JAR_CONTRIB"
expect_status 403 "Contributor tidak boleh membaca daftar akun"

# ==========================================================
refresh_admin
section "PI, dashboard, reports, procedures"
# ==========================================================
api_get "/piController.php?action=settings" "$JAR_VISITOR"
expect_status 200 "Visitor membaca pengaturan PI"

api_form POST "/piController.php?action=settings" "$JAR_CONTRIB" "base_url=https://example.invalid/piwebapi"
expect_status 403 "Contributor tidak boleh mengubah pengaturan PI"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" "base_url=bukan-url"
expect_status 422 "Base URL PI tidak valid"
expect_json "code" "E-908" "Kode galat Base URL PI"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" "base_url=https://user:rahasia@example.invalid/piwebapi"
expect_status 422 "Base URL PI dengan kredensial ditolak"
expect_json "code" "E-908" "Kode galat kredensial pada Base URL PI"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" \
    "base_url=https://example.invalid/piwebapi" "username=uji" "poll_interval=60" "stale_minutes=0"
expect_status 422 "Batas stale default 0 ditolak"

api_form POST "/piController.php?action=settings" "$JAR_ADMIN" \
    "base_url=https://example.invalid/piwebapi" "username=uji" "poll_interval=60" "stale_minutes=10"
expect_status 200 "Admin mengubah pengaturan PI"

api_get "/piController.php?action=settings" "$JAR_ADMIN"
expect_status 200 "Admin membaca pengaturan PI"
expect_json "data.baseUrl" "https://example.invalid/piwebapi" "Base URL PI tersimpan"
expect_json "data.hasPassword" "false" "Password PI kosong"
expect_json "data.staleMinutes" "10" "Batas stale PI tersimpan"

api_json POST "/piController.php?action=batch" "$JAR_ADMIN" '{"paths":[]}'
expect_status 200 "Batch PI tanpa path"
expect_json "data" "[]" "Batch PI tanpa path kosong"

api_json POST "/piController.php?action=batch" "$JAR_ADMIN" 'bukan-json'
expect_status 422 "Body JSON batch PI tidak valid"
api_json POST "/piController.php?action=batch" "$JAR_ADMIN" '{"paths":"bukan-array"}'
expect_status 422 "Field paths batch PI bukan array"
MANY_PATHS="$(php -r 'echo json_encode(["paths" => array_map(fn($i) => "tag$i", range(1, 101))]);')"
api_json POST "/piController.php?action=batch" "$JAR_ADMIN" "$MANY_PATHS"
expect_status 422 "Batch PI lebih dari 100 tag ditolak"

# ---------- Throttling global: batas 10 permintaan/menit per pengguna per endpoint ----------
# Server utama memakai batas tinggi; batas default (10/menit per pengguna per
# endpoint, PI dan polling sesi dikecualikan, 60/menit per tamu per endpoint)
# diuji pada server sementara di port berikutnya.
api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=throttle.test" "password=ThrottlePass#2026" "role=visitor"
expect_status 200 "Admin menambah user uji throttle"
THROTTLE_USER_ID="$(db_scalar "SELECT id FROM users WHERE username = 'throttle.test'")"
api_form POST "/userManagement.php" "$JAR_ADMIN" \
    "action=add_user" "username=throttle.two" "password=ThrottlePass#2026" "role=visitor"
expect_status 200 "Admin menambah user uji throttle kedua"
THROTTLE_TWO_ID="$(db_scalar "SELECT id FROM users WHERE username = 'throttle.two'")"
# Observation sementara untuk menguji bucket detail (?id=) pada server throttle.
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Throttle" "scene_id=$SCENE_A_ID" "pitch=0" "yaw=0" \
    "type=Corrosion" "status=Open"
expect_status 200 "Tambah observation uji throttle"
THROTTLE_OBS_ID="$(json_get data.id)"

THROTTLE_PORT="$((PORT + 1))"
THROTTLE_BASE="http://127.0.0.1:$THROTTLE_PORT"
THROTTLE_LOG="$TMP/throttle-server.log"
php -r '$s = @stream_socket_server("tcp://127.0.0.1:" . $argv[1], $errno, $error); if (!$s) { fwrite(STDERR, "Port uji throttle tidak tersedia: $error\n"); exit(1); } fclose($s);' "$THROTTLE_PORT" || exit 1
ATLAS_DB_NAME="$DB_NAME" ATLAS_UPLOAD_QUOTA_MB=1 php -S "127.0.0.1:$THROTTLE_PORT" -t "$APP" "$APP/router.php" > "$THROTTLE_LOG" 2>&1 &
THROTTLE_PID=$!
THROTTLE_READY=0
for _ in $(seq 1 50); do
    kill -0 "$THROTTLE_PID" 2>/dev/null || break
    if curl --fail -sS -o /dev/null --max-time 2 "$THROTTLE_BASE/index.php" 2>/dev/null; then THROTTLE_READY=1; break; fi
    sleep 0.2
done
if [ "$THROTTLE_READY" = "1" ]; then ok; else bad "Server uji throttle gagal dijalankan"; cat "$THROTTLE_LOG"; fi

BASE_MAIN="$BASE"
BASE="$THROTTLE_BASE"
JAR_THROTTLE="$COOKIES/throttle.jar"
login "$JAR_THROTTLE" "throttle.test" "ThrottlePass#2026"
expect_status 302 "Login user uji throttle"

# Polling sesi otomatis (session_check tiap 10 detik + heartbeat session_activity)
# tidak dihitung dan tidak ditolak: 15 permintaan tetap 200 dan kuota tetap utuh.
POLL_OK=1
for _ in $(seq 1 12); do
    api_get "/auth.php?action=session_check" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then POLL_OK=0; break; fi
done
for _ in $(seq 1 3); do
    api_form POST "/auth.php" "$JAR_THROTTLE" "action_type=session_activity"
    if [ "$LAST_STATUS" != "200" ]; then POLL_OK=0; break; fi
done
[ "$POLL_OK" = "1" ] && ok || bad "Polling sesi otomatis harus selalu 200 tanpa memakai kuota (dapat $LAST_STATUS)"

# Permintaan PI tidak dihitung dan tidak dibatasi.
PI_EXEMPT_OK=1
for _ in $(seq 1 5); do
    api_get "/piController.php?action=settings" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then PI_EXEMPT_OK=0; break; fi
done
[ "$PI_EXEMPT_OK" = "1" ] && ok || bad "Permintaan PI sebelum kuota habis harus 200 (dapat $LAST_STATUS)"

# Pengguna masuk: 10 permintaan non-PI pertama lolos, ke-11 ditolak.
THROTTLE_OK=1
THROTTLE_LAST=0
for i in $(seq 1 10); do
    api_get "/getScenes.php" "$JAR_THROTTLE"
    THROTTLE_LAST=$i
    if [ "$LAST_STATUS" != "200" ]; then THROTTLE_OK=0; break; fi
done
[ "$THROTTLE_OK" = "1" ] && ok || bad "Pengguna: permintaan ke-$THROTTLE_LAST dalam kuota harus 200, dapat $LAST_STATUS"

LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -D "$TMP/headers" -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_THROTTLE" -c "$JAR_THROTTLE" \
    "$BASE/getScenes.php")"
expect_status 429 "Permintaan non-PI ke-11 ditolak"
expect_json "status" "error" "Status galat throttle"
expect_json "code" "E-104" "Kode galat throttle"
expect_contains "Too many requests. Please wait a moment." "Pesan throttle"
expect_header "Retry-After" "[0-9]" "Header Retry-After throttle"
THROTTLE_RETRY_AFTER="$(tr -d '\r' < "$TMP/headers" | awk 'tolower($1)=="retry-after:" {print $2}')"
if [ -n "$THROTTLE_RETRY_AFTER" ] && [ "$THROTTLE_RETRY_AFTER" -ge 1 ] 2>/dev/null && [ "$THROTTLE_RETRY_AFTER" -le 60 ]; then ok; else bad "Retry-After di luar 1..60: [$THROTTLE_RETRY_AFTER]"; fi
expect_json "retry_after" "$THROTTLE_RETRY_AFTER" "Field retry_after sama dengan Retry-After"

# Endpoint lain tetap punya kuota sendiri (10/menit per endpoint), sedangkan
# endpoint yang sama tetap ditolak walau parameternya berbeda.
api_get "/dashboardController.php" "$JAR_THROTTLE"
expect_status 200 "Endpoint lain tetap boleh saat satu endpoint habis kuota"
api_get "/getScenes.php?fields=list" "$JAR_THROTTLE"
expect_status 429 "Endpoint yang sama dengan parameter lain tetap ditolak"

# Media lewat serveUpload.php dihitung per berkas: halaman berisi banyak foto
# tidak boleh menghabiskan satu kuota bersama, tetapi spam berkas yang sama ditolak.
MEDIA_OK=1
for i in $(seq 1 12); do
    api_get "/serveUpload.php?f=panos/tidak-ada-$i.jpg" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "404" ]; then MEDIA_OK=0; break; fi
done
[ "$MEDIA_OK" = "1" ] && ok || bad "Dua belas berkas media berbeda tidak boleh kena batas (dapat $LAST_STATUS)"
for _ in $(seq 1 10); do api_get "/serveUpload.php?f=panos/sama.jpg" "$JAR_THROTTLE"; done
api_get "/serveUpload.php?f=panos/sama.jpg" "$JAR_THROTTLE"
expect_status 429 "Berkas media yang sama ke-11 ditolak"

# Satu controller dengan aksi berbeda (?what=) punya kuota sendiri: halaman
# Procedures memanggil ?what=scenarios dan ?what=runs pada render yang sama.
PROC_OK=1
for _ in $(seq 1 10); do
    api_get "/proceduresController.php?what=scenarios" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then PROC_OK=0; break; fi
done
[ "$PROC_OK" = "1" ] && ok || bad "Aksi procedures ?what=scenarios dalam kuota harus 200 (dapat $LAST_STATUS)"
api_get "/proceduresController.php?what=scenarios" "$JAR_THROTTLE"
expect_status 429 "Aksi procedures ?what=scenarios ke-11 ditolak"
api_get "/proceduresController.php?what=runs" "$JAR_THROTTLE"
expect_status 200 "Aksi procedures ?what=runs tetap boleh saat ?what=scenarios habis"

# observationController.php: daftar (list), ringkasan (summary=1), per scene
# (scene_id), dan detail (id) punya kuota sendiri-sendiri. Nilai id/scene_id
# tidak memecah bucket, jadi mengganti-ganti id tetap kena batas yang sama.
OBS_OK=1
for _ in $(seq 1 10); do
    api_get "/observationController.php" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then OBS_OK=0; break; fi
done
[ "$OBS_OK" = "1" ] && ok || bad "Observation list dalam kuota harus 200 (dapat $LAST_STATUS)"
api_get "/observationController.php" "$JAR_THROTTLE"
expect_status 429 "Observation list ke-11 ditolak"
api_get "/observationController.php?compact=1" "$JAR_THROTTLE"
expect_status 429 "Observation list dengan parameter lain tetap ditolak"

api_get "/observationController.php?summary=1" "$JAR_THROTTLE"
expect_status 200 "Observation summary tetap boleh saat list habis"
OBS_OK=1
for _ in $(seq 1 9); do
    api_get "/observationController.php?summary=1" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then OBS_OK=0; break; fi
done
[ "$OBS_OK" = "1" ] && ok || bad "Observation summary dalam kuota harus 200 (dapat $LAST_STATUS)"
api_get "/observationController.php?summary=1" "$JAR_THROTTLE"
expect_status 429 "Observation summary ke-11 ditolak"

api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_THROTTLE"
expect_status 200 "Observation scene tetap boleh saat list dan summary habis"
OBS_OK=1
for _ in $(seq 1 9); do
    api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then OBS_OK=0; break; fi
done
[ "$OBS_OK" = "1" ] && ok || bad "Observation scene dalam kuota harus 200 (dapat $LAST_STATUS)"
api_get "/observationController.php?scene_id=$SCENE_A_ID" "$JAR_THROTTLE"
expect_status 429 "Observation scene ke-11 ditolak"
api_get "/observationController.php?scene_id=999999" "$JAR_THROTTLE"
expect_status 429 "Observation scene dengan scene_id lain tetap ditolak"

api_get "/observationController.php?id=$THROTTLE_OBS_ID" "$JAR_THROTTLE"
expect_status 200 "Observation detail tetap boleh saat jenis tampilan lain habis"
OBS_OK=1
for _ in $(seq 1 9); do
    api_get "/observationController.php?id=$THROTTLE_OBS_ID" "$JAR_THROTTLE"
    if [ "$LAST_STATUS" != "200" ]; then OBS_OK=0; break; fi
done
[ "$OBS_OK" = "1" ] && ok || bad "Observation detail dalam kuota harus 200 (dapat $LAST_STATUS)"
api_get "/observationController.php?id=$THROTTLE_OBS_ID" "$JAR_THROTTLE"
expect_status 429 "Observation detail ke-11 ditolak"
api_get "/observationController.php?id=999999" "$JAR_THROTTLE"
expect_status 429 "Observation detail dengan id lain tetap ditolak"

# PI tetap boleh walau kuota pengguna sudah habis.
api_get "/piController.php?action=settings" "$JAR_THROTTLE"
expect_status 200 "Permintaan PI tetap boleh saat kuota pengguna habis"

# Pengguna lain punya kuota sendiri (10/menit per akun).
JAR_THROTTLE_OTHER="$COOKIES/throttle-other.jar"
login "$JAR_THROTTLE_OTHER" "throttle.two" "ThrottlePass#2026"
expect_status 302 "Login pengguna lain di server uji throttle"
api_get "/getScenes.php" "$JAR_THROTTLE_OTHER"
expect_status 200 "Pengguna lain tetap bisa request saat kuota user lain habis"

# Throttling PI (piController.php): aksi test/batch dibatasi 10/menit per
# pengguna, terpisah dari limiter global yang mengecualikan PI.
PI_TOKEN="$(token_for "$JAR_THROTTLE_OTHER")"
PI_THROTTLE_OK=1
for _ in $(seq 1 10); do
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_THROTTLE_OTHER" -c "$JAR_THROTTLE_OTHER" \
        -X POST -H "X-CSRF-Token: $PI_TOKEN" -H 'Content-Type: application/json' \
        --data-binary '{"paths":[]}' "$BASE/piController.php?action=batch")"
    if [ "$LAST_STATUS" != "200" ]; then PI_THROTTLE_OK=0; break; fi
done
[ "$PI_THROTTLE_OK" = "1" ] && ok || bad "PI batch dalam kuota harus 200 (dapat $LAST_STATUS)"
LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -D "$TMP/headers" -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_THROTTLE_OTHER" -c "$JAR_THROTTLE_OTHER" \
    -X POST -H "X-CSRF-Token: $PI_TOKEN" -H 'Content-Type: application/json' \
    --data-binary '{"paths":[]}' "$BASE/piController.php?action=batch")"
expect_status 429 "PI batch ke-11 ditolak"
expect_json "code" "E-512" "Kode galat throttle PI"
expect_contains "Too many PI requests." "Pesan throttle PI"
expect_header "Retry-After" "[0-9]" "Header Retry-After throttle PI"

# Tamu (tanpa login) dibatasi per IP: 60 request pertama lolos, ke-61 ditolak.
JAR_THROTTLE_ANON="$COOKIES/throttle-anon.jar"
ANON_OK=1
ANON_LAST=0
for i in $(seq 1 60); do
    LAST_BODY="$TMP/last.body"
    LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_THROTTLE_ANON" -c "$JAR_THROTTLE_ANON" "$BASE/index.php")"
    ANON_LAST=$i
    if [ "$LAST_STATUS" != "200" ]; then ANON_OK=0; break; fi
done
[ "$ANON_OK" = "1" ] && ok || bad "Tamu: permintaan ke-$ANON_LAST dalam kuota harus 200, dapat $LAST_STATUS"
LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -D "$TMP/headers" -o "$LAST_BODY" -w '%{http_code}' -b "$JAR_THROTTLE_ANON" -c "$JAR_THROTTLE_ANON" "$BASE/index.php")"
expect_status 429 "Tamu ke-61 ditolak"
expect_json "code" "E-104" "Kode galat throttle tamu"
expect_header "Retry-After" "[0-9]" "Header Retry-After throttle tamu"

BASE="$BASE_MAIN"
if [ -n "${THROTTLE_PID:-}" ] && kill -0 "$THROTTLE_PID" 2>/dev/null; then
    kill "$THROTTLE_PID" 2>/dev/null || true
    wait "$THROTTLE_PID" 2>/dev/null || true
fi

api_form POST "/observationController.php" "$JAR_ADMIN" "action=delete" "id=$THROTTLE_OBS_ID"
expect_status 200 "Hapus observation uji throttle"
api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=$THROTTLE_USER_ID"
expect_status 200 "Hapus user uji throttle"
api_form POST "/userManagement.php" "$JAR_ADMIN" "action=delete_user" "id=$THROTTLE_TWO_ID"
expect_status 200 "Hapus user uji throttle kedua"

api_get "/dashboardController.php" "$JAR_ADMIN"
expect_status 200 "Dashboard admin"
expect_json "status" "success" "Dashboard admin"
expect_json "canViewUsers" "true" "Dashboard admin boleh melihat user"
expect_contains '"name":"Contributor"' "Dashboard memakai label peran bahasa Inggris"
expect_not_contains '"name":"Kontributor"' "Label peran Indonesia tidak dikirim"
db_scalar "INSERT INTO rp_report_log (action, report_title, recipients, file_name, user, timestamp) VALUES ('email','Laporan Email','','','admin','2099-01-01T00:00:03+00:00'),('print','Laporan Cetak','','','admin','2099-01-01T00:00:02+00:00'),('save','Laporan Simpan','','','admin','2099-01-01T00:00:01+00:00')" >/dev/null
api_get "/dashboardController.php" "$JAR_ADMIN"
expect_contains "Report sent: Laporan Email" "Aktivitas laporan email berbahasa Inggris"
expect_contains "Report printed: Laporan Cetak" "Aktivitas laporan cetak berbahasa Inggris"
expect_contains "Report saved: Laporan Simpan" "Aktivitas laporan simpan berbahasa Inggris"
[ "$(json_get stats.kpis.scenes)" = "$(db_scalar 'SELECT COUNT(*) FROM scenes')" ] && ok || bad "Statistik scene dashboard tidak sesuai"
api_get "/dashboardController.php" "$JAR_VISITOR"
expect_status 200 "Dashboard visitor"
expect_json "canViewUsers" "false" "Dashboard visitor tidak boleh melihat user"
api_get "/dashboardController.php" "$JAR_PENDING"
expect_status 403 "Dashboard akun pending"
# CA-08: penyebut kartu Active users = akun approved saja; pembilang tidak melebihinya.
api_get "/dashboardController.php" "$JAR_ADMIN"
[ "$(json_get stats.kpis.users)" = "$(db_scalar "SELECT COUNT(*) FROM users WHERE status = 'approved'")" ] && ok || bad "Penyebut Active users bukan jumlah akun approved"
DASH_ACTIVE="$(json_get stats.kpis.activeUsers)"; DASH_USERS="$(json_get stats.kpis.users)"
[ -n "$DASH_ACTIVE" ] && [ "$DASH_ACTIVE" -le "$DASH_USERS" ] && ok || bad "Active users ($DASH_ACTIVE) melebihi akun approved ($DASH_USERS)"
[ "$DASH_ACTIVE" = "$(db_scalar "SELECT COUNT(*) FROM user_presence p JOIN users u ON u.username = p.username WHERE u.status = 'approved' AND p.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)")" ] && ok || bad "Active users tidak menghitung presence akun approved"

# CA-12: buku panduan sesuai peran lewat helpManual.php, hanya untuk sesi approved.
DOCX_TYPE="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
api_get "/helpManual.php" "$JAR_GUEST"
expect_status 401 "Buku panduan tanpa login ditolak"
expect_json "code" "E-101" "Kode galat buku panduan tanpa login"
api_get "/helpManual.php" "$JAR_PENDING"
expect_status 403 "Buku panduan akun pending ditolak"
expect_json "code" "E-103" "Kode galat buku panduan akun pending"
for pair in "$JAR_ADMIN:Admin" "$JAR_CONTRIB:Kontributor" "$JAR_VISITOR:Pengunjung"; do
    jar="${pair%:*}"; book="${pair##*:}"
    api_get_headers "/helpManual.php" "$jar"
    expect_status 200 "Buku panduan $book terunduh"
    expect_header "Content-Type" "$DOCX_TYPE" "Jenis berkas buku panduan $book"
    expect_header "Content-Disposition" "attachment; filename=\"Buku_Panduan_${book}_ATLAS_3SIXTY.docx\"" "Nama berkas buku panduan $book"
    cmp -s "$LAST_BODY" "$APP/docs/Buku_Panduan_${book}_ATLAS_3SIXTY.docx" && ok || bad "Isi buku panduan $book tidak sama dengan berkas"
done
# Klien yang meminta gzip tetap menerima berkas utuh (kompresi zlib router dilepas sebelum readfile).
LAST_BODY="$TMP/last.body"
LAST_STATUS="$(curl -sS -o "$LAST_BODY" -w '%{http_code}' -H 'Accept-Encoding: gzip' -b "$JAR_VISITOR" -c "$JAR_VISITOR" "$BASE/helpManual.php")"
expect_status 200 "Buku panduan dengan Accept-Encoding gzip"
cmp -s "$LAST_BODY" "$APP/docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx" && ok || bad "Buku panduan dikompresi ulang atau terpotong"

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

SC_STEP='{"id":"st1","instructions":"Periksa tekanan","tasks":[{"label":"Buka valve","correct":true},{"label":"Tutup valve","correct":false}]}'
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc1","title":"Skenario Uji","steps":['"$SC_STEP"']}}'
expect_status 200 "Admin menyimpan skenario"
api_get "/proceduresController.php?what=scenarios" "$JAR_ADMIN"
expect_status 200 "Admin membaca skenario"
expect_contains "Skenario Uji" "Skenario tersimpan"

api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc-bad","title":"Penilaian Salah","grading":{"passingScore":200},"steps":['"$SC_STEP"']}}'
expect_status 422 "Nilai penilaian di luar 0-100 ditolak"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc-bad","title":"Satu Tindakan","steps":[{"id":"st1","instructions":"X","tasks":[{"label":"Hanya","correct":true}]}]}}'
expect_status 422 "Langkah dengan kurang dari dua tindakan ditolak"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc-legacy","title":"Daftar Lama","enrolled":["admin"],"steps":['"$SC_STEP"']}}'
expect_status 422 "Pendaftaran peserta memakai username ditolak"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"","title":"Tanpa ID","steps":['"$SC_STEP"']}}'
expect_status 422 "Skenario tanpa id ditolak"
api_json POST "/proceduresController.php" "$JAR_ADMIN" 'bukan-json'
expect_status 422 "Body JSON procedures tidak valid"

ADMIN_ID="$(db_scalar "SELECT id FROM users WHERE username = 'admin'")"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc-own","title":"Skenario Ownership","enrolledIds":['"$ADMIN_ID"'],"enrollmentScope":"selected","steps":['"$SC_STEP"']}}'
expect_status 200 "Admin membuat skenario ownership"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"start_run","scenarioId":"sc-own"}'
expect_status 403 "Peserta tidak terdaftar tidak dapat memulai skenario terbatas"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"start_run","scenarioId":"tidak-ada"}'
expect_status 404 "Run untuk skenario tidak ada ditolak"

api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"start_run","scenarioId":"sc1"}'
expect_status 200 "Visitor memulai simulasi lewat server"
RUN1="$(json_get data.run.id)"
case "$RUN1" in run_*) ok ;; *) bad "ID run tidak diterbitkan server: [$RUN1]" ;; esac
api_get "/proceduresController.php?what=runs" "$JAR_VISITOR"
expect_not_contains "$RUN1" "Run yang masih aktif tidak tampil di riwayat"

api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN1\",\"stepIndex\":0,\"taskIndex\":1,\"requestId\":\"req-wrong-0001\"}"
expect_status 200 "Salah pilih dicatat server"
expect_json "data.run.stepResults.0.wrongAttempts" "1" "Salah pilih menambah hitungan"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN1\",\"stepIndex\":0,\"taskIndex\":1,\"requestId\":\"req-wrong-0001\"}"
expect_status 200 "Pengiriman ulang tindakan idempoten"
expect_json "data.run.stepResults.0.wrongAttempts" "1" "Pengiriman ulang tidak menambah hitungan"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN1\",\"stepIndex\":0,\"taskIndex\":0,\"requestId\":\"req-wrong-0001\"}"
expect_status 409 "ID tindakan yang sama untuk pilihan lain ditolak"
api_json POST "/proceduresController.php" "$JAR_CONTRIB" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN1\",\"stepIndex\":0,\"taskIndex\":0,\"requestId\":\"req-foreign-01\"}"
expect_status 403 "Run milik user lain tidak bisa dikerjakan"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN1\",\"stepIndex\":0,\"taskIndex\":0,\"requestId\":\"req-right-0001\"}"
expect_status 200 "Tindakan benar dicatat server"
api_json POST "/proceduresController.php" "$JAR_CONTRIB" \
    "{\"action\":\"save_run\",\"runId\":\"$RUN1\"}"
expect_status 403 "Run milik user lain tidak bisa disimpan"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"save_run\",\"runId\":\"$RUN1\",\"score\":5,\"passed\":false}"
expect_status 200 "Pemilik menyimpan hasil simulasi"
expect_json "data.run.state" "complete" "Run diselesaikan server"
expect_json "data.run.score" "100" "Skor dihitung server, bukan dari client"
[ "$(db_scalar "SELECT score FROM procedure_runs WHERE id = '$RUN1'")" = "100" ] && ok || bad "Skor tersimpan bukan hasil hitungan server"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"save_run\",\"runId\":\"$RUN1\",\"score\":5}"
expect_status 200 "Menyimpan ulang run selesai tidak menggandakan"
expect_json "data.run.score" "100" "Skor run selesai tetap hasil server"

# BUG-05: langkah opsional tidak boleh membuat langkah wajib berikutnya dianggap tidak berurutan.
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc-opt","title":"Skenario Opsional","steps":[{"id":"o1","instructions":"Opsional","required":false,"tasks":[{"label":"A","correct":true},{"label":"B","correct":false}]},{"id":"o2","instructions":"Wajib satu","tasks":[{"label":"A","correct":true},{"label":"B","correct":false}]},{"id":"o3","instructions":"Wajib dua","tasks":[{"label":"A","correct":true},{"label":"B","correct":false}]}]}}'
expect_status 200 "Admin membuat skenario dengan langkah opsional"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"start_run","scenarioId":"sc-opt"}'
expect_status 200 "Visitor memulai skenario opsional"
RUN2="$(json_get data.run.id)"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN2\",\"stepIndex\":1,\"taskIndex\":0,\"requestId\":\"req-opt-000001\"}"
expect_status 200 "Langkah wajib pertama selesai"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"choose_task\",\"runId\":\"$RUN2\",\"stepIndex\":2,\"taskIndex\":0,\"requestId\":\"req-opt-000002\"}"
expect_status 200 "Langkah wajib kedua selesai"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"save_run\",\"runId\":\"$RUN2\"}"
expect_status 200 "Hasil skenario opsional disimpan"
expect_json "data.run.score" "100" "Melewati langkah opsional tidak menurunkan skor"
expect_json "data.run.outOfOrder" "0" "Langkah opsional tidak dihitung sebagai penghalang urutan"

# BUG-08: run lama menyimpan snapshot definisi saat simulasi dikerjakan.
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"save_scenario","scenario":{"id":"sc1","title":"Skenario Uji","steps":[{"id":"st2","instructions":"Instruksi baru","tasks":[{"label":"Buka valve","correct":true},{"label":"Tutup valve","correct":false}]}]}}'
expect_status 200 "Admin mengubah skenario setelah ada run"
api_get "/proceduresController.php?what=scenarios" "$JAR_ADMIN"
expect_contains "Instruksi baru" "Skenario memakai instruksi terbaru"
api_get "/proceduresController.php?what=runs" "$JAR_VISITOR"
expect_contains '"instructions":"Periksa tekanan"' "Run lama tetap memakai instruksi saat dikerjakan"
expect_not_contains '"instructions":"Instruksi baru"' "Riwayat run tidak memakai definisi terbaru"

api_get "/proceduresController.php?what=runs" "$JAR_CONTRIB"
expect_not_contains "$RUN1" "Run user lain tidak tampil bagi contributor"

# BUG-10: run lama hanya menyimpan username; akun bernama sama tidak mewarisinya.
db_scalar "INSERT INTO procedure_runs (id,scenario_id,username,start_time,end_time,step_results,score,passed,timed_out,out_of_order) VALUES ('run-legacy','sc1','visitor','2026-01-01T00:00:00.000Z','2026-01-01T00:01:00.000Z','[]',100,1,0,0)" >/dev/null
api_get "/proceduresController.php?what=runs" "$JAR_VISITOR"
expect_not_contains "run-legacy" "Run tanpa identitas pengguna tidak diwariskan ke akun bernama sama"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"save_run","runId":"run-legacy"}'
expect_status 403 "Run lama tanpa identitas tidak dapat diubah akun bernama sama"
api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    '{"action":"save_run","runId":"run-palsu"}'
expect_status 404 "Run yang tidak diterbitkan server ditolak"

api_json POST "/proceduresController.php" "$JAR_VISITOR" \
    "{\"action\":\"delete_run\",\"id\":\"$RUN1\"}"
expect_status 403 "Visitor tidak boleh menghapus run"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    "{\"action\":\"delete_run\",\"id\":\"$RUN1\"}"
expect_status 200 "Admin menghapus run"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    "{\"action\":\"delete_run\",\"id\":\"$RUN1\"}"
expect_status 404 "Hapus run yang sudah hilang"

api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc1"}'
expect_status 200 "Admin menghapus skenario"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc1"}'
expect_status 404 "Hapus skenario yang sudah hilang"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc-own"}'
expect_status 200 "Admin menghapus skenario ownership"
api_json POST "/proceduresController.php" "$JAR_ADMIN" \
    '{"action":"delete_scenario","id":"sc-opt"}'
expect_status 200 "Admin menghapus skenario opsional"

# ==========================================================
refresh_admin
section "Reports lanjutan"
# ==========================================================
api_json POST "/reportController.php" "$JAR_VISITOR" \
    '{"action":"upsert_snippet","payload":{"id":"snip1","name":"Snippet","text":"Isi"}}'
expect_status 403 "Visitor tidak boleh menambah snippet"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"upsert_snippet","payload":{"id":"snip1","name":"Snippet","text":"Isi"}}'
expect_status 200 "Admin menambah snippet"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"upsert_snippet","payload":{"name":"Tanpa ID"}}'
expect_status 400 "Snippet tanpa id ditolak"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"upsert_template","payload":{"id":"tpl1","name":"Template","snippetIds":["snip1"]}}'
expect_status 200 "Admin menambah template"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"upsert_group","payload":{"id":"grp1","name":"Grup","sceneIds":[],"scope":"all","confirmScopeAll":true}}'
expect_status 200 "Admin menambah grup"
api_get "/reportController.php?what=snippets" "$JAR_VISITOR"
expect_contains "snip1" "Snippet tersimpan"
api_get "/reportController.php?what=templates" "$JAR_ADMIN"
expect_contains "tpl1" "Template tersimpan"
api_get "/reportController.php?what=groups" "$JAR_ADMIN"
expect_contains "grp1" "Grup tersimpan"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"delete_snippet","payload":{"id":"snip1"}}'
expect_status 200 "Admin menghapus snippet"
expect_json "message" "Report section deleted successfully." "Label hapus snippet bahasa Inggris"
api_get "/reportController.php?what=templates" "$JAR_ADMIN"
expect_not_contains "snip1" "Snippet terhapus dikeluarkan dari template"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"delete_snippet","payload":{"id":"snip1"}}'
expect_status 404 "Hapus snippet yang sudah hilang"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"delete_template","payload":{"id":"tpl1"}}'
expect_status 200 "Admin menghapus template"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"delete_group","payload":{"id":"grp1"}}'
expect_status 200 "Admin menghapus grup"

api_json POST "/reportController.php" "$JAR_VISITOR" \
    '{"action":"log","entry":{"action":"print","reportTitle":"Laporan Uji","recipients":["ops@example.com"]}}'
expect_status 403 "Visitor tidak boleh menulis log laporan"
api_json POST "/reportController.php" "$JAR_CONTRIB" \
    '{"action":"log","entry":{"action":"print","reportTitle":"Laporan Uji","recipients":["ops@example.com"]}}'
expect_status 200 "Contributor menulis log laporan"
api_get "/reportController.php?what=log" "$JAR_ADMIN"
expect_contains "ops@example.com" "Admin melihat penerima pada log"
api_get "/reportController.php?what=log" "$JAR_VISITOR"
expect_not_contains "ops@example.com" "Visitor tidak melihat penerima pada log"

api_json POST "/reportController.php" "$JAR_CONTRIB" \
    '{"action":"save_email_config","config":{"smtp_port":587}}'
expect_status 403 "Contributor tidak boleh mengubah konfigurasi email"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"save_email_config","config":{"smtp_port":70000}}'
expect_status 422 "Port SMTP di luar batas"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"save_email_config","config":{"smtp_from":"bukan-email"}}'
expect_status 422 "Alamat From tidak valid"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"save_email_config","config":{"public_base":"bukan-url"}}'
expect_status 422 "Public base bukan URL"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"save_email_config","config":{"smtp_host":"smtp.example.invalid","smtp_port":587,"smtp_user":"ops@example.com","smtp_from":"ops@example.com","public_base":"http://127.0.0.1:8099","use_tls":true}}'
expect_status 200 "Admin menyimpan konfigurasi email"
api_get "/reportController.php?what=email_config" "$JAR_ADMIN"
expect_json "data.smtp_host" "smtp.example.invalid" "Konfigurasi email tersimpan"

api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"send_email","to":[],"subject":"Uji"}'
expect_status 400 "Email tanpa penerima ditolak"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    '{"action":"send_email","to":["bukan-email"],"subject":"Uji"}'
expect_status 400 "Email penerima tidak valid ditolak"
TOO_MANY="$(php -r 'echo json_encode(["action" => "send_email", "subject" => "Uji", "to" => array_map(fn($i) => "user$i@example.com", range(1, 51))]);')"
api_json POST "/reportController.php" "$JAR_ADMIN" "$TOO_MANY"
expect_status 400 "Email lebih dari 50 penerima ditolak"
api_json POST "/reportController.php" "$JAR_VISITOR" \
    '{"action":"send_email","to":["ops@example.com"],"subject":"Uji"}'
expect_status 403 "Visitor tidak boleh mengirim email"

api_upload POST "/reportController.php" "$JAR_CONTRIB" "$TMP/sample.pdf" "file" \
    "action=upload_doc" "folder=Library"
expect_status 403 "Contributor tidak boleh mengunggah dokumen"
api_upload POST "/reportController.php" "$JAR_ADMIN" "$TMP/fake.pdf" "file" \
    "action=upload_doc" "folder=Library"
expect_status 400 "Dokumen PDF palsu ditolak"
api_upload POST "/reportController.php" "$JAR_ADMIN" "$TMP/page.html" "file" \
    "action=upload_doc" "folder=Library"
expect_status 400 "Dokumen HTML ditolak"
api_upload POST "/reportController.php" "$JAR_ADMIN" "$TMP/sample.pdf" "file" \
    "action=upload_doc" "folder=Library"
expect_status 200 "Admin mengunggah dokumen"
DOC_NAME="$(json_get data.name)"
DOC_FOLDER="$(json_get data.folder)"
expect_file "data/reports/$DOC_FOLDER/$DOC_NAME" "Dokumen tersimpan di folder aman"

api_get "/reportController.php?what=docs" "$JAR_VISITOR"
expect_status 200 "Visitor membaca daftar dokumen"
expect_contains "$DOC_NAME" "Daftar dokumen memuat file baru"
DOC_URL_NAME="$(php -r 'echo rawurlencode($argv[1]);' "$DOC_NAME")"
api_get "/reportController.php?action=download&name=$DOC_URL_NAME&folder=Library" "$JAR_VISITOR"
expect_status 200 "Unduh dokumen"
expect_contains "%PDF" "Isi dokumen sesuai"
api_get "/reportController.php?action=download&name=..%2FdatabaseConnection.php" "$JAR_VISITOR"
expect_status 404 "Unduh path traversal ditolak"

api_upload POST "/reportController.php" "$JAR_VISITOR" "$TMP/sample.pdf" "file" \
    "action=save_report_pdf" "display_name=Laporan Uji"
expect_status 403 "Visitor tidak boleh menyiapkan PDF laporan"
api_upload POST "/reportController.php" "$JAR_CONTRIB" "$TMP/sample.pdf" "file" \
    "action=save_report_pdf" "display_name=Laporan Uji"
expect_status 200 "Contributor menyiapkan PDF laporan"
PDF_NAME="$(json_get data.name)"
PDF_FOLDER="$(json_get data.folder)"
SHARE_URL="$(json_get data.download_url)"
expect_contains "reportController.php?action=share&token=" "URL unduh laporan dibuat"
SHARE_PATH="${SHARE_URL#"$BASE"}"
api_get "$SHARE_PATH" "$JAR_GUEST"
expect_status 200 "Tautan laporan dapat dibuka tanpa login"
expect_contains "%PDF" "Tautan laporan menyajikan PDF"
api_get "/reportController.php?action=share&token=00000000000000000000000000000000" "$JAR_GUEST"
expect_status 404 "Token laporan tidak valid ditolak"

api_json POST "/reportController.php" "$JAR_VISITOR" \
    "$(printf '{"action":"delete_doc","name":"%s","folder":"%s"}' "$PDF_NAME" "$PDF_FOLDER")"
expect_status 403 "Visitor tidak boleh menghapus dokumen"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"delete_doc","name":"%s","folder":"%s"}' "$PDF_NAME" "$PDF_FOLDER")"
expect_status 200 "Admin menghapus dokumen laporan"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"delete_doc","name":"%s","folder":"%s"}' "$PDF_NAME" "$PDF_FOLDER")"
expect_status 404 "Hapus dokumen yang sudah hilang"
api_json POST "/reportController.php" "$JAR_ADMIN" \
    "$(printf '{"action":"delete_doc","name":"%s","folder":"%s"}' "$DOC_NAME" "$DOC_FOLDER")"
expect_status 200 "Admin menghapus dokumen library"
expect_no_dir "data/reports/$DOC_FOLDER" "Folder laporan kosong ikut dihapus"

# ==========================================================
refresh_admin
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

# Scene dengan dependen: tag, nav link, observation + media + riwayat status
api_upload POST "/configFormController.php" "$JAR_ADMIN" "$TMP/valid.png" "panoramaUpload" \
    "sceneId=SCN-CAS" "latitude=0" "longitude=0"
expect_status 200 "Tambah scene dengan dependen"
CAS_ID="$(json_get id)"
CAS_PANO="$(db_scalar "SELECT panorama FROM scenes WHERE id = $CAS_ID")"
api_upload POST "/tagController.php" "$JAR_ADMIN" "$TMP/sample.pdf" "datasheet" "action=upload_datasheet"
expect_status 200 "Upload datasheet tag cascade"
CAS_DS="$(json_get path)"
expect_file "$CAS_DS" "Datasheet tag cascade tersimpan"
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$CAS_ID" "label=Tag Cascade" "pitch=0" "yaw=0" "datasheet_url=$CAS_DS"
expect_status 200 "Tambah tag pada scene cascade"
api_form POST "/navLinkController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "target_scene_id=$CAS_ID" "label=Ke Cascade" "symbol=up"
expect_status 200 "Tambah nav link menuju scene cascade"
api_upload POST "/observationController.php" "$JAR_ADMIN" "$TMP/valid.png" "file" "action=upload_media"
expect_status 200 "Upload media untuk observation cascade"
CAS_MEDIA="$(json_get path)"
api_form POST "/observationController.php" "$JAR_ADMIN" \
    "action=save" "title=Obs Cascade" "scene_id=$CAS_ID" "pitch=0" "yaw=0" \
    "has_media_field=1" "media_paths[]=$CAS_MEDIA"
expect_status 200 "Observation cascade tersimpan"
CAS_OBS_ID="$(json_get data.observation_id)"

[ "$(db_scalar "SELECT COUNT(*) FROM observations WHERE scene_id = $CAS_ID")" = "1" ] && ok || bad "Observation cascade tidak tersimpan"
[ "$(db_scalar "SELECT COUNT(*) FROM observation_attachments WHERE observation_id = '$CAS_OBS_ID'")" = "1" ] && ok || bad "Lampiran observation cascade tidak tersimpan"
[ "$(db_scalar "SELECT COUNT(*) FROM observation_status_history WHERE observation_id = '$CAS_OBS_ID'")" -ge 1 ] && ok || bad "Riwayat status cascade tidak tersimpan"

api_form POST "/deleteScene.php" "$JAR_ADMIN" "id=$CAS_ID"
expect_status 200 "Hapus scene dengan dependen"
expect_no_file "$CAS_PANO" "Panorama scene cascade dihapus"
expect_no_file "$CAS_MEDIA" "Media observation cascade dihapus"
expect_no_file "$CAS_DS" "Datasheet tag cascade dihapus"
[ "$(db_scalar "SELECT COUNT(*) FROM upload_events WHERE action = 'delete' AND path = '$CAS_DS'")" = "1" ] && ok || bad "Hapus datasheet tidak tercatat di upload_events"
[ "$(db_scalar "SELECT COUNT(*) FROM scenes WHERE id = $CAS_ID")" = "0" ] && ok || bad "Baris scene cascade masih ada"
[ "$(db_scalar "SELECT COUNT(*) FROM observations WHERE scene_id = $CAS_ID")" = "0" ] && ok || bad "Observation cascade masih ada"
[ "$(db_scalar "SELECT COUNT(*) FROM observation_attachments WHERE observation_id = '$CAS_OBS_ID'")" = "0" ] && ok || bad "Lampiran cascade masih ada"
[ "$(db_scalar "SELECT COUNT(*) FROM observation_status_history WHERE observation_id = '$CAS_OBS_ID'")" = "0" ] && ok || bad "Riwayat status cascade masih ada"
[ "$(db_scalar "SELECT COUNT(*) FROM tags WHERE scene_id = $CAS_ID")" = "0" ] && ok || bad "Tag cascade masih ada"
[ "$(db_scalar "SELECT COUNT(*) FROM nav_links WHERE target_scene_id = $CAS_ID")" = "0" ] && ok || bad "Nav link menuju scene cascade masih ada"

# ==========================================================
refresh_admin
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
api_get "/uploads/evil.phtml" "$JAR_GUEST"
expect_status 403 "Router menolak phtml di folder uploads"
api_get "/router.php" "$JAR_GUEST"
expect_status 403 "Router menolak akses langsung ke router.php"
api_get "/README.md" "$JAR_GUEST"
expect_status 403 "Router menolak file markdown"
api_get "/database/database.db" "$JAR_GUEST"
expect_status 403 "Router menolak database"
api_get "/.git/config" "$JAR_GUEST"
expect_status 403 "Router menolak dotfile"
api_get "/outside%20of%20program/secret.txt" "$JAR_GUEST"
expect_status 403 "Router menolak folder outside of program"
api_get "/app/Core/databaseConnection.php" "$JAR_GUEST"
expect_status 403 "Router menolak folder app"
api_get "/config/database.php" "$JAR_GUEST"
expect_status 403 "Router menolak folder config"
api_get "/routes/api.php" "$JAR_GUEST"
expect_status 403 "Router menolak folder routes"
api_get "/views/partials/navbar.php" "$JAR_GUEST"
expect_status 403 "Router menolak folder views"
api_get "/.env" "$JAR_GUEST"
expect_status 403 "Router menolak file .env"
api_get "/data/reports/dokumen.pdf" "$JAR_GUEST"
expect_status 403 "Router menolak folder data laporan"
# AU-21: docs/ (buku panduan dan skrip pembuatnya) tidak boleh diunduh langsung, juga oleh admin.
api_get "/docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx" "$JAR_GUEST"
expect_status 403 "Router menolak buku panduan di docs/ tanpa sesi"
api_get "/docs/tools/build_manual_books.py" "$JAR_GUEST"
expect_status 403 "Router menolak skrip di docs/tools"
api_get "/DOCS/Buku_Panduan_Admin_ATLAS_3SIXTY.docx" "$JAR_ADMIN"
expect_status 403 "Router menolak docs/ dengan huruf besar"
api_get "/docs/" "$JAR_ADMIN"
expect_status 403 "Router menolak daftar folder docs/"

# ==========================================================
section "Paket Nginx (document root public/, tanpa rewrite)"
# ==========================================================
PKG="$TMP/nginx-pkg"
php "$ROOT/outside of program/tools/build_nginx_package.php" "$TMP/nginx.zip" >/dev/null && ok || bad "Paket Nginx gagal dibuat"
php -r '$z = new ZipArchive(); exit($z->open($argv[1]) === true && $z->extractTo($argv[2]) ? 0 : 1);' "$TMP/nginx.zip" "$PKG" && ok || bad "Paket Nginx gagal diekstrak"
PKG_BAD="$(cd "$PKG" && ls -A | grep -vxE 'app|routes|views|lib|docs|public'; cd "$PKG/public" && ls -A | grep -vxE 'css|js|lib|assets|[A-Za-z]+\.php'; find "$PKG" -name '.*' ! -path "$PKG")"
[ -z "$PKG_BAD" ] && ok || bad "Paket Nginx memuat berkas yang tidak semestinya: $PKG_BAD"
PKG_MISSING="$(php -r 'foreach (require $argv[1] as $r => $_) if (!is_file($argv[2] . $r)) echo $r, " ";' "$ROOT/routes/api.php" "$PKG/public")"
[ -z "$PKG_MISSING" ] && ok || bad "Endpoint tanpa berkas di paket Nginx: $PKG_MISSING"

# Berkas milik server (tidak ikut paket) ditaruh seperti di instalasi sebenarnya.
cp -r "$ROOT/config" "$PKG/"
mkdir -p "$PKG/uploads/panos" "$PKG/data/reports"
cp "$TMP/valid.png" "$PKG/uploads/panos/paket.png"
printf 'ATLAS_TEST_SECRET=rahasia-env' > "$PKG/.env"
PKG_PORT="$((PORT + 2))"
ATLAS_DB_NAME="$DB_NAME" php -S "127.0.0.1:$PKG_PORT" -t "$PKG/public" > "$TMP/pkg-server.log" 2>&1 &
PKG_PID=$!
BASE_MAIN="$BASE"
BASE="http://127.0.0.1:$PKG_PORT"
JAR_PKG="$COOKIES/pkg.jar"
for _ in $(seq 1 50); do
    curl --fail -sS -o /dev/null --max-time 2 "$BASE/index.php" 2>/dev/null && break
    sleep 0.2
done
api_get "/health.php" "$JAR_GUEST"
expect_status 200 "Paket Nginx: health.php"
for path in /.env /config/database.php /app/Core/bootstrap.php /uploads/panos/paket.png /lib/phpmailer/src/SMTP.php; do
    api_get "$path" "$JAR_GUEST"
    expect_status 404 "Paket Nginx: $path tidak terjangkau"
    expect_not_contains "rahasia-env" "Paket Nginx: $path"
done
api_get "/serveUpload.php?f=panos/paket.png" "$JAR_GUEST"
expect_status 404 "Paket Nginx: foto ditolak tanpa login"
login "$JAR_PKG" "admin" "TestPass#2026"
expect_status 302 "Paket Nginx: login"
api_get "/index.php" "$JAR_PKG"
expect_contains 'js/atlas/bridge.js?v=' "Paket Nginx: aset berversi"
api_get "/serveUpload.php?f=panos%2Fpaket.png" "$JAR_PKG"
expect_status 200 "Paket Nginx: foto terbuka setelah login"
cmp -s "$LAST_BODY" "$TMP/valid.png" && ok || bad "Paket Nginx: isi foto berubah"
kill "$PKG_PID" 2>/dev/null || true
wait "$PKG_PID" 2>/dev/null || true
BASE="$BASE_MAIN"
refresh_admin

UPLOAD_EVENTS="$(db_scalar "SELECT COUNT(*) FROM upload_events WHERE action = 'upload'")"
DELETE_EVENTS="$(db_scalar "SELECT COUNT(*) FROM upload_events WHERE action = 'delete'")"
[ "${UPLOAD_EVENTS:-0}" -gt 0 ] && ok || bad "Audit log tidak mencatat upload"
[ "${DELETE_EVENTS:-0}" -gt 0 ] && ok || bad "Audit log tidak mencatat delete"
[ "$(db_scalar "SELECT COUNT(DISTINCT category) FROM upload_events WHERE category IN ('panorama','observation_media')")" = "2" ] && ok || bad "Kategori audit upload tidak lengkap"

# ==========================================================
refresh_admin
section "Audit uploads (outside of program/tools/audit_uploads.php)"
# ==========================================================
printf 'orphan-baru' > "$APP/uploads/panos/orphan_test.jpg"
printf 'orphan-lama' > "$APP/uploads/panos/orphan_old.jpg"
touch -d '3 days ago' "$APP/uploads/panos/orphan_old.jpg" 2>/dev/null || true
PANO_REF="$(db_scalar "SELECT panorama FROM scenes WHERE id = $SCENE_A_ID")"

AUDIT_OUT="$(ATLAS_DB_NAME="$DB_NAME" php "$APP/outside of program/tools/audit_uploads.php" 2>&1)"
if printf '%s' "$AUDIT_OUT" | grep -q 'Orphan *: 2'; then ok; else bad "Audit uploads: orphan tidak terdeteksi"; printf '%s\n' "$AUDIT_OUT"; fi
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit dry-run menghapus file terpakai"

AUDIT_OUT="$(ATLAS_DB_NAME="$DB_NAME" php "$APP/outside of program/tools/audit_uploads.php" --delete --older-than=24h 2>&1)"
[ ! -e "$APP/uploads/panos/orphan_old.jpg" ] && ok || bad "Audit gagal menghapus orphan lama"
[ -e "$APP/uploads/panos/orphan_test.jpg" ] && ok || bad "Audit menghapus orphan yang masih baru"
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit menghapus panorama yang dipakai"

AUDIT_OUT="$(ATLAS_DB_NAME="$DB_NAME" php "$APP/outside of program/tools/audit_uploads.php" --delete 2>&1)"
[ ! -e "$APP/uploads/panos/orphan_test.jpg" ] && ok || bad "Audit gagal menghapus orphan baru"
[ -f "$APP/$PANO_REF" ] && ok || bad "Audit full-delete menghapus panorama yang dipakai"

# ==========================================================
refresh_admin
section "Log aktivitas (audit admin)"
# ==========================================================
api_get "/activityLogController.php" "$JAR_GUEST"
expect_status 401 "Log aktivitas tanpa login ditolak"
expect_json "code" "E-101" "Kode log tanpa login"

api_get "/activityLogController.php" "$JAR_CONTRIB"
expect_status 403 "Log aktivitas kontributor ditolak"
expect_json "code" "E-102" "Kode log non-admin"

api_get "/activityLogController.php" "$JAR_VISITOR"
expect_status 403 "Log aktivitas pengunjung ditolak"

api_get "/activityLogController.php" "$JAR_ADMIN"
expect_status 200 "Admin dapat membaca log aktivitas"
expect_json "status" "success" "Status daftar log"
[ "$(json_get stats.total)" -gt 0 ] && ok || bad "Statistik log kosong"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log WHERE action = 'login.success' AND username = 'admin'")" -ge 1 ] && ok || bad "Login admin tidak tercatat"

# Aksi baru harus langsung muncul sebagai catatan audit.
api_form POST "/tagController.php" "$JAR_ADMIN" \
    "scene_id=$SCENE_A_ID" "label=AuditTagLOG1" "pitch=0" "yaw=0"
expect_status 200 "Tambah tag untuk uji log"
TAG_LOG_ID="$(json_get id)"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log WHERE action = 'tag.create' AND entity_id = '$TAG_LOG_ID'")" = "1" ] && ok || bad "Tambah tag tidak tercatat di log aktivitas"

api_get "/activityLogController.php?category=tag&q=AuditTagLOG1" "$JAR_ADMIN"
expect_status 200 "Filter kategori dan pencarian log"
expect_json "data.0.action" "tag.create" "Hasil filter log bukan tag.create"
expect_json "total" "1" "Total filter log"

api_get "/activityLogController.php?per_page=2" "$JAR_ADMIN"
expect_status 200 "Paginasi log"
expect_json "per_page" "2" "Ukuran halaman log"
[ "$(json_get page)" -ge 1 ] && ok || bad "Halaman log tidak valid"
[ "$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo count($d["data"] ?? []);' "$LAST_BODY")" -le 2 ] && ok || bad "Paginasi log mengembalikan terlalu banyak baris"

api_get "/activityLogController.php?category=tidak-ada" "$JAR_ADMIN"
expect_status 422 "Kategori log tidak valid ditolak"
expect_json "code" "E-912" "Kode kategori log tidak valid"

api_get "/activityLogController.php?from=2026-13-01" "$JAR_ADMIN"
expect_status 422 "Format tanggal log tidak valid ditolak"

api_get "/activityLogController.php?from=2026-02-02&to=2026-02-01" "$JAR_ADMIN"
expect_status 422 "Rentang tanggal log terbalik ditolak"

api_get_headers "/activityLogController.php?format=csv&category=tag" "$JAR_ADMIN"
expect_status 200 "Ekspor CSV log"
expect_header "Content-Type" "text/csv" "Tipe CSV log"
expect_header "Content-Disposition" "attachment" "CSV log diunduh"
expect_contains "Time (UTC)" "Judul kolom CSV log"
expect_contains "AuditTagLOG1" "CSV log memuat data terbaru"

api_get_headers "/activityLogController.php?format=csv" "$JAR_CONTRIB"
expect_status 403 "CSV log non-admin ditolak"

# Endpoint hanya baca: POST/DELETE tidak boleh mengubah catatan.
LOG_COUNT_BEFORE="$(db_scalar "SELECT COUNT(*) FROM activity_log")"
api_form POST "/activityLogController.php" "$JAR_ADMIN" "action=clear"
expect_status 405 "POST ke log ditolak"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log")" = "$LOG_COUNT_BEFORE" ] && ok || bad "POST log mengubah jumlah catatan"
api_form DELETE "/activityLogController.php" "$JAR_ADMIN" "id=1"
expect_status 405 "DELETE ke log ditolak"
[ "$(db_scalar "SELECT COUNT(*) FROM activity_log")" = "$LOG_COUNT_BEFORE" ] && ok || bad "DELETE log mengubah jumlah catatan"

# Kata sandi/token tidak boleh ikut tersimpan meski dikirim ke helper.
ATLAS_DB_NAME="$DB_NAME" php -r 'require $argv[1]; $pdo = atlasTestDBConnection(); require $argv[2]; activityLog($pdo, "auth", "test.secret", "Uji filter rahasia", ["password" => "Rahasia#123", "nested" => ["session_token" => "tok-abc", "visible" => "ok"]]);' "$DB_HELPER" "$APP/app/Core/activityLog.php"
LOG_DETAIL="$(db_scalar "SELECT detail FROM activity_log WHERE action = 'test.secret'")"
printf '%s' "$LOG_DETAIL" | grep -q 'Rahasia#123' && bad "Kata sandi tersimpan di detail log" || ok
printf '%s' "$LOG_DETAIL" | grep -q 'tok-abc' && bad "Token tersimpan di detail log" || ok
printf '%s' "$LOG_DETAIL" | grep -q 'visible' && ok || bad "Detail log yang aman tidak tersimpan"

# ==========================================================
refresh_admin
section "Sesi berakhir saat server dinyalakan ulang"
# ==========================================================
api_get "/dashboardController.php" "$JAR_ADMIN"
expect_status 200 "Admin masih masuk sebelum server dimulai ulang"

kill "$SERVER_PID" 2>/dev/null || true
wait "$SERVER_PID" 2>/dev/null || true
ATLAS_DB_NAME="$DB_NAME" ATLAS_UPLOAD_QUOTA_MB=1 \
    ATLAS_RATE_LIMIT_PER_MINUTE=100000 ATLAS_RATE_LIMIT_ANON_PER_MINUTE=100000 ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE=100000 \
    php -S "127.0.0.1:$PORT" -t "$APP" "$APP/router.php" > "$SERVER_LOG" 2>&1 &
SERVER_PID=$!
READY=0
for _ in $(seq 1 50); do
    kill -0 "$SERVER_PID" 2>/dev/null || break
    if curl --fail -sS -o /dev/null --max-time 2 "$BASE/index.php" 2>/dev/null; then READY=1; break; fi
    sleep 0.2
done
if [ "$READY" = "1" ]; then ok; else bad "Server uji gagal dinyalakan ulang"; fi

api_get "/dashboardController.php" "$JAR_ADMIN"
expect_status 401 "Sesi lama ditolak setelah server dinyalakan ulang"
api_get "/index.php" "$JAR_ADMIN"
expect_status 200 "Halaman masuk tampil setelah server dinyalakan ulang"
expect_contains "server was restarted" "Halaman masuk menjelaskan server dinyalakan ulang"

login "$JAR_ADMIN" "admin" "TestPass#2026"
expect_status 302 "Login ulang berhasil setelah server dinyalakan ulang"
api_get "/dashboardController.php" "$JAR_ADMIN"
expect_status 200 "Sesi baru berlaku setelah login ulang"

# ==========================================================
printf '\nHasil: %d lulus, %d gagal\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ] || exit 1
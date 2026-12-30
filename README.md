# ATLAS 3SIXTY

Aplikasi pemantauan visual 360° untuk **Pertamina HSC RU Balikpapan**. Setiap *scene*
(panorama) dipetakan ke posisi geografis, diberi penanda (tag) dan catatan lapangan
(observation), lalu bisa ditautkan ke data realtime PI Historian, prosedur simulasi
operator, dan laporan otomatis.

Akses masuk dilindungi login dengan tiga peran (admin / contributor / visitor) dan
status akun (pending / approved / rejected).

## Perbaikan audit UI — 12 November 2026

Audit menyeluruh pada UI baru menemukan 34 bug; seluruhnya sudah diperbaiki dan diuji
pada suite regresi. Perubahan yang paling terasa:

- **Sesi**: logout/heartbeat sesi lama tidak lagi mencabut token sesi baru.
- **Simulasi Prosedur**: run dimulai dan dinilai di server, memakai snapshot skenario,
  enrollment berbasis ID, hasil simpan yang bisa diulang, dan identitas `user_id`.
- **File**: panorama/lampiran/datasheet yang masih dipakai entitas lain tidak dihapus;
  datasheet ikut kuota dan pembersihan orphan.
- **Viewer**: respons basi, callback PI, picker titik, dan editor tag/temuan terikat ke
  lifecycle scene/halaman; draf dan foto pengganti bertahan saat pindah halaman.
- **Laporan**: pratinjau, cetak, PDF, pustaka, dan lampiran email memakai satu dokumen
  dengan paginasi A4; log email ditulis server; cakupan grup tidak melebar tanpa
  konfirmasi; lampiran invalid ditolak sebelum SMTP.

Rincian per temuan, bukti uji, batasan, dan perintah migrasi ada di
[`outside of program/docs/BUG_AUDIT_UI_2026-11-12.md`](<outside of program/docs/BUG_AUDIT_UI_2026-11-12.md>). Hasil regresi
terakhir: 23 unit JS, 503 pemeriksaan API, dan 85 uji e2e (browser/backend) — semuanya
lulus pada database MySQL uji dengan skema terbaru.

---

## Tech stack

| Lapisan | Teknologi |
| --- | --- |
| Backend | PHP 8.2, endpoint per fitur berbentuk controller JSON (tanpa framework) |
| Database | MySQL/MariaDB lewat PDO MySQL, InnoDB, `utf8mb4`; database bawaan `atlas_3sixty` |
| Frontend | Vanilla JS (tanpa build step), dimuat sebagai script biasa |
| Panorama | Pannellum (lokal di `lib/`) |
| Peta | Leaflet (lokal di `lib/`) + tile OpenStreetMap |
| Email laporan | PHPMailer v7.1.1 (lokal di `lib/phpmailer/`, tanpa Composer) |
| PDF laporan | jsPDF (lokal di `lib/`) + font IBM Plex Sans tertanam di `assets/fonts/` untuk teks vektor per halaman A4, tanpa gambar raster dan tanpa pengaturan DPI |
| Data industri | PI Web API lewat curl (`piController.php`) |

Tidak ada Composer maupun `npm install`. Nyalakan server MySQL/MariaDB dan PHP dengan ekstensi `pdo_mysql`.

---

## Modul

| Halaman | Isi |
| --- | --- |
| **Ringkasan** | KPI scene/tag/temuan/pengguna, rata-rata skor simulasi, tren hasil run, aktivitas terbaru |
| **Viewer 360°** | Panorama dengan cache client-side (memori + IndexedDB), hotspot tag, minimap + sektor FOV, horizon, pencarian tag, nilai PI, editor tag/temuan dan pemilihan titik |
| **Temuan** | Daftar observation: status, PIC, tenggat, lampiran foto/video + lightbox, riwayat status |
| **Tag peralatan** | CRUD tag, posisi, datasheet, titik PI, dan ambang stale |
| **Tautan scene** | Panah penghubung antar scene: posisi pin, orientasi kedatangan, filter per scene, simpan massal |
| **Scene** | CRUD scene: unggah panorama, koordinat, tanggal, pitch/yaw, H.FOV, north offset, EXIF, peta |
| **Laporan** | Snippet, template, grup cakupan, susun laporan, pratinjau/cetak, PDF, pustaka dokumen, riwayat, email |
| **Prosedur** | Skenario dan langkah, simulasi dengan penilaian server, riwayat run + PDF, enrollment peserta |
| **Pengguna** | Khusus admin: daftar akun, tambah akun, ubah role/status, reset password, hapus akun, antrean permintaan lupa kata sandi |
| **Log aktivitas** | Khusus admin: jejak audit masuk/sesi, perubahan data, dan pengaturan; filter, detail, ekspor CSV; tidak bisa dihapus |
| **Pengaturan** | Khusus admin: PI Web API (termasuk ambang stale) dan SMTP laporan |
| **Pengaturan akun** | Semua peran, dibuka dari menu titik tiga di sidebar: ubah nama pengguna, foto profil, dan kata sandi (verifikasi sandi sekarang lebih dulu); lupa kata sandi tersedia di layar masuk |

Navigasi memakai hash route (`#ringkasan`, `#viewer`, `#temuan`, `#tag`, `#tautan`,
`#scene`, `#laporan`, `#prosedur`, `#pengguna`, `#log`, `#pengaturan`, `#akun`); tiap halaman
didaftarkan lewat `AtlasShell.register()` di `js/atlas/`.

Kotak cari global di bar atas (Ctrl+K) mencari tag, scene, dan temuan sekaligus.
Hasil muncul langsung di bawah kotak cari, dikelompokkan **Tags**, **Scenes**,
**Observations**. Panah atas/bawah memilih hasil, Enter membuka hasil terpilih (atau
hasil teratas), Esc atau klik di luar menutup daftar. Data diambil dari
`tagController.php?all=1`, `getScenes.php`, dan `observationController.php`, dipakai
ulang 15 detik, lalu dikosongkan saat data berubah. Kode ada di
`js/atlas/dashboard-page.js` bagian "pencarian global"; form di
`views/partials/navbar.php`; gaya di `css/atlas-pages.css` (`.search*`).

---

## Struktur folder

```
ATLAS 3SIXTY/
├── index.php                 front controller: muat .env + peta rute, panggil controller
├── router.php                penjaga path + penerus ke index.php (server bawaan PHP)
├── .htaccess                 padanan router.php untuk Apache (rewrite ke index.php)
├── *.php (19 stub)           URL lama (auth.php, getScenes.php, dll.): hanya require index.php
├── deploy/nginx/atlas.conf   konfigurasi Nginx: blokir path sensitif, uploads lewat index.php, gzip/cache
├── .env                      konfigurasi lokal (tidak ikut Git)
├── .env.example              contoh konfigurasi environment (salin menjadi .env)
├── app/
│   ├── Controllers/          controller per modul (halaman + endpoint JSON/form/media)
│   │   ├── HomeController.php             halaman utama (dulu index.php)
│   │   ├── AuthController.php             login, register, logout, lupa kata sandi, session_check
│   │   ├── AccountController.php          profil akun mandiri: nama, foto profil, kata sandi
│   │   ├── PasswordResetController.php    antrean permintaan lupa kata sandi (admin)
│   │   ├── ActivityLogController.php      baca log + ekspor CSV (admin, tanpa hapus)
│   │   ├── ConfigFormController.php       endpoint scene (dulu configFormController.php)
│   │   ├── DashboardController.php        ringkasan dashboard
│   │   ├── DeleteSceneController.php      hapus scene + cascade (dulu deleteScene.php)
│   │   ├── GetAccountsController.php      daftar akun (admin; dulu getAccounts.php)
│   │   ├── GetScenesController.php        daftar scene (dulu getScenes.php)
│   │   ├── HealthController.php           health check ringan (dulu health.php)
│   │   ├── HelpManualController.php       unduh buku panduan sesuai peran (dulu helpManual.php)
│   │   ├── NavLinkController.php          tautan antar-scene
│   │   ├── ObservationController.php      temuan + media
│   │   ├── PiController.php               pengaturan/batch PI Historian
│   │   ├── ProceduresController.php       skenario + run prosedur
│   │   ├── ReportController.php           laporan, dokumen, email, tautan share
│   │   ├── ServeUploadController.php      penyaji media uploads yang memeriksa sesi
│   │   ├── TagController.php              tag + datasheet
│   │   └── UserManagementController.php   aksi tulis akun (admin; dulu userManagement.php)
│   └── Core/                 komponen inti bersama (dulu di root)
│       ├── bootstrap.php     definisi ATLAS_ROOT + muat .env
│       ├── Env.php           pembaca .env (environment proses tidak ditimpa)
│       ├── Router.php        pencocok path URL ke controller
│       ├── databaseConnection.php   koneksi PDO MySQL (membaca config/database.php, waktu UTC)
│       ├── sessionBootstrap.php     sesi + CSRF + security header + sinkron role/status + rate limit
│       ├── httpResponse.php         helper JSON terpusat (jsonOk/jsonError/httpRespondRows)
│       ├── errorCodes.php           registri kode error E-### per modul + penyisip field "code"
│       ├── activityLog.php          log aktivitas terpusat (best-effort, tanpa sandi/token)
│       ├── uploadMaintenance.php    referensi uploads + kuota + pembersihan orphan
│       └── procedureSchema.php      migrasi aditif procedure_runs (dipakai outside of program/tools/)
├── config/
│   └── database.php          kredensial MySQL bawaan (ditimpa ATLAS_DB_* / .env)
├── routes/
│   ├── web.php               rute halaman HTML
│   └── api.php               rute endpoint (URL lama tetap sama, mis. /auth.php)
├── views/
│   ├── home.php              tampilan halaman utama (shell + layar masuk)
│   └── partials/             head, navbar/shell, login, akun pending, ikon
├── js/atlas/                 UI: router, bridge, halaman per rute, Viewer, editor
├── js/frontend/              ikon SVG + penjaga sesi/koneksi (session-idle.js)
├── css/                      style.css (token) + atlas-pages.css + atlas-shell.css
├── lib/                      Pannellum, Leaflet, PHPMailer, html2canvas, jsPDF
├── assets/                   aset statis pendukung
├── docs/                     tiga DOCX buku panduan yang disajikan HelpManualController
├── data/reports/             dokumen laporan (jangan diakses lewat HTTP)
├── database/                 schema_mysql.sql, dump SQL, migrasi (tertutup HTTP)
├── uploads/                  panos/, observations/, datasheets/, avatars/
└── outside of program/       NON-RUNTIME — tidak perlu di-deploy dan diblokir router/.htaccess
    ├── tests/                unit JS + integrasi API + e2e browser + fixtures
    ├── tools/                audit_uploads, detect_mysql_port, backup & migrasi DB (CLI)
    ├── docs/                 sumber manual (MANUAL_*.md), laporan audit, dan tools/ pembuat DOCX
    ├── prototype/            prototipe lama (.proto-review) untuk data contoh
    ├── database-backups/     arsip backup database lama
    └── skills-lock.json      metadata tooling pengembangan
```

URL publik tidak berubah: permintaan ke `auth.php`, `getScenes.php`, dan endpoint
lain dipetakan di `routes/api.php` ke controller di `app/Controllers/`. Semua akses
PHP masuk lewat `index.php`; folder `app/`, `config/`, `routes/`, `views/`, dan
berkas `.env` tertutup dari HTTP (403).

Di root ada 19 file stub kecil, satu untuk setiap URL di `routes/api.php`
(`accountController.php`, `activityLogController.php`, `auth.php`,
`configFormController.php`, `dashboardController.php`, `deleteScene.php`,
`getAccounts.php`, `getScenes.php`, `health.php`, `helpManual.php`,
`navLinkController.php`, `observationController.php`, `passwordResetController.php`,
`piController.php`, `proceduresController.php`, `reportController.php`,
`serveUpload.php`, `tagController.php`, `userManagement.php`). Isinya hanya
`<?php require __DIR__ . '/index.php';`. Dengan stub ini URL lama tetap dilayani
di Apache, Nginx, maupun `php -S` tanpa aturan rewrite. Stub tidak melindungi
folder sensitif; itu tugas `.htaccess`, `router.php`, atau `deploy/nginx/atlas.conf`.

Folder `outside of program/` berisi semua yang tidak dibutuhkan saat aplikasi
berjalan. Saat deploy, cukup salin isi root tanpa folder tersebut; jangan hapus
folder itu dari repo pengembangan karena tes, skrip bantu, dan sumber manual ada di sana.

---

## Menjalankan

### Development (server bawaan PHP)

Nyalakan **MySQL** di XAMPP. Konfigurasi bawaan: `127.0.0.1:3306`, database
`atlas_3sixty`, user `root`, password kosong (khusus pengembangan lokal).
Untuk instalasi dengan data lama, impor `database/database_mysql.sql` **sekali** ke
MySQL yang kosong. Jangan impor ulang bila data sudah tersedia. Untuk instalasi
kosong tanpa data, buat database `utf8mb4`, lalu impor `database/schema_mysql.sql`.
Koneksi aplikasi tidak membuat tabel atau mengimpor data secara otomatis.

Jika memakai dump MySQL versi awal, tersedia
[`database/migrate_mysql_compatibility.sql`](database/migrate_mysql_compatibility.sql)
untuk memperlebar sudut tujuan tautan, hitungan salah urutan prosedur, dan kunci
metadata dokumen, serta mempertahankan perbedaan huruf besar/kecil pada ID.
**Penerapan pada database aktif harus disetujui administrator dan didahului backup**;
DDL MySQL melakukan commit otomatis. Skrip ini tidak menghapus/mengimpor ulang data
dan tidak memulihkan pecahan sudut yang sudah terpotong saat impor lama.
Pada instalasi saat ini hanya perbaikan sudut yang sudah diterapkan; koreksi kolom
lainnya masih menunggu persetujuan. Jangan mengimpor ulang dump penuh untuk itu.

Database yang sudah berjalan dapat menambahkan indeks `idx_tags_pi_tag` pada
`tags.pi_tag` lewat [`database/migrate_pi_index.sql`](database/migrate_pi_index.sql)
agar allow-list titik PI dan daftar nilai terbaca lebih cepat. Seperti migrasi lain,
terapkan setelah backup dan dengan persetujuan administrator.

File SQLite `database/database.db` tetap disimpan sebagai arsip; aplikasi tidak lagi
membaca atau menulisnya. Perubahan data MySQL tidak disinkronkan kembali ke SQLite.

`router.php` **wajib** disertakan, kalau tidak maka `database/` dan file `.md`
terbuka lewat HTTP. Router ini juga meneruskan semua permintaan PHP ke front
controller `index.php`:

```bash
cd "ATLAS 3SIXTY"
php -S localhost:8000 router.php
```

Buka `http://localhost:8000/`. Salin `.env.example` menjadi `.env` bila perlu mengubah
kredensial database atau variabel lain tanpa mengubah kode.

Perintah `php -S ... router.php` hanya untuk pengembangan lokal. Di server Apache
(termasuk Synology Web Station mode Apache), peran `router.php` digantikan `.htaccess`.
Di Nginx, gunakan `deploy/nginx/atlas.conf`. File stub di root (`auth.php` dan 18 file
lain) membuat URL lama tetap dilayani walau tanpa rewrite, tetapi tanpa `router.php`,
`.htaccess`, atau konfigurasi Nginx, folder sensitif (`app/`, `.env`, dll.) dan media
di `uploads/` tetap terbuka lewat HTTP.

### Tes otomatis

```bash
bash "outside of program/tests/run.sh"
```

`outside of program/tests/api.sh` menyalin aplikasi ke folder sementara, menyiapkan database MySQL
uji bernama acak `atlas_test_*`, lalu menjalankan server di port terpisah (default
`8099`). MySQL harus aktif; akun pengujian memerlukan izin membuat dan menghapus
database uji. Data asli dan instans yang sedang berjalan tidak disentuh. Saat ini suite berisi **37 unit test JS** dan **591
pemeriksaan integrasi API** (diukur 25 Desember 2026, 0 gagal): autentikasi/CSRF/registrasi/lockout/logout, pencabutan sesi,
scene & panorama, tag, nav link, observation & media (termasuk cascade hapus scene),
user management, PI/dashboard (termasuk throttling global: 10 permintaan/menit per pengguna
masuk per endpoint+aksi kecuali aksi PI (punya batas sendiri 10/menit, 429 + `E-512`) dan polling sesi, 60/menit tulis, 60/menit per tamu per endpoint+aksi, 429 + `E-104` + `Retry-After` untuk endpoint non-PI, serta kuota terpisah untuk jenis tampilan `observationController.php`: `list`, `summary=1`, `scene_id`, dan `id`), Laporan
(CRUD snippet/template/group, dokumen, email config, lampiran), Prosedur (skor kanonis,
snapshot, identitas run), kuota/keamanan unggahan, blokir router, tools audit uploads,
serta log aktivitas (hak akses, filter, ekspor CSV, dan penyaringan data sensitif).

Uji browser memakai Chrome/Edge lewat `outside of program/tests/e2e/` (tanpa dependensi npm) dan
menjalankan aplikasi pada salinan terisolasi dengan database fixture:

```bash
node --test "outside of program/tests/e2e/account.test.mjs"
node --test "outside of program/tests/e2e/auth.test.mjs"
node --test "outside of program/tests/e2e/smoke.test.mjs"
node --test "outside of program/tests/e2e/scene-layout.test.mjs"
node --test "outside of program/tests/e2e/ui-audit.test.mjs"
node --test "outside of program/tests/e2e/backend-audit.test.mjs"
node --test "outside of program/tests/e2e/reports-audit.test.mjs"
node --test "outside of program/tests/e2e/procedures-audit.test.mjs"
node --test "outside of program/tests/e2e/activity-log.test.mjs"
node --test "outside of program/tests/e2e/visual-skin.test.mjs"
```

Kesepuluh berkas e2e berisi **114 uji** (login/pending/menu per peran, pengaturan akun,
layout Scene desktop/ponsel, pembaruan setempat tanpa mengganti bingkai atau memuat ulang daftar,
alur UI dan backend audit, regresi MySQL, laporan, prosedur, log aktivitas, kulit visual, serta smoke test).
Ringkasan temuan dan status perbaikannya ada di
[`outside of program/docs/BUG_AUDIT_UI_2026-11-12.md`](<outside of program/docs/BUG_AUDIT_UI_2026-11-12.md>).
Buku panduan ditulis tanpa istilah teknis dan dipisah
per peran: [`outside of program/docs/MANUAL_ADMIN.md`](<outside of program/docs/MANUAL_ADMIN.md>) dengan
[`docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx`](docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx),
[`outside of program/docs/MANUAL_KONTRIBUTOR.md`](<outside of program/docs/MANUAL_KONTRIBUTOR.md>) dengan
[`docs/Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx`](docs/Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx),
serta [`outside of program/docs/MANUAL_PENGGUNJUNG.md`](<outside of program/docs/MANUAL_PENGGUNJUNG.md>) dengan
[`docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx`](docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx).
Setiap buku diawali **Daftar Isi** bertaut dan hanya berisi empat bagian — **Pengantar**,
**Penjelasan**, **Tutorial** langkah demi langkah, dan **Bantuan dan Penanganan Masalah**.
Setiap tutorial diawali **Prasyarat** yang menunjuk nomor bab/subbab yang harus diselesaikan lebih
dulu — misalnya Viewer 360 memerlukan scene dan panorama dari bagian pembuatan scene. Tiga buku
dihasilkan: **Admin**, **Kontributor**, dan **Pengunjung**. Sejak UI berbahasa Inggris (17.0.0),
nama menu, tombol, kolom, dan pesan di buku panduan memakai teks Inggris yang sama dengan layar;
versi aplikasi pada sampul buku **17.4.0** dan versi manual **5.7**.
Buku disusun dari master [`outside of program/docs/MANUAL_BOOK.md`](<outside of program/docs/MANUAL_BOOK.md>) dengan
`py -3 "outside of program/docs/tools/build_manual_books.py"` (cukup pustaka standar Python; nomor halaman daftar isi butuh Microsoft Word); desain DOCX diambil
dari templat di `outside of program/docs/templates/`. Penanda `<!-- role:... -->`,
`<!-- book:... -->`, dan rujukan `{{ref:...}}` di master menentukan isi serta nomor prasyarat
setiap buku.

### Akses dari perangkat lain di jaringan lokal

```bash
php -S 0.0.0.0:8000 router.php
```

Lalu buka `http://<IP-mesin>:8000/` dari perangkat lain, dan izinkan port di firewall
(PowerShell sebagai admin):

```powershell
New-NetFirewallRule -DisplayName "ATLAS 3SIXTY LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8000 -Profile Private
```

Catatan: server bawaan PHP hanya memproses satu permintaan pada satu waktu di Windows.
Cukup untuk uji internal, bukan untuk pemakaian bersamaan.

### Production / pemakaian bersama (Apache)

Arahkan `DocumentRoot` ke folder ini dan pastikan `AllowOverride FileInfo` aktif agar
`.htaccess` berlaku (termasuk kompresi `mod_deflate` dan cache aset `mod_headers`).
Untuk PHP built-in server, peran `.htaccess` digantikan `router.php` (kompresi gzip
otomatis untuk CSS/JS dan cache aset statis).

#### Synology NAS (Web Station)

Default Web Station memakai **Nginx**, yang tidak membaca `.htaccess`. Jika portal
memakai Nginx, `/auth.php` akan 404 dan folder `app/`, `config/`, `routes/`,
`views/`, `.env`, serta `database/` bisa diakses publik. Gunakan **Apache HTTP
Server 2.4**:

1. Di Package Center, pasang **Web Station**, **Apache HTTP Server 2.4**,
   **PHP 8.2** (profil dengan ekstensi `pdo_mysql`), dan MariaDB/MySQL.
2. Di Web Station -> **Web Portal Service**, edit portal atau buat **Virtual Host**:
   document root ke folder aplikasi (mis. `/volume1/web/atlas`), HTTP back-end
   server **Apache HTTP Server 2.4**, PHP profil 8.2.
3. Upload seluruh isi project tanpa folder `.git` dan `outside of program/`.
   Pastikan file tersembunyi ikut terupload: `.htaccess`, `.env` (salin dari
   `.env.example`), dan `.env.example`.
4. Beri izin tulis user web ke `uploads/` dan `data/reports/`.
5. Untuk produksi, isi `.env` dengan `APP_ENV=production` dan akun MySQL non-root
   berpassword.

Tidak perlu menjalankan `php -S ... router.php` di NAS; Apache memakai `.htaccess`
untuk memetakan URL lama ke `index.php` dan memblokir path sensitif. `router.php`
boleh tetap ada dan akses langsung ke file itu ditolak 403.

Setelah aktif, cek dari komputer lain:

```bash
curl -I https://domainanda/auth.php                 # bukan 404, Server: Apache
curl -I https://domainanda/.env                     # 403/404, bukan isi file
curl -I https://domainanda/config/database.php      # 403
curl -I https://domainanda/app/Controllers/AuthController.php  # 403
curl -I https://domainanda/database/schema_mysql.sql # 403
```

Aturan `.htaccess` diuji lewat padanannya `router.php` di suite tes; lakukan
pemeriksaan curl di atas setelah deploy ke Apache/Synology.

Jika hosting memakai Nginx (mis. Synology Web Station dengan back-end Nginx): `.htaccess`
tidak dibaca Nginx. Gunakan `deploy/nginx/atlas.conf`. File itu sudah berisi:
- blokir 403 untuk `app/`, `config/`, `database/`, `data/`, `docs/`, `routes/`,
  `views/`, `outside of program/`, dotfile (`.env`, `.htaccess`), file
  `.db`/`.sqlite`/`.md`/`.log`/`.bak`, skrip di `uploads/`, `tests/`/`tools/`, dan
  `router.php`;
- rewrite `/uploads/...` ke `index.php` agar media lewat `ServeUploadController`
  (sesi login diperiksa);
- gzip, cache 30 hari untuk aset statis, `Cache-Control: no-store` untuk PHP, dan
  `X-Powered-By` disembunyikan;
- penanganan PHP lewat PHP-FPM dengan parameter FastCGI ditulis langsung di file
  (tidak butuh file `fastcgi_params` tambahan).

Cara pakai di Synology Web Station (Nginx):
1. Di Web Station, buat portal dengan document root ke folder aplikasi dan PHP 8.2.
2. Salin `deploy/nginx/atlas.conf` ke `/usr/local/etc/nginx/sites-enabled/atlas.conf`
   (lewat SSH dengan sudo). Ganti `root` ke folder aplikasi. Bila profil PHP bukan
   8.2, samakan `fastcgi_pass` dengan socket di konfigurasi portal yang sudah ada.
3. Bila portal memakai HTTPS, pakai baris `listen 443 ssl` dan sertifikat dari
   portal Web Station, atau tempel blok `location` dan `gzip` dari file itu ke
   server block portal yang sudah ada (lebih aman, SSL tidak hilang).
4. Periksa lalu muat ulang Nginx: `sudo nginx -t && sudo nginx -s reload`
   (di Synology, restart Nginx lewat Package Center bila perintah itu tidak ada).
5. Cek dari komputer lain:
   `curl -I https://domainanda/auth.php` (bukan 404/403),
   `curl -I https://domainanda/app/Controllers/AuthController.php` (403),
   `curl -I https://domainanda/.env` (403),
   `curl -I https://domainanda/uploads/` (lewat PHP, bukan daftar folder).

Aktifkan **OPcache** di php.ini produksi (`opcache.enable=1`, `opcache.memory_consumption=128`).
Diukur pada salinan terisolasi, OPcache menaikkan throughput `index.php` dari 151 ke
223 rps (+48%, p50 5→3 ms). Untuk `php -S` di Windows/XAMPP:

```bash
php -d zend_extension=php_opcache.dll -d opcache.enable=1 -d opcache.enable_cli=1 -S 0.0.0.0:8000 router.php
```

### Variabel lingkungan (opsional)

| Nama | Fungsi |
| --- | --- |
| `ATLAS_DB_HOST` | Host MySQL; default `127.0.0.1` |
| `ATLAS_DB_PORT` | Port MySQL; default `3306` |
| `ATLAS_DB_NAME` | Nama database; default `atlas_3sixty` |
| `ATLAS_DB_USER` | Username MySQL; default `root` untuk XAMPP lokal |
| `ATLAS_DB_PASSWORD` | Password MySQL; default kosong untuk XAMPP lokal |
| `ATLAS_PI_PASSWORD` | Password PI Historian diambil dari environment, bukan dari tabel `settings` |
| `ATLAS_UPLOAD_QUOTA_MB` | Batas total penyimpanan `uploads/` dalam MB (default `2048`) |
| `ATLAS_RATE_LIMIT_PER_MINUTE` | Batas permintaan non-PI per menit per pengguna masuk per endpoint+aksi (default `10`) |
| `ATLAS_RATE_LIMIT_ANON_PER_MINUTE` | Batas permintaan per menit per tamu/IP per endpoint+aksi (default `60`) |
| `ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE` | Batas permintaan tulis (POST/PUT/DELETE) per menit (default `60`) |

Atur variabel lingkungan pada proses PHP/Apache sebelum server dimulai, atau isi file
`.env` di root (salin dari `.env.example`). `app/Core/Env.php` memuat `.env` otomatis
saat aplikasi boot; variabel yang sudah ada di environment proses tidak ditimpa, jadi
environment server dan tes selalu menang. Nilai default koneksi ada di
`config/database.php` (gaya template `conn.php`: `db_host`, `db_port`, `db_user`,
`db_pass`, `db_name`); variabel lingkungan di atas, bila diisi, tetap menimpa nilai itu.
Untuk produksi, gunakan akun MySQL khusus aplikasi dengan password, bukan `root` tanpa
password, dan simpan kredensial di environment bila server memungkinkan.

### Mencari port MySQL

Bila port server database tidak diketahui (misalnya paket MariaDB di NAS memakai 3307),
jalankan alat bantu berikut:

```bash
php "outside of program/tools/detect_mysql_port.php"
php "outside of program/tools/detect_mysql_port.php" --host=192.168.1.10 --ports=3306,3307 --timeout=2
```

Skrip hanya memeriksa host yang diberikan (bukan rentang jaringan), memakai user/password
dari `config/database.php` atau environment `ATLAS_DB_*`, dan menjalankan `SELECT VERSION()` saja.
Port yang menjawab dilaporkan beserta versi server. Tambahkan `--save` agar nilai
`'db_port'` di `config/database.php` langsung diperbarui:

```bash
php "outside of program/tools/detect_mysql_port.php" --save
php "outside of program/tools/detect_mysql_port.php" --host=192.168.1.10 --save=3307
```

`db_host`, `db_user`, `db_pass`, dan `db_name` tetap diisi manual di
`config/database.php` (atau `.env`); environment `ATLAS_DB_*` tetap lebih tinggi. Bila lebih dari satu port menjawab, pilih
dengan `--save=<port>`. Tool membatalkan penulisan bila baris `'db_port' =>` tidak
ditemukan tepat satu kali, sehingga kode lain tidak tersentuh.
Kode keluar: `0` ada yang menjawab, `1` tidak ada, `2` argumen salah.

### Backup database MySQL

Gunakan **Export** phpMyAdmin atau `mysqldump`/`mariadb-dump` saat tidak ada perubahan
skema. Simpan backup di luar web root dan sertakan salinan `uploads/` serta
`data/reports/` secara terpisah.

```bash
mysqldump -h 127.0.0.1 -P 3306 -u root -p --single-transaction --hex-blob atlas_3sixty > atlas_3sixty_backup.sql
```

Menyalin file SQLite lama **bukan** backup data aplikasi MySQL saat ini. Migrasi
aditif Prosedur untuk database MySQL lama dapat dijalankan dengan
`php "outside of program/tools/migrate_procedures.php" --db=atlas_3sixty --backup=path/backup-baru.sql`.
Tool menyelesaikan backup SQL sebelum menjalankan DDL; perubahan skema MySQL tidak
bisa di-rollback sebagai satu transaksi.

### Transaksi database

Semua tabel memakai InnoDB dan koneksi PDO memakai `ERRMODE_EXCEPTION`, sehingga rollback
didukung. Penulisan yang menyentuh beberapa baris atau beberapa tabel dalam satu aksi
dibungkus `beginTransaction()` / `commit()` dan di-`rollBack()` bila query gagal di tengah:

- simpan pengaturan PI (semua kunci `pi_*`, pembersihan cache `pi_webids`, log);
- tambah, ubah, reset kata sandi, dan hapus akun (termasuk `user_presence` dan log);
- ganti nama pengguna (termasuk pindah `user_presence` dan log; gagal memindah presence
  kini membatalkan ganti nama) dan ganti kata sandi sendiri;
- ubah status observasi beserta riwayat status dan log;
- simpan massal tag, tambah/ubah/simpan massal observasi, prosedur, hapus scene, tautan
  scene, form konfigurasi, hapus bagian laporan, reset kata sandi lewat antrean admin.

`activityLog()` tetap best-effort: kegagalan menulis log tidak membatalkan aksi utama.
File di disk (`uploads/`, `data/reports/`) tidak ikut transaksi database; file yatim
dibersihkan oleh pembersihan orphan di `uploadMaintenance.php`.

---

## Email laporan (SMTP)

Konfigurasi SMTP disimpan lewat halaman **Pengaturan** (khusus admin) ke tabel
`settings`; setelah tersimpan, semua akun admin/contributor dapat mengirim laporan
dari halaman **Laporan** dan dokumen PDF bisa ikut dilampirkan.

### Satu format dokumen untuk semua jalur

Pratinjau/cetak, PDF (unduhan, pustaka, lampiran email), dan isi email memakai SATU
sumber isi yang sama: `atlasBuildReportBody()` di `js/atlas/reports-page.js`, dibungkus
`atlasBuildReportHtml()` untuk tampilan dan `atlasBuildReportEmail()` untuk badan email.
Konsekuensinya yang terlihat pengguna:

- **Pratinjau dan Cetak** memakai dokumen yang dipaginasi ke lembar A4 tetap
  (`atlasPaginateReport()`): setiap `.report-page` berukuran 794×1122,94 px, header/footer
  berulang, tabel panjang dipecah per baris dengan `<thead>` berulang, dan baris tidak
  terpotong di tengah. Tombol **Cetak** menunggu pratinjau terbaru selesai dirender, lalu
  mencetak bingkai yang sama.
- **Unduh PDF** dan **Simpan ke pustaka** memakai dokumen tersebut lewat `jsPDF` dengan
  font IBM Plex Sans tertanam (`assets/fonts/IBMPlexSans-400.ttf` dan `-600.ttf`). Setiap
  halaman A4 yang sudah dipaginasi digambar ulang sebagai vektor: latar, garis, dan lencana
  sebagai bentuk, lalu teks per baris mengikuti pembungkusan peramban. Hasilnya identik
  dengan pratinjau, teksnya dapat dipilih/dicari dan tajam di zoom berapa pun, dan berkasnya
  lebih ringan karena tanpa gambar raster. PDF yang sama dipakai sebagai lampiran email.
- **Kirim email** memakai body dokumen yang sama (semua style inline, tanpa `<style>`
  dan tanpa flex agar aman di klien email), dengan catatan nama file bila PDF dilampirkan.

| Opsi pada baris email | Efek |
| --- | --- |
| ✔ Lampirkan PDF | PDF dokumen yang sama diunggah ke pustaka, dilampirkan ke email, dan namanya dicatat di badan email |
| ✖ (tidak dicentang) | Email terkirim tanpa lampiran PDF |

Tautan unduh di email memakai token acak di tabel `rp_share` (`?action=share&token=…`),
berlaku **30 hari** (`RP_SHARE_DAYS`), dan dapat dibuka penerima tanpa login. Karena
tokenlah kredensialnya, endpoint `share` dievaluasi sebelum guard sesi. File yang
dilampirkan/dibagikan divalidasi ulang lewat `rpSafeDocPath()` (harus benar-benar ada
di dalam `data/reports/`, ekstensi wajib PDF) dan diperiksa sebelum SMTP dimulai —
lampiran yang tidak valid menolak pengiriman, bukan dilewati diam-diam.

Agar tautan itu bisa dibuka dari luar, isi field **Public app URL (e.g. https://atlas.pertamina.com)**
pada **Settings → Report email** (`settings.rp_public_base`, mis. `https://atlas.example.com/balikpapan`).
Field ini tampil di UI. Nilai yang sudah tersimpan dipertahankan saat konfigurasi email
disimpan. Bila kosong, alamat diturunkan dari request yang sedang dibuka dan aplikasi
menampilkan peringatan — cukup untuk uji lokal, tapi tidak boleh
dipakai di produksi karena penerima email akan mendapat link ke host internal.

Contoh isian Gmail:

| Field | Isi |
| --- | --- |
| Host | `smtp.gmail.com` |
| Port | `587` (STARTTLS) atau `465` (implicit SSL/SMTPS) |
| Username | alamat Gmail pengirim |
| Password | **App Password** 16 karakter (bukan password akun; butuh 2FA aktif) |
| From | alamat pengirim; kosong = sama dengan Username |
| Use TLS | centang untuk port 587; port 465 otomatis SMTPS |

Catatan:

- **Host kosong** → sistem memakai `mail()` bawaan PHP (umumnya tidak jalan tanpa
  mail server lokal). Jadi isi Host lalu klik **Simpan**, baru **Kirim email uji**.
- **Gmail**: aktifkan 2-Step Verification lalu buat App Password di
  https://myaccount.google.com/apppasswords. Password akun biasa selalu ditolak.
- Password disimpan hanya di server: endpoint `email_config` membalas `hasPassword`
  (boolean), nilai password tidak pernah dikirim ke browser.
- **SMTPAuth hanya aktif bila Username DAN Password diisi.** Server SMTP internal yang
  tidak minta login (relay lokal) cukup diisi Host+Port; dulu syaratnya `OR` sehingga
  relay tanpa password tetap mencoba AUTH dan gagal.
- Baris **email** di tab Riwayat kini menampilkan penerima beserta nama file lampirannya
  (`recipients · file_name`); email tanpa lampiran ditandai "Lampiran: tidak ada".
- Guard: menyimpan konfigurasi = admin; pengiriman = admin/contributor berstatus approved.
- Gagal kirim → toast berisi pesan SMTP dari PHPMailer (mis. login ditolak, timeout,
  sertifikat), tanpa membocorkan kredensial.

---

## Status integrasi PI

Pembacaan nilai dan **Test connection** PI Web API sudah berfungsi, tetapi integrasi masih
**dalam tahap pengujian** dan belum diverifikasi pada server PI produksi milik client: nama titik,
autentikasi (Basic/NTLM), dan jangkauan jaringan dari server ATLAS perlu dikonfirmasi di lokasi
sebelum nilainya dipakai untuk keputusan operasional. Kompatibilitas dengan `pi-config.json`
aplikasi lama (alamat `.../piwebapi`, akun domain, interval baca, sertifikat buatan sendiri, format
`/batch` `Items[]` maupun format lama, serta header `X-Requested-With` untuk perlindungan CSRF PI)
diuji terhadap mock PI lokal, belum terhadap server PI nyata. Kegagalan terbaca sebagai kode
**E-509**, **E-510**, **E-511**, **E-908**, dan **E-909**, dan detail teknisnya hanya terlihat oleh
admin.

---

## Kinerja dan optimasi

Optimasi efisiensi tidak mengubah kontrak endpoint/field API. Angka pada subbagian
**Hasil ukur UI sebelumnya** berasal dari UI Data Manager versi 14.6; UI shell yang
sekarang memuat data per halaman dan tetap memakai optimasi server yang sama.

### Hasil ukur UI sebelumnya (v14.6, DB seed: 300 scene, 10.000 observation, 5.000 tag, 3.000 nav link)

| Metrik | Sebelum | Sesudah |
| --- | --- | --- |
| Startup (request / byte) | 45 / 24,65 MB | 32 / 0,99 MB |
| Waktu sampai Dashboard tampil | 18.061 ms | 114 ms |
| Node DOM setelah startup | 988.179 | 1.963 |
| Long task saat startup | 7 (8.752 ms) | 0 |
| Klik ulang tab dalam TTL | 2 request data | 0 request data |
| Scroll 10.000 baris | 30/30 frame drop, 40 long task | 0 frame drop, 0 long task |
| `observationController?meta=1` | 285,2 ms / 20,45 MB | 6,8 ms / 541 B |
| GET paralel (session lock) | 593–649 ms | 416–458 ms |

### Yang masih berlaku di UI sekarang

- **Halaman dimuat saat rute dibuka** — `js/atlas/router.js` hanya merender halaman yang
  aktif, sehingga data Viewer, Tag, Tautan, Temuan, dan Laporan tidak diminta bersamaan
  saat aplikasi pertama tampil.
- **Pembaruan setempat** — Tautan scene, Scene, Laporan, dan Prosedur mempertahankan
  bingkai halaman saat memilih data, mencari, mengganti tab, atau menyimpan perubahan.
  Hanya daftar/detail/pratinjau yang berkaitan diperbarui; pemilihan memakai data yang
  sudah dimuat, sedangkan hasil simpan/hapus memperbarui cache atau daftar terkait.
  Pencarian, posisi gulir, dan draf pada bagian yang tidak diganti tetap dipertahankan.
- **Cache panorama client-side** — panorama disimpan sebagai Blob di memori dan
  IndexedDB setelah dibuka sekali, sehingga perpindahan scene berikutnya (bahkan setelah
  reload) tidak mengunduh ulang; unduhan pertama menampilkan progress bar, scene ter-cache
  cukup spinner saat decode. Memori dibatasi 6 entri / 128 MB dan scene aktif dilindungi.
- **PI berhenti bersama Viewer** — polling dan callback PI diikat ke lifecycle halaman;
  timer dihentikan saat Viewer dibongkar, dan hasil yang datang terlambat diabaikan.
- **Database** — WAL + `busy_timeout=5000`, DDL dijaga `PRAGMA user_version` (sekali per
  database, bukan tiap request), plus indeks untuk due date, lampiran terbaru, dan run
  prosedur. GET melepas session lock lewat `session_write_close()` sebelum query.
- **Daftar besar** — `observationController`, `tagController?all=1`, dan
  `navLinkController?all=1` mengirim baris secara streaming (`httpRespondRows()`) supaya
  puncak memori tidak sebesar seluruh payload.
- **Jaringan** — respons JSON/HTML dikompres (zlib/mod_deflate), aset `css/js/lib`
  memakai `Cache-Control` 30 hari dengan query `?v=filemtime`, dan `router.php` mengirim
  CSS/JS dengan **gzip** (226,6 KB → 54,5 KB untuk aset shell, −76%) sehingga kontroler
  PHP tetap `no-store` tanpa mengorbankan ukuran transfer. Library berat (Pannellum,
  Leaflet, jsPDF ≈708 KB) dan modul per rute dimuat **on-demand**
  (`atlasEnsureLib`/`atlasEnsurePage`), jadi startup hanya memuat inti halaman.
- **Lencana sidebar** — `observationController?summary=1` menghitung total/belum selesai
  di SQL (6,5 ms pada 100k baris) alih-alih mengunduh seluruh daftar observation setiap
  boot; payload dan waktu render awal tidak lagi tumbuh mengikuti jumlah temuan.

### Optimasi lanjutan v14.7.0 — data 100k & beban 24/7

Diuji pada database seed **1.000 scene / 100.000 observation / 200.000 lampiran /
20.000 tag / 100 user** (≈69 MB) memakai instance terpisah (`ATLAS_DB_PATH`).

| Metrik | Sebelum | Sesudah |
| --- | --- | --- |
| `observationController` 100k baris | 3,3–3,6 s · 80,3 MB | 2,2–2,5 s · **byte identik** |
| Payload Data Manager (`?compact=1`) | — | 48,0 MB (40% lebih kecil) |
| Respons penuh via gzip | fatal (melebihi `memory_limit`) | 6,4 MB terkirim |
| `tagController?all=1` / `navLinkController?all=1` | materialisasi penuh | 0,19 s / 0,06 s, streaming |
| Filter Data Manager 100k baris | — | 1.111 hasil dalam 282 ms |
| Bulk update nav link (300 baris) | 2 query/baris | ±12 ms (prefetch berkelompok) |
| Baca cepat (1 worker dev) | — | ±150 rps, p99 88 ms @ c=10 |
| Tulis bulk / campuran 80:20 | — | ±85 rps / ±145 rps tanpa `SQLITE_BUSY` |
| Login storm 20 user / unggah paralel 5 file | — | 20/20 · 5/5 |
| Soak 5 menit campuran | — | 41.388 request, 0 error aplikasi |
| Backup online `VACUUM INTO` 100k | — | 550 ms, `integrity_check=ok`, uji pulih OK |

Rincian metode, tabel p50/p95/p99 seluruh skenario, analisis bottleneck, estimasi
kapasitas, dan checklist 24/7 ada di
[`outside of program/docs/OPTIMIZATION_REPORT_2.md`](<outside of program/docs/OPTIMIZATION_REPORT_2.md>).

---

## Keamanan

Diterapkan terpusat di `sessionBootstrap.php` yang di-include semua endpoint:

- **CSRF**: token per sesi, wajib untuk semua request selain GET/HEAD/OPTIONS.
  `js/atlas/bridge.js` membungkus `fetch` sehingga header `X-CSRF-Token` terkirim
  otomatis; form native (login/register) memakai field `csrf` tersembunyi, dan logout
  menuntut `?csrf=` sehingga tidak bisa dipicu situs lain.
- **Status HTTP konsisten**: `httpResponse.php` menjadi helper JSON terpusat; error
  memakai 401 (belum login), 403 (peran/status/CSRF), 404 (data hilang), 409
  (konflik), 422 (validasi), 405 (aksi/metode), 413 (kuota upload), 429 (batas permintaan),
  502 (SMTP/PI), dan 500 (database) — bukan lagi 200 berisi `status:error`.
- **Cookie sesi**: `HttpOnly`, `SameSite=Lax`, `Secure` otomatis saat HTTPS.
- **Sesi tanpa batas idle, berakhir saat koneksi putus**: sesi tidak berakhir karena
  tidak ada aktivitas; yang mengakhirinya adalah logout, penutupan browser (cookie sesi),
  penghapusan akun, login di perangkat lain (token sesi tunggal per user), server yang
  dimulai ulang, atau koneksi ke server yang terputus. `session.gc_maxlifetime`
  diperpanjang 30 hari agar PHP tidak membersihkan sesi yang lama tidak disentuh.
- **Sesi terikat pada proses server**: sesi login hanya berlaku pada proses `php -S`
  yang membuatnya (PID proses, atau PID induk saat `PHP_CLI_SERVER_WORKERS` > 1). Saat
  server dimatikan lalu dinyalakan lagi, penanda berubah sehingga cookie sesi lama
  ditolak: halaman diarahkan ke layar masuk, endpoint JSON membalas 401, sesi anonim baru
  dibuat dengan ID baru, dan baris `user_presence` pengguna lama dibersihkan. Layar masuk
  menampilkan alasan “Sesi Anda diakhiri karena server dinyalakan ulang.” SAPI
  Apache/FPM tidak diikat karena request dapat dilayani proses berbeda-beda.
- **Koneksi terputus = sesi berakhir**: `js/frontend/session-idle.js` mendengarkan event
  `offline` dan memberi batas 8 detik pada polling `session_check`. Bila terputus,
  aplikasi menampilkan pemberitahuan **Koneksi terputus**, menyimpan penanda
  `atlas.relogin` di `localStorage`, lalu memanggil logout server setelah jaringan
  kembali (CSRF wajib, `reason=offline`) sehingga `session_token` dan baris
  `user_presence` dicabut. Halaman masuk menampilkan alasan “Sesi Anda diakhiri karena
  koneksi terputus.”; penanda sekali pakai itu juga memaksa logout pada kunjungan
  berikutnya bila tab ditutup saat masih offline, dan dibersihkan setelah halaman masuk
  tampil agar tidak terbawa ke sesi baru. Respons server yang error tanpa memutus
  jaringan tidak mengakhiri sesi.
- **Security header**: `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Content-Security-Policy: frame-ancestors 'none'`; header
  `X-Powered-By` dihapus agar versi PHP tidak terbaca dari respons.
- **Jejak audit admin**: `activityLog.php` mencatat login/gagal login/lockout/logout,
  perubahan akun, scene, tautan, tag, temuan, laporan, prosedur, serta pengaturan ke
  tabel `activity_log` (waktu UTC, pengguna, IP, perangkat, ringkasan, detail JSON).
  Pencatatan best-effort sehingga kegagalan log tidak membatalkan aksi utama; kata
  sandi, token, CSRF, cookie, dan header otorisasi tidak pernah disimpan. Halaman
  **Log aktivitas** hanya bisa dibaca admin (401/403), tidak menyediakan hapus/ubah,
  dan ekspor CSV dilindungi dari formula injection.
- **Skrip bantu hanya lewat CLI**: `tools/` dan `tests/fixtures/` menolak eksekusi
  HTTP (404) dan diblokir `router.php`/`.htaccess`, sehingga pesan error atau path
  absolut server tidak bocor.
- **Hak akses selalu dari database**: role dan status disegarkan tiap request, sehingga
  akun yang ditolak atau dihapus langsung kehilangan akses tanpa perlu logout.
- **Akses PI berlapis**: uji koneksi dan detail koneksi (URL, akun, status password)
  hanya untuk admin, sedangkan permintaan batch non-admin dibatasi ke tag PI yang
  terdaftar di aplikasi.
- **Batas permintaan per pengguna (throttling server)**: `sessionBootstrap.php` membatasi
  permintaan yang lewat PHP agar satu orang tidak memenuhi kapasitas server.
  Pengguna masuk dibatasi **10 permintaan per menit per akun/sesi untuk tiap
  endpoint+aksi** (di luar `piController.php` dan polling sesi otomatis). Aksi
  dipisah lewat `?action`, `?what`, atau `action_type`; parameter lain (mis.
  `?fields=list`) tidak memecah hitungan. Khusus `observationController.php`,
  jenis tampilan GET dipisah menjadi empat bucket: `list` (tanpa parameter),
  `summary` (`?summary=1`), `scene` (`?scene_id=…`), dan `detail` (`?id=…`).
  Nilai `id`/`scene_id` tidak masuk kunci bucket, jadi mengganti-ganti id tetap
  dihitung dalam satu bucket 10/menit. Batas per endpoint+aksi dipakai karena
  satu halaman memanggil 2–4 endpoint dan beberapa aksi (mis. halaman Procedures
  memanggil `proceduresController.php?what=scenarios` dan `?what=runs`), sehingga
  batas total 10/menit membuat halaman gagal 429 sebelum datanya selesai dimuat.
  Permintaan PI (uji koneksi dan batch) tidak dihitung limiter global karena
  data lapangan harus selalu segar, tetapi punya batas sendiri: **10 permintaan
  per menit per pengguna** untuk aksi `test` dan `batch`, dibalas **429** +
  `Retry-After` + **E-512** (`Too many PI requests. Try again in N seconds.`).
  Polling sesi dari `session-idle.js`
  (`auth.php?action=session_check` tiap 10 detik dan `action_type=session_activity`)
  juga tidak dihitung dan tidak ditolak; kalau ikut dihitung, 8 dari 10 kuota habis
  hanya oleh polling. Batas per akun bersifat pribadi: 2 pengguna aktif mendapat
  2 x 10 permintaan per menit per endpoint+aksi. Tamu (tanpa login) dibatasi
  **60 permintaan per menit per IP per endpoint+aksi**, ditambah batas tulis
  (POST/PUT/DELETE) **60 permintaan per menit per IP**. Di sisi klien,
  `atlasApi` (`js/atlas/bridge.js`) menyimpan balasan GET yang sukses selama
  **15 detik** dan mengosongkan cache setiap request tulis, `auth.php` dan
  `piController.php` tidak pernah di-cache; ini mencegah halaman yang dibuka
  berulang kali meminta data yang sama dan menghabiskan kuota 10/menit. Jendela tetap 60 detik; permintaan berikutnya setelah
  batas dibalas **429** dengan header `Retry-After` (sisa detik), field JSON `retry_after`,
  dan kode **E-104** (`Too many requests. Please wait a moment.`). `atlasApi` mencatat
  sisa waktu tunggu dari `Retry-After` (cadangan field `retry_after`): selama waktu itu
  masih berjalan, request data ditahan tanpa dikirim dan pesan galat menyebut sisa
  detiknya (`Too many request. Please wait for N seconds`) yang berjalan mundur tiap detik di layar
  sampai menjadi `Too many request. Please press try again.` saat waktu habis, sehingga tombol Try again tidak menambah permintaan; permintaan PI dan
  `auth.php` tetap jalan, dan balasan GET sukses yang masih di cache tetap dipakai. GET
  identik yang berjalan bersamaan digabung menjadi satu request. Batas diperiksa sebelum CSRF dan
  pengambilan data, sehingga request berlebih ditolak murah. Hitungan disimpan di
  sesi: pengguna lain tidak terpengaruh, login ulang memulai hitungan baru, dan tamu
  tanpa cookie (sesi baru tiap request) belum dibatasi lintas sesi. Nilai dapat
  ditimpa lewat `ATLAS_RATE_LIMIT_PER_MINUTE`,
  `ATLAS_RATE_LIMIT_ANON_PER_MINUTE`, dan `ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE`.
- **Perlindungan akun admin**: admin terakhir yang masih aktif tidak dapat diturunkan
  atau dihapus, dan username dari manajemen pengguna mengikuti aturan yang sama dengan
  pendaftaran (maksimal 50 karakter, tanpa karakter kontrol/HTML).
- **Anti brute-force login**: 5 kegagalan per username+IP atau 20 per IP mengunci 15 menit
  (tabel `login_attempts`).
- **Kebijakan password**: minimal 8 karakter, tidak boleh sama dengan username,
  tidak boleh terlalu seragam; username unik tanpa peduli huruf besar/kecil.
- **Validasi unggahan**: panorama harus JPEG/PNG asli (diperiksa dengan `getimagesize`
  dan `finfo`), media observation harus gambar/video dengan tipe konten yang cocok,
  dan ukuran per file dibatasi (panorama 50 MB, foto 8 MB, video 25 MB). Total
  penyimpanan dibatasi kuota `ATLAS_UPLOAD_QUOTA_MB` (default 2048 MB) dan file baru
  ditolak sebelum dipindahkan bila kuota terlampaui.
- **Jejak & pembersihan uploads**: unggah/hapus panorama dan media dicatat di tabel
  `upload_events` (aksi, path, ukuran, user, waktu). File orphan yang lebih dari 24 jam
  dibersihkan otomatis saat ada unggahan berikutnya; `php "outside of program/tools/audit_uploads.php"`
  menampilkan laporan (tambah `--delete` untuk menghapus, `--older-than=24h` untuk
  membatasi umur). File yang masih dirujuk database tidak pernah dihapus.
- **Folder uploads tidak dapat mengeksekusi skrip**: `router.php` dan `.htaccess`
  menolak request ke `uploads/**/*.php`, `.phtml`, `.phar`, `.cgi`, `.pl`, `.py`,
  `.sh`, `.asp`, atau `.jsp`.
- **Path aman**: URL datasheet/tag hanya `http(s)` atau path relatif (`atlasSafeUrl()`
  di JS, `tagSafeUrl()` di PHP); penghapusan lampiran observation memakai `realpath`
  supaya tidak bisa keluar dari folder tujuan.
- **Tautan unduh laporan**: hanya file di dalam `data/reports/` dengan ekstensi PDF yang
  bisa dilayani, dan hanya lewat token acak 32 karakter dari tabel `rp_share` yang
  kedaluwarsa dalam 30 hari — tidak ada enumerasi nama file.
- **Tanpa JavaScript inline** pada daftar akun (celah XSS), dan iframe pratinjau
  Laporan memakai `sandbox`.
- **Pesan error** tidak membocorkan detail internal; penyebab asli dicatat ke `error_log`.

### Matriks hak akses

| Aksi | visitor | contributor | admin |
| --- | --- | --- | --- |
| Melihat scene, tag, temuan, ringkasan | ✔ (approved) | ✔ | ✔ |
| Menyimpan scene / tag / temuan / tautan scene | ✘ | ✔ | ✔ |
| Laporan: membuat dan mengirim email | ✘ | ✔ | ✔ |
| Hasil simulasi Prosedur | ✔ milik sendiri | ✔ | ✔ |
| Halaman Pengguna (daftar, tambah, reset, hapus) | ✘ | ✘ | ✔ |
| Halaman Log aktivitas (baca + ekspor CSV) | ✘ | ✘ | ✔ |
| Halaman Pengaturan (PI, SMTP) | ✘ | ✘ | ✔ |

---

## Konvensi antarmuka

- Semua umpan balik memakai `atlasToast` (kanan-atas, aksen warna per tipe; success dan
  info hilang sendiri, error dan warning menetap dengan tombol tutup), `atlasConfirm`
  untuk aksi destruktif, dan `atlasPrompt` untuk input nilai.
- Aturan simpan seragam: tidak ada perubahan → "Tidak ada perubahan untuk disimpan";
  berhasil → "{Entitas} berhasil diperbarui / ditambahkan / dihapus" dari backend.
- Tata letak shell ada di `css/atlas-shell.css` yang dimuat paling akhir: sidebar menjadi
  rel ikon pada tablet (≤860 px) dan drawer pada ponsel (≤640 px), sedangkan halaman
  memakai kartu dengan area scroll sendiri.
- Skema warna = biru merek untuk instrumen dan amber untuk aksi manusia (tema terang dan gelap).
  Sumber kebenaran HANYA design token di `css/tokens.css` (blok `:root`,
  `prefers-color-scheme: dark`, dan `html[data-theme="dark"]`) — jangan menambah hex warna baru
  di file CSS/JS lain; `css/style.css` dan `css/atlas-pages.css` hanya memetakan nama lama ke
  token itu. Dokumen yang tidak bisa membaca variabel CSS (PDF, email) memakai palet
  `ATLAS_RP_INK` di `js/atlas/utils.js`. Penanda posisi memakai `--marker`.
- Setiap jenis temuan punya ikon outline 16×16 dari registri bersama (`partials/icons.php`
  dan `js/frontend/icons.js`). Pemetaan jenis → ikon ada di `ATLAS_OBS_TYPE_ICON`
  (`js/atlas/utils.js`) dan dirender lewat `atlasObsTypeHtml()`; jangan menulis ulang label
  jenis secara manual agar ikon tetap muncul di daftar, detail, Ringkasan, Scene, dan Viewer.
- Warna ikon jenis temuan memakai token `--obs-icon-*` di `css/tokens.css` (terang dan
  gelap). Elemen `.obs-type` membawa `data-obs-icon` dan warnanya diatur CSS, bukan inline, agar
  berganti otomatis saat tema berganti; jangan memakai tint/shade dari warna yang sama untuk
  jenis berbeda.
- Formulir dan filter memakai dropdown berikon `atlasIconSelectHtml()` + `atlasWireIconSelects()`
  (`js/atlas/utils.js`): tombol `role="combobox"` dengan daftar `role="listbox"` berisi SVG dan
  `<input type="hidden">` bermuatan nilai asli, sehingga snapshot/restore formulir serta filter
  tetap membaca `#of-type` / `#obsType` seperti `<select>` biasa. Menu diposisikan `fixed` agar
  tidak terklip panel yang bisa digulir; tutup saat klik di luar, gulir di luar menu, atau
  ubah ukuran jendela.

---

## Riwayat versi

> Catatan: entri riwayat di bawah ditulis sebelum restrukturisasi folder. Path
> `tests/`, `tools/`, dan dokumen `.md` di `docs/` yang disebut di entri lama kini
> berada di `outside of program/`; tiga DOCX buku panduan tetap di `docs/`.


`x.0.0` perubahan signifikan atau fitur baru tersendiri · `0.x.0` penambahan kemampuan ·
`0.0.x` perbaikan bug, UI, dan perubahan kecil.

version 1.0.0

version 2.0.0 
- menambahkan isi halaman config

version 2.1.0 
- menambahkan controller untuk form upload pano

version 2.2.1 
- menambahkan fitur edit data pano dan css

version 2.3.1 
- membenarkan bugs di edit user

version 3.0.0 
- menambahkan prototype viewer pannellum

version 3.1.0 
- membetulkan form config, input latitude dan longitude sebelumnya tidak masuk ke database dan sekarang sudah
- memisahkan file agar kodingan lebih rapi
- membetulkan bug dimana peta leaflet tidak terender

version 3.2.0
- menambahkan opsi pilih scene di halaman viewer
- membetulkan bug dimana pannellum viewer gagal menunjukkan gambar dan harus di fullscreen dulu baru muncul

version 3.2.1
- membetulkan bug "page config ketika edit scene, scene yang terpilih kembali ke yang paling atas. seharusnya simpan scene lalu menetap di scene tersebut"

version 3.2.2
- membetulkan bug "ketika edit data scene dan sudah disimpan, data di viewer belum berubah dan harus di refresh dulu"

version 3.3.0
- menambahkan fitur mengatur default pitch dan yaw lewat viewer

version 4.0.0
- menambahkan fitur add nav links

version 4.1.0
- membetulkan UI nav link dan form nav link

version 5.0.0
- menambahkan observations

version 5.0.1
- menata UI tag observation di viewer 360

version 6.0.0
- menambahkan tabel untuk management Tag, Nav links, dan observations 
- menambahkan form untuk mengisi PI Historian (Belum di test)
- menambahkan Auto Log-out untuk user yang idle

version 7.0.0
- menambahkan halaman Dashboard
- menambahkan halaman Observations
- menambahkan halaman Procedures

version 7.0.1
- membetulkan bug dimana setelah login yang muncul halaman kosong dan bukan dashboard

version 8.0.0
- menambahkan halaman khusus manajemen Nav Links: tab sendiri di navbar, toolbar filter per scene, daftar kartu nav link, form inline untuk pin posisi panah dan orientasi kedatangan, serta simpan massal lewat CSV
- menambahkan endpoint bulk_update nav links dan pengambilan semua nav links sekaligus (sebelumnya harus per scene)

version 9.0.0
- menambahkan halaman Data Manager: satu panel gabungan untuk Tag, Nav Links, dan Observations dengan staging perubahan (baris ditandai saat dirty, lalu Save All / Discard / ekspor CSV)
- menggabungkan tiga halaman manajemen lama menjadi tiga tab yang berbagi satu panel Data Manager

version 9.1.0
- menambahkan dukungan multi-mount untuk Pengaturan PI Historian, sekarang bisa dibuka dari modal Tag Editor maupun dari sidebar Config

version 9.1.1
- menata halaman Config: section Nav Links / Tag / Observation dikeluarkan dari form scene, daftar scene pindah ke kiri dan kartu PI Historian ke sidebar kanan
- memindahkan kartu Pengaturan PI dari Data Manager ke sidebar scene di Config

version 9.1.2
- membetulkan posisi scroll form Config yang melompat ke atas setelah memakai tombol "Atur dari Viewer"

version 9.2.0
- menambahkan statistik user aktif dan KPI scene / tag / dokumen di Dashboard
- menghapus tiga chart Dashboard yang tidak dipakai

version 10.0.0
- menambahkan pembacaan EXIF (koordinat GPS dan tanggal foto) dari file panorama saat upload, lalu dipetakan ke latitude, longitude, dan tanggal scene

version 10.1.0
- menambahkan tombol "Gunakan koordinat & tanggal gambar" dan modal perbandingan nilai EXIF dengan data scene yang sedang diedit
- EXIF tidak lagi mengisi form secara otomatis

version 10.1.1
- membetulkan file panorama scene lama tidak muncul di input choose file sehingga tidak bisa dibaca EXIF-nya
- membuang field file "gaung" dari FormData saat menyimpan agar file panorama yang sudah ada tidak tertimpa

version 11.0.0
- menambahkan unggah media foto dan video pada Observation, lengkap dengan lightbox untuk menampilkannya di viewer

version 11.1.0
- menambahkan pencarian tag realtime di halaman Viewer: ketik label, hasil langsung muncul dan bisa dilompat ke posisinya

version 11.2.0
- menambahkan gambaran sektor FOV (field of view) pada minimap sesuai arah panorama

version 11.2.1
- membetulkan empat endpoint yang belum memiliki guard sesi/role (baca = approved, tulis = admin/contributor)
- membetulkan sel tabel Data Manager yang masih menampilkan input untuk visitor, sekarang read-only

version 12.0.0
- menyatukan design token (warna, radius, bayangan, ukuran target sentuh) dan membangun satu layer responsive di css/responsive.css untuk semua halaman, mencakup ponsel, tablet, laptop, desktop, dan layar lebar
- tabel berubah menjadi kartu pada layar sempit tanpa mengubah markup lama

version 13.0.0
- menambahkan sistem notifikasi universal: toast di kanan-atas dengan aksen warna per tipe (success dan info hilang sendiri, error dan warning menetap dengan tombol tutup) dan modal konfirmasi sebagai pengganti window.alert / window.confirm
- menambahkan aturan simpan universal: "Tidak ada perubahan untuk disimpan" saat data tidak diubah, dan pesan seragam "{Entitas} berhasil diperbarui / ditambahkan / dihapus" dari backend (aksi massal memakai "(N baris)")
- menghapus semua mekanisme pesan lama (pesan inline .formNote, #dmMsg, #userAlertContainer, .te-toast, .ps-toast, .dash-error) dari 16 file JS, 10 controller PHP, dan 4 partial
- membetulkan editor skenario Procedures yang error saat dibuka karena fungsi pengumpul form belum ada, dan kegagalan simpan skenario yang sebelumnya dilaporkan tanpa pesan

version 13.0.1
- membetulkan tombol "Reset Pass" di halaman Users yang tidak bereaksi: dialog input nilai memakai window.prompt yang bisa diblokir senyap oleh browser sehingga mengembalikan null tanpa pesan
- menambahkan modal input universal atlasPrompt (pengganti window.prompt) dan memakainya untuk reset password akun serta pengiriman email uji di Reports

version 13.1.0
- menutup akses HTTP langsung ke database, dokumen Reports, dotfile, dan file .md/.db lewat router.php (php -S) dan .htaccess (Apache); lokasi DB bisa dipindah ke luar web root lewat env ATLAS_DB_PATH
- menambahkan sessionBootstrap.php untuk semua endpoint: cookie sesi HttpOnly + SameSite, security header, token CSRF wajib untuk semua request yang mengubah data, dan role/status user disegarkan dari database setiap request (akun yang ditolak/dihapus langsung kehilangan akses)
- daftar akun (getAccounts.php) hanya untuk admin, paginasinya tidak lagi memakai JavaScript inline (celah XSS)
- menambahkan kebijakan password (min. 10 karakter, tidak sama dengan username), pembatasan percobaan login (5x gagal = kunci 15 menit), dan username unik
- memvalidasi link/datasheet tag (hanya http/https), path lampiran observation, dan isi file panorama; menolak upload dokumen .html di Reports; pengiriman email laporan hanya untuk admin/contributor; run simulasi user lain tidak bisa ditimpa
- pesan error database tidak lagi membocorkan detail internal; Pannellum memakai escapeHTML

version 13.1.1
- menguji seluruh fitur dengan tiga peran akun (admin, contributor, visitor) dan membenarkan semua bug yang ditemukan
- membetulkan tabrakan id field form tag antara modal Data Manager dan halaman Config (id duplikat di DOM): tiap field kini memakai id unik `dmTag*` dan pratinjau nilai PI terikat atribut sehingga berfungsi di kedua tempat
- navbar kini menggulung otomatis ke tab aktif saat tab melebihi lebar layar, dengan gradasi isyarat bahwa masih ada tab di kanan
- `router.php` menjawab 403 bila diakses langsung (sebelumnya fatal error "Cannot redeclare" dan membocorkan path absolut server)
- menyatukan zona waktu: backend menyimpan dan membalas waktu dalam UTC (`gmdate`), browser mengonversi ke waktu lokal lewat `atlasParseDate` / `atlasLocalDateTime`; Dashboard, halaman Users, dan History Reports tidak lagi menampilkan waktu campur zona
- ekspor CSV (Tag Editor dan Data Manager) dilindungi dari formula injection: sel yang diawali `= + - @` diberi prefix apostrof dan tanda kutip di-escape
- Reports lebih ketat: endpoint `log` hanya boleh ditulis admin/contributor, dan kolom Recipients pada history hanya terlihat oleh admin (peran lain menampilkan "—")
- memvalidasi isi file unggahan, bukan hanya ekstensinya: PDF harus berawalan `%PDF-`, DOCX/XLSX harus header ZIP, video observation diperiksa tanda mp4/webm — file palsu yang ekstensinya diubah ditolak
- hasil run simulasi Procedures tidak bisa disimpan menimpa akun lain (jumlah baris 0 → 403 dengan pesan jelas)
- menutup celah HTML di pesan error scene, layar login, dan daftar akun (escape/htmlspecialchars), plus waktu daftar akun dilokalkan di sisi browser

version 14.0.0
- desain ulang UI "workspace": navbar atas dengan pil + ikon + pemisah grup, gradien merek, dan panel halaman melebar hingga 1800px dengan padding responsif agar terasa lapang
- tema gelap satu klik: tombol ganti tema (🌙 / ☀️) di navbar menyimpan preferensi di localStorage dan mengaktifkan token warna via `html[data-theme="dark"]` di semua halaman (Viewer/Config/Data Manager/Reports/Procedures/Dashboard/Users)
- pencarian kontekstual per halaman: input pil di setiap halaman daftar; Reports mendapat satu kolom "Cari di tab ini" di toolbar (menyaring kartu Snippets/Templates/Groups dan baris History, otomatis tidak tampil di tab Documents yang sudah punya pencariannya sendiri), dan Run Procedures mendapat kolom "Cari skenario"
- perbaikan keterbacaan tema gelap: hover baris tabel akun, badge "In Progress", kartu "pending users", pesan login, dan badge PI tanpa konfigurasi kini memakai token warna, bukan nilai hex tetap
- densitas desktop (≥1281px dengan mouse, via band baru di `css/responsive.css`): font dasar 13px, navbar 52px, padding panel/kartu/tabel/kontrol form/modal diperkecil sehingga seluruh kolom Tag Editor dan semua tab navbar muat tanpa scroll di layar 1600px; layar sentuh dan laptop kecil (≤1280px) tidak terpengaruh
- prototipe desain interaktif disimpan di `design/workspace-concept.html` (10 view demo + inspector + tema)
- perapian lintas perangkat hasil audit terukur 390–1600px: toolbar Reports ditata ulang jadi grid tiga baris di ≤1280px (judul+aksi, tab bergeser, pencarian melebar) dan satu kolom di ≤640px; zona "tabel jadi kartu" diperlebar dari ≤760px ke ≤860px agar iPad potret (768/810/820/834px) tidak lagi menampilkan tabel 9 kolom yang sesak; tidak ada overflow horizontal tersisa di semua halaman pada 390/640/768/834/1024/1280/1600px
- lapisan "Motion & Feedback" hasil perbandingan desain dengan AssetVerse (diambil idenya, bukan ditiru persis): panel halaman muncul dengan fade-slide halus, semua modal (Data Manager, PI, EXIF, Reports, tag popup, atlasConfirm/atlasPrompt) masuk dengan animasi naik + latar memudar, kartu Snippets/Groups terangkat saat disentuh kursor, hotspot nav-link di Viewer memiliki cincin radar berdenyut, dan input Default Yaw/Pitch berkedip hijau setelah "Atur dari Viewer" mengisi nilainya; semua animasi otomatis mati pada `prefers-reduced-motion`
- field H.FOV di form Config kini punya label "H.FOV (°)" agar tidak tampak kosong
- halaman Config dibuat secompact mungkin ala AssetVerse agar minim scroll: form scene memakai baris berpasangan (Scene ID|Area, Latitude|Longitude, Tanggal Captur|H.FOV) sehingga di layar 1600px hampir semua field inti terlihat tanpa scroll; pratinjau panorama diperkecil (min 110px/maks 180px), peta koordinat 230px, dan jarak antar-field form dirapatkan
- kolom "Daftar Scene Panorama" kiri menyusut ke 230px (250px di ≥1600px) dengan header/pencarian/baris list yang lebih padat, kartu PI Historian kanan jadi lebih kecil (280–300px, padding 12px), dan modal "Pengaturan PI" dikecilkan (~420px) — sementara modal form Data Manager (Edit Tag/Nav Link/Observation) dibesarkan (~880–920px) agar field berpasangan leluasa
- setiap field form scene Config kini punya judul di atas inputnya (Gambar Panorama, Scene ID, Area, Latitude, Longitude, Tanggal & Waktu Captur, H.FOV, Default Yaw/Pitch, North Offset), dan tombol "🛰 Baca GPS & Tanggal (EXIF)" + "📥 Gunakan Koordinat & Tanggal Gambar" dipindah ke sebelah baris Latitude/Longitude seperti AssetVerse (baris form boleh wrap agar tetap aman di layar sempit)
- standar kontrol global satu bahasa visual di semua halaman: tombol primer (Simpan Scene, obs-save, btnOrientation, btnSaveNavLink, picker, rp-btn-*, btnPrimary/Secondary/Danger, tombol akun) kini seragam 9px16px/.9rem dengan teks `--on-solid`; tombol kecil tint (btn-sm, acct-btn, rpToolbarBtn) seragam 6px12px/.85rem; tab (rpTab, ps-tab-btn) seragam 7px14px/.85rem; semua chip/badge memakai radius pil 999px; textarea/date/url/email kini ikut aturan dasar field (padding 10px12px + ring fokus) sehingga Reports/Procedures tidak lagi punya gaya input sendiri; di band densitas desktop semua tombol primer dipaksa satu ukuran (7px14px)
- token warna baru agar tema gelap ikut menyesuaikan: `--focus-ring` (cincin fokus input, sebelumnya hex brand mentah), `--info`/`--info-tint` (badge "In Progress"), `--success-hover`, dan `--on-solid` (teks di atas warna solid) menggantikan belasan `#fff` hardcoded; radius literal 4/10/12/20px pada kontrol diganti token `--radius-sm`/`--radius`; duplikat rule `#sceneSelectorPanel` dihapus
- memberantas tombol "odd one out": seluruh override menyimpang dihapus/disamakan ke standar — tombol kecil inline form (navlink actions, doc actions Reports, group email, langkah procedure, datasheet, media DM) kini seragam 6px12px/.85rem, footer form memakai ukuran primer; dan tombol yang duduk sebaris dengan input (`btnOrientation`, tombol EXIF, aksi navlink) tingginya dikunci via inline-flex agar tegak lurus rata dengan kolom input, tidak tampak miring/pendek lagi
- token tinggi kontrol baru `--ctl-h` (base 44px · layar sentuh 46px · densitas desktop 34px) dipakai bersama oleh `min-height` input/select dan `height` tombol sebaris input, sehingga "Atur dari Viewer", tombol EXIF, dan ✕ pencarian memiliki tinggi vertikal yang sama persis dengan field di sebelahnya di SEMUA band perangkat (terukur: 1600px → 34=34px, 1024px → 44=44px, rata atas-bawah)
- tombol ✕ hapus pencarian Data Manager kini bulat seukuran `--ctl-h` dan tetap sebaris dengan pill pencarian (input pencarian dibuat `flex:1 1 220px` agar ✕ tidak terlempar ke baris lain), sementara pencarian pil di semua halaman ikut merapat di densitas desktop (padding 6px14px)
- tombol "+ Baru" (New Observation / Tambah Tag / Tambah Nav Link) dan "⚙️ Pengaturan PI" dipindah dari pojok kanan-atas kartu ke baris aksi sendiri (`.dm-table-actions`, rata kanan) tepat di atas tabel Data Manager — terlihat sebagai aksi utama tabel, bukan tempelan header; baris otomatis hilang bila tidak ada tombol (visitor read-only)
- "↩ Discard Changes" dan "⬇ Download CSV" kini memakai kotak yang sama persis dengan "💾 Save All Changes" (varian `.obs-save` + `.obs-save-secondary` bertint, dipisah pakai inset ring agar tinggi tidak bertambah 2px; terukur 30px bertiga di densitas desktop)
- bug login diperbaiki hasil scan UI: padding kiri/kanan input login (42/44px ruang ikon) selama ini dikalahkan oleh band densitas/coarse di `responsive.css` sehingga placeholder "Username"/"Password" tergeser ke bawah ikon 👤/🔒; selector dinaikkan jadi `#loginOverlay .loginField input` (spesifisitas ID) — terverifikasi aman di 1600px dan 390px
- hasil scan UI seluruh halaman (Viewer, Config, 3 tab Data Manager, Reports, Procedures, Dashboard, Users, login 1600/390px): tidak ada lagi elemen tumpang-tindih; ikon toggle password Users & field lain sudah aman

version 14.1.0
- pengiriman email laporan di Reports kini memakai SMTP nyata lewat PHPMailer v7.1.1 (non-Composer, dipasang lokal di `lib/phpmailer/`): kredensial dibaca dari tabel `settings` hasil form Email Setup, port 465 otomatis SMTPS, port lain ikut centang "Use TLS" untuk STARTTLS
- menambahkan panduan "Email laporan (SMTP)" (Gmail: smtp.gmail.com:587 + App Password 16 karakter) dan memperbaiki hint modal Email Setup agar menyebut langkah Save Settings sebelum Test Connection
- Host SMTP kosong → fallback ke `mail()` bawaan PHP dengan pesan yang mengarahkan ke Email Setup; password SMTP tidak pernah dikirim ke browser (hanya `hasPassword`) dan endpoint dijaga guard role (save config = admin, kirim = admin/contributor approved)
- alur kirim diuji end-to-end terhadap SMTP server lokal: sukses kirim dan kegagalan auth tampil sebagai satu toast rapi, bukan fatal error PHP

version 14.1.1
- membetulkan bug "Preview & Send tidak stabil" (kirim/preview hanya jalan pertama kali): modal dulu memakai SATU iframe bersama (`rpPreviewIframe` di `#rpPreviewArea`) yang dipindah-pindah antar modal lalu diparkir ke area `display:none` saat ditutup — iframe hasil pindah tersebut tidak selalu tampil/ter-render ulang pada pembukaan berikutnya. Sekarang tiap modal membuat iframe preview BARU di dalam slotnya sendiri (`rpShowPreview`) dan ikut hancur bersama modal, tanpa elemen bersama yang bisa basi
- efek ikutan: tombol Generate Preview / Print / Save to Library / Send Email di kedua modal (Preview global dan Generate Report template) selalu bekerja pada HTML yang benar-benar terlihat, tidak ada lagi keadaan "tombol mati tapi modal terbuka"; `#rpPreviewArea` + aturan `.rp-preview-area` dihapus dari partial dan CSS
- terverifikasi di browser: siklus buka-tutup 3x modal Preview dan modal Template, Generate ulang (jumlah iframe tetap 1, tanpa duplikat), baris email buka/tutup, sisa overlay 0, konsol bersih

version 14.1.2
- History Reports tidak lagi mencatat aktivitas email dua kali: backend (`send_email`) adalah satu-satunya penulis log email, pemanggilan `rpLogAction('email', …)` di sisi browser dihapus (aksi lain seperti simpan PDF tetap dicatat dari browser karena backend tidak melakukannya)
- "Print / Save PDF" kini membuka dialog print langsung di tab yang sama — tidak lagi `window.open()` tab baru lalu print di sana; HTML laporan dialirkan ke iframe tersembunyi seukuran A4 (794×1123px, `.rp-print-frame`) dan `contentWindow.print()` dipanggil setelah `load`, iframe dibersihkan saat fokus kembali ke halaman atau setelah 2 menit
- iframe print memakai `sandbox="allow-same-origin allow-modals allow-popups"`: tanpa `allow-same-origin` browser memblokir `print()` pada iframe srcdoc (terbukti saat pengujian), sementara `allow-scripts` sengaja TIDAK diberikan sehingga dokumen laporan tetap tanpa JavaScript; iframe pratinjau di modal tetap `sandbox` penuh
- terverifikasi di browser terhadap DB uji: satu kali kirim email → tepat satu baris `email` di History (AUTH OK di SMTP sink lokal), dialog print muncul di atas tab yang sama tanpa tab baru, dan iframe print hilang sendiri setelah dialog ditutup

version 14.2.0
- **satu template dokumen untuk tiga jalur**: builder baru `rpBuildReportDoc()` + `rpReportDocBody()` menghasilkan SATU blok HTML (semua style inline) yang ditanam apa adanya ke halaman print/preview, ke capture html2canvas untuk PDF Library, dan ke badan email — jadi hasil Print/Save PDF, file di Library, dan email tidak bisa lagi berbeda bentuk. Lebar konten disamakan fisiknya (`.rp-doc{width:190mm}` ≈ 718px @96dpi = lebar wrap capture = lebar A4 jsPDF dikurangi margin sisi 10mm). `rpRenderWidgetFull()` dihapus dan varian PDF-nya dijadikan satu-satunya renderer isi widget (`rpRenderWidgetDoc`), dengan chip statistik memakai `inline-block` (bukan flex) agar email tetap rapi di klien mail
- **opsi unduh pada Send Email** (permintaan: "beri opsi untuk mendownload dokumen, dan dokumen yang di-download identik dengan hasil Save as PDF to Library"): baris email kini punya ✔ "📎 Lampirkan PDF + tautan unduh di email" dan tombol "⬇ Download PDF". Bila dicentang, PDF dokumen yang sama dibuat di browser, diunggah ke server lewat endpoint baru `POST action=save_report_pdf` (guard admin/contributor, hanya PDF, ukuran maks sama dengan unggahan Library), dijadikan lampiran email, sekaligus disimpan di `data/reports/<folder>` dan dapat diunduh penerima lewat tombol di badan email
- **tautan unduh ber-token**: tabel `rp_share` + endpoint publik `GET reportController.php?action=share&token=…` (token 32 karakter hex, kedaluwarsa 30 hari via `RP_SHARE_DAYS`, tidak butuh login karena token = kredensial; path file divalidasi ulang dengan `rpSafeDocPath` + wajib ekstensi pdf). Field **Public base URL** (`settings.rp_public_base`) menentukan prefix link; kosong = diturunkan dari alamat yang sedang dibuka
- bila pembuatan/penyimpanan lampiran gagal, user hanya mendapat satu toast peringatan ("email tetap dikirim tanpa lampiran") dan email tetap terkirim — bukan error ganda; fallback `mail()` juga mengirim lampiran lewat MIME `multipart/mixed` manual
- bug nyata SMTP ikut dibereskan: `$mail->SMTPAuth` tadinya memakai syarat `username !== '' || password !== ''` sehingga relay lokal tanpa password tetap mencoba AUTH dan gagal; sekarang wajib keduanya terisi
- perbaikan state modal: dokumen tidak lagi disnapshot saat modal dibuka. Fungsi `makeDoc()` membaca judul/template/group pada saat tombol ditekan, dan perubahan di ketiga kontrol langsung memicu ulang pratinjau — dulu judul yang diketik setelah preview otomatis pertama kali terabaikan (email terkirim dengan judul lama dan isi kosong bila data belum selesai dimuat), guard "Generate preview terlebih dahulu." yang jadi mati dihapus
- kolom "Recipients / File" di tab History untuk aksi email kini menampilkan penerima DAN nama file lampiran
- terverifikasi byte-per-byte di server uji terisolasi (DB `_scratch`, SMTP sink lokal): PDF lampiran email == file di `data/reports/` == hasil `action=share` (md5 sama), PDF tombol Download == file Library (ukuran sama), badan email memuat body dokumen yang identik dengan halaman print (pencocokan string, tanpa `<style>`/flex), token asing → 404 JSON, tanpa lampiran → email bersih tanpa CTA

version 14.3.0
- **skema warna aplikasi diganti dari teal ke biru** (alasan: biru mendukung fokus/produktivitas kerja). Seluruhnya lewat design token di `css/style.css` — tema terang (`:root`) dan tema gelap (`html[data-theme="dark"]`) sama-sama dipindah ke keluarga biru: `--brand #1d6fb8`, `--brand-deep #12283f`, `--brand-hover #185c99`, `--brand-tint #e2eef9`, `--bg #eef3f8`, `--ink #17293c`; tema gelap `--brand #4a9ede` di atas `--bg #0b1622`. Navbar jadi gradien biru navy → biru, `--focus-ring` dan `--shadow*` ikut turunan biru.
- warna semantik SENGAJA dipertahankan agar makna status tidak berubah: `--amber`, `--danger`, `--success`, `--info` (sudah biru), dan `--accent` merah-pink untuk crosshair pemilih posisi & sektor FOV — tetap kontras di atas latar biru. Palet kategorikal tipe observation di `observationController.php` (`OBS_TYPES`) juga tidak diubah karena berfungsi sebagai pembeda kategori, bukan tema.
- literal warna di luar token ikut dipetakan supaya tidak ada sisa teal: ikon pin SVG navigasi + minimap EXIF (`utils.js`, `image-preview.js`), overlay/tooltip Viewer (`nav-link-management.js`, `observation-management.js`), warna aksen kartu KPI Dashboard (sekarang memakai token), latar redup modal & simulator (`procedures.css`), scrim modal Reports (`reports.css`), dan palet dokumen laporan di `reporting.js` (header/tabel/chip + `RP_PRESET_COLORS`, tombol CTA email `#185c99`).
- tidak ada perubahan struktur CSS/HTML: hanya nilai warna, jadi aturan perangkat di `css/responsive.css` dan komponen lain tetap utuh.
- terverifikasi di browser pada DB uji terisolasi: token terkomputasi benar di tema terang & gelap (`--brand`, `--bg`, gradien navbar), Dashboard tampil biru di kedua tema, toggle tema masih bolak-balik dengan mulus.

version 14.3.1
- membetulkan hapus scene yang gagal (HTTP 500) bila scene punya nav link/tag/observation: dependen dihapus lebih dulu di dalam satu transaksi (nav link dari/ke scene, tag, observation beserta riwayat status dan lampirannya), lalu baris scene; file panorama dan file lampiran baru dihapus setelah commit berhasil. Sebelumnya file panorama terlanjur dihapus padahal `DELETE FROM scenes` gagal karena foreign key, sehingga scene tertinggal tanpa panorama; observation juga tidak pernah ikut dihapus
- dial North Offset di Config kini berfungsi: klik atau drag jarum kompas mengisi `#cfgNorthOffset` (0° = utara, searah jarum jam), dan jarum ikut berputar saat nilai diketik atau dimuat dari scene (sebelumnya hanya ada tooltip tanpa handler)
- setelah menyimpan scene baru, Config langsung memilih scene yang baru dibuat (`configFormController.php` membalas `id` baris, bukan hanya `scene_id`) sehingga form tidak kembali menampilkan scene yang dipilih sebelumnya
- orientasi kedatangan nav link (`target_pitch`/`target_yaw`) tidak lagi dipotong ke bilangan bulat: pembuatan, update tunggal, dan bulk update memakai `floatval`, sehingga posisi dari picker tersimpan apa adanya

version 14.3.2
- upload panorama tidak lagi meninggalkan file orphan saat simpan gagal: validasi `sceneId`/latitude/longitude dijalankan SEBELUM file dipindahkan, dan file baru dihapus kembali bila query database gagal
- mengganti panorama scene kini menghapus file lama setelah perubahan database berhasil (dengan batas folder `uploads/panos`), sehingga tidak ada lagi panorama tak terpakai yang menumpuk
- update scene dengan `id` yang sudah tidak ada (mis. tab lama setelah scene dihapus) dibalas HTTP 404 "Scene tidak ditemukan." dan file upload tidak disimpan, bukan lagi "success" palsu
- status error `configFormController.php` mengikuti kode exception (404 untuk data hilang, 400 untuk validasi) tanpa mengubah kontrak JSON sukses
- terverifikasi dengan 21 pemeriksaan pada DB salinan: validasi gagal/ID hilang tidak menambah file, penggantian panorama menghapus file lama, update tanpa file mempertahankan panorama, dan hapus scene membersihkan file terkait

version 14.4.0
- **kontrak status HTTP diseragamkan** lewat `httpResponse.php` (`httpRespond`/`jsonOk`/`jsonError`): seluruh controller kini membalas 401/403/404/409/422/405/413/502/500 sesuai penyebab, dan tidak ada lagi error yang dikirim sebagai HTTP 200. `sessionBootstrap.php` tetap menolak CSRF dengan 403; payload JSON sukses tidak berubah sehingga frontend lama tetap kompatibel
- **audit dan pembersihan uploads**: helper baru `uploadMaintenance.php` membandingkan isi `uploads/panos` + `uploads/observations` dengan referensi `scenes.panorama` dan `observation_attachments.file_path`; file orphan yang lebih dari 24 jam dibersihkan otomatis saat unggahan berikutnya. CLI `tools/audit_uploads.php` menyediakan mode laporan (default), `--delete`, dan `--older-than=24h`, serta menolak menghapus file di luar folder uploads
- **index database untuk query panas**: `databaseConnection.php` membuat 11 index idempoten (`CREATE INDEX IF NOT EXISTS`) untuk nav link, tag, observation + attachment/history, login attempt, procedure run, dan upload event. Diukur dengan `EXPLAIN QUERY PLAN`: query daftar observation/tag/nav link/login attempt berubah dari `SCAN` menjadi `SEARCH ... USING INDEX`; index dibuat setelah tabel sehingga database lama ikut termigrasi otomatis
- **suite pengujian masuk repo**: `tests/run.sh` menjalankan 17 unit test JS (escape HTML, CSV/URL safety, tanggal UTC, dirty-form, wrapper CSRF) dan 125 pemeriksaan integrasi API. Tes API menyalin aplikasi + database + uploads ke folder sementara, memakai port khusus, dan menghapus semuanya saat selesai — database dan file asli tidak tersentuh
- **penguatan keamanan unggahan**: kuota total `uploads/` lewat `ATLAS_UPLOAD_QUOTA_MB` (default 2048 MB) ditolak dengan HTTP 413 sebelum file dipindahkan; tipe konten gambar diverifikasi dengan `finfo` di samping `getimagesize`; setiap unggah/hapus panorama dan media dicatat ke tabel `upload_events`; `router.php` dan `.htaccess` memblokir eksekusi skrip di dalam `uploads/`
- **bug ditemukan oleh suite**: menyimpan skenario Procedures dengan daftar langkah kosong memicu pelanggaran `NOT NULL` dan HTTP 500; kolom `steps` kini selalu menyimpan JSON `[]` minimal
- verifikasi akhir: `bash tests/run.sh` lulus 17/17 unit JS dan 125/125 API; `php -l` bersih untuk seluruh file yang berubah; jumlah file di `uploads/panos` (13) dan `uploads/observations` (1) tidak berubah selama pengujian

version 14.4.1
- **audit ulang seluruh fitur**: suite integrasi diperluas dari 125 menjadi **314 pemeriksaan** (ditambah 17 unit JS). Cakupan baru: registrasi/login lockout/logout, pencabutan sesi, CRUD Reports (snippet/template/group, dokumen, email config, log), Procedures (batas skor, kepemilikan run, `delete_run`), cascade hapus scene beserta media + riwayat status, dan blokir router untuk README/database/.git/data
- **validasi input diperketat** dan pelanggaran dibalas 422: koordinat scene, pitch/yaw (tag, nav link, observation, dan bulk update — transaksi di-rollback), HFOV, tanggal capture/due date, skor simulasi, port/from/public_base SMTP, serta penerima email (maksimal 50, format valid)
- **metode HTTP konsisten**: `deleteScene.php` dan `configFormController.php` membalas 405 untuk non-POST, `getScenes.php` menolak selain GET/HEAD, dan `getAccounts.php` menerima `ajax=1` maupun `ajax=true`
- **keamanan sesi**: sesi yang dikalahkan login perangkat lain kini ditolak 401 pada endpoint JSON (bukan hanya redirect halaman); reset password oleh admin dan penghapusan akun langsung mencabut sesi user tersebut; admin tidak bisa menurunkan role/menonaktifkan akunnya sendiri
- **PI batch** menolak body JSON rusak, `paths` bukan array, dan lebih dari 100 tag dengan 422 sebelum menyentuh jaringan
- **halaman login/akun pending tidak lagi memanggil endpoint ber-sesi** (`getScenes`, pengaturan PI): tidak ada request 401 maupun error di console saat belum login
- verifikasi: `bash tests/run.sh` lulus 17/17 unit JS dan 314/314 API; smoke test UI browser di instance terisolasi (login, dashboard, config, nav/tag/observation, galeri media, reports, procedures, users, viewer, tema, logout) tanpa error JS aplikasi; `php -l` bersih untuk seluruh file yang berubah; database dan uploads asli tidak disentuh

version 14.4.2
- **kebijakan password dilonggarkan**: panjang minimal turun dari 10 menjadi 8 karakter (`PV_PASSWORD_MIN_LENGTH` di `sessionBootstrap.php`), berlaku untuk registrasi, tambah user, dan reset password oleh admin; atribut `minlength` serta placeholder form registrasi ikut disesuaikan. Aturan lain tidak berubah: tidak sama dengan username dan minimal 4 karakter unik
- **format laporan diseragamkan** di preview, print/Save PDF, PDF Library, dan lampiran email: kartu Total/Open/In Progress/Closed memakai satu tabel 4 kolom sehingga selalu sebaris (tidak lagi 3+1), dan angka tetap ter-render saat capture `html2canvas` ke PDF
- **Print / Save PDF kini memakai PDF yang sama dengan unduhan**: tombol tidak lagi mencetak HTML lewat iframe atau memicu dialog print otomatis; PDF dibuat dengan `html2canvas` + `jsPDF` (header/footer vektor) lalu dibuka di tab baru (`rpOpenReportPDF()`), dan pengguna mencetak lewat tombol Print pada penampil PDF. Tidak ada `autoPrint()`/`window.print()` yang bisa salah sasaran; bila popup diblokir, PDF otomatis diunduh. Hasilnya identik dengan file unduhan dan lampiran email, tanpa selisih margin/scale cetak HTML
- **preview A4 konsisten**: bar judul dan footer memakai `<thead>`/`<tfoot>` tabel sehingga berulang di setiap halaman tanpa `position: fixed` yang menutupi judul/meta; `@page` tanpa margin, padding konten 10 mm, `print-color-adjust: exact`, dan footer di dasar halaman
- **batas perangkat**: printer fisik tetap memiliki area tak tercetak, jadi hasil "edge-to-edge" bergantung perangkat; untuk 1:1 gunakan printer "Save as PDF"/Margins None atau cetak PDF hasil tombol Print
- suite integrasi menambahkan uji batas: password 7 karakter ditolak dan 8 karakter diterima (**316 pemeriksaan**) — `bash tests/run.sh` lulus 17/17 unit JS + 316/316 API; verifikasi UI terisolasi: 4 kartu statistik satu baris, teks angka ter-render di canvas PDF, PDF 1 halaman berhasil dibuat, dan alur Print / Save PDF: satu tab baru dibuka, `location.href` diarahkan ke blob PDF valid (`%PDF-`, 28.743 byte), dan `window.print()`/`autoPrint()` tidak dipanggil sama sekali
- verifikasi layout preview/print HTML: HTML dari `rpBuildReportHTML` dicetak lewat Chrome headless ke PDF; hasil 1 halaman identik dengan PDF unduhan (bar di tepi atas, judul + meta terlihat, kartu sebaris, footer di dasar halaman) dan laporan 3 halaman mengulang header/footer tanpa menutupi isi

version 14.4.3
- **Data Manager tidak lagi basi setelah perubahan dari Config**: `dmInvalidate()` menandai cache mode (nav/tag/obs) tidak segar saat `refreshNavLinks()`, `refreshTags()`, atau `refreshViewerObservations()` dipanggil; cache tidak dibuang bila mode tersebut masih punya perubahan yang belum disimpan, sehingga staging tidak hilang. Sebelumnya nav link yang dibuat dari Config tidak muncul di tabel Nav Links sampai halaman di-reload
- **Dashboard menyegarkan data setiap tab dibuka**: handler `#tabDashboard` memanggil `dashLoad()` (dengan guard `dashLoading`) alih-alih hanya saat `dashLoaded` masih false, sehingga KPI/chart tidak tertinggal setelah aktivitas di fitur lain; tombol Refresh tetap berfungsi
- **form Observation baru langsung memilih scene pertama**: dialog "Observation Baru" kini memakai scene aktif/filter atau scene pertama, sama seperti form Nav Link dan Tag, sehingga tidak lagi memunculkan peringatan "Pilih scene terlebih dahulu." saat baru dibuka
- verifikasi UI terisolasi: nav link buatan Config muncul di tabel tanpa reload lalu hilang setelah dihapus, timestamp Dashboard berubah pada pembukaan kedua, form Observation baru terisi scene default tanpa toast peringatan, dan tidak ada error JS aplikasi; `node --check` bersih untuk kelima berkas yang berubah

version 14.5.0
- **deteksi data PI basi (stale)**: nilai dianggap basi bila timestamp terakhir dari PI lebih lama dari ambang, bukan karena nilainya sama dengan polling sebelumnya. Tag exception-based memang jarang menghasilkan timestamp baru saat nilai stabil, jadi perubahan nilai tidak dipakai sebagai sinyal. Nilai error / "Not Configured" tidak pernah ditandai stale
- **ambang global + override per tag**: pengaturan PI memiliki "Batas Stale Default (menit)" (`pi_stale_minutes`, default 5, rentang 1..10080 = 7 hari). Setiap tag dapat mengisi "Batas Stale (menit)" sendiri; kosong berarti memakai default global. Nilai divalidasi di frontend dan backend (single create/update maupun bulk update, transaksi di-rollback bila tidak valid)
- **indikator di seluruh UI**: popup tag menampilkan badge `STALE` + timestamp amber "⚠ Tidak update sejak …"; badge nilai hotspot berubah menjadi `⚠ <nilai>`; pratinjau nilai di form tag menambahkan "· stale". Saat polling gagal, label umur/stale tetap dirender ulang dari cache terakhir agar kondisi basi tidak tersembunyi
- **Data Manager & CSV**: tabel Tag Editor mendapat kolom "Stale (mnt)", form tambah/edit mengisi dan menyimpan `pi_stale_minutes`, dan ekspor CSV menambahkan kolom `StaleMin`
- **migrasi otomatis**: `databaseConnection.php` menambahkan kolom `tags.pi_stale_minutes` pada database lama (idempoten) dan menyemai setting `pi_stale_minutes=5`
- verifikasi: `bash tests/run.sh` lulus 17/17 unit JS + **324/324** pemeriksaan API (termasuk validasi batas stale pada tag dan pengaturan PI); `php -l`/`node --check` bersih; migrasi diuji pada database lama tanpa kolom; UI terisolasi: override 15 menit tidak menandai nilai berumur 10 menit, menandai umur 20 menit, default global 5→15 langsung mengubah hasil, badge/timestamp/preview/hotspot tampil benar, dan error PI tidak memicu stale palsu

version 14.5.1
- **Procedures — editor task**: isian baris task tidak lagi hilang saat menekan "+ Add Task" atau menghapus baris. Label, checkbox "Correct action", dan feedback disalin dari DOM ke model lewat `_psSyncTasksEditor()` sebelum daftar dirender ulang, sehingga semua task yang sudah diketik ikut tersimpan saat langkah disimpan
- **Procedures — simulasi responsif**: `#psPanoWrap` memakai `flex: none` pada layout bertumpuk (≤900 px). Sebelumnya `flex: 1` (basis 0%) mengalahkan `height`, sehingga tinggi wrap hanya ditopang `min-height` dan `#psPanoDiv` 100% ter-resolve ke 0 px. Pada viewport 831 px kanvas kini 778×375 px dan kedua hotspot dapat diklik
- **Procedures — status hotspot**: kelas `ps-hs-done`/`ps-hs-warn` disegarkan lewat `_psRefreshHotspotStates()` setiap progres berubah, jadi hotspot langkah berikutnya berhenti berwarna peringatan begitu prasyaratnya selesai tanpa perlu memuat ulang panorama
- **Reports — hapus dokumen**: folder `data/reports/<Judul>` ikut dihapus setelah file terakhirnya dihapus; `rmdir` hanya berhasil bila folder kosong dan folder dasar `data/reports` tidak pernah disentuh
- **Users — reset password**: dialog reset memakai `inputType: 'password'`, sehingga password baru tidak lagi terlihat saat diketik
- **Kebersihan kode**: `partials/observationsPage.php` (tidak pernah di-include) dihapus; observations tetap dikelola `dataManagerPage.php`
- verifikasi: `bash tests/run.sh` lulus 17/17 unit JS + **325/325** API (assertion baru memastikan folder laporan kosong ikut terhapus); `php -l` 41/41 dan `node --check` 20/20 bersih; UI terisolasi pada viewport 831×785 membuktikan task tidak hilang saat tambah/hapus baris, kanvas simulasi 778×375 dengan 2 hotspot, input reset ber-type password, dan hotspot langkah 2 kehilangan `ps-hs-warn` setelah langkah 1 selesai

version 14.5.2
- **Data Manager tidak lagi menampilkan data scene yang sudah dihapus**: setelah hapus scene lewat Config, `dmOnSceneDeleted()` membuang baris milik scene itu dari cache Nav Links, Tag Editor, dan Observations — termasuk nav link dari scene lain yang MENUJU scene tersebut karena backend ikut menghapusnya. Staging untuk baris yang hilang dibersihkan, filter scene/area yang sudah tidak ada direset, dan mode tanpa staging lain dimuat ulang dari server saat tab dibuka; staging milik scene lain tetap dipertahankan
- **Daftar scene global ikut disegarkan**: `refreshScenesAfterDelete()` memanggil `fetchScenesFromDB()` sehingga `scenesData`, dropdown viewer, Reports, dan Procedures tidak lagi memuat scene terhapus; `loadScenes()` jatuh ke scene pertama yang tersisa, bukan tetap menunjuk scene terhapus
- **Viewer berpindah otomatis**: bila panorama yang sedang tampil ikut terhapus, viewer memuat scene pertama yang tersisa beserta hotspot/minimap-nya; `populateSceneDropdown()` memilih scene berdasarkan `viewerSceneId`, bukan index lama yang bisa bergeser setelah penghapusan
- verifikasi UI terisolasi (DB salinan, dua scene): cache ketiga mode dimuat lebih dulu (2/2/2 baris), lalu scene 1 dihapus lewat Config → Nav Links 0 baris, Tag Editor dan Observations masing-masing 1 baris milik scene 2, filter scene hanya berisi SCN-2, `scenesData` tinggal scene 2, dropdown viewer menunjuk Scene Two, dan viewer otomatis berpindah dari scene 1 ke scene 2; tanpa error console. `bash tests/run.sh` tetap 17/17 unit JS + 325/325 API

version 14.6.0
- **optimasi efisiensi menyeluruh tanpa perubahan UX** (DB, backend, frontend, aset): startup turun dari 45 request/24,65 MB menjadi 32 request/0,99 MB, Dashboard tampil 114 ms (sebelumnya 18.061 ms), node DOM 1.963 (sebelumnya 988.179), dan 0 long task saat startup. Rincian metrik dan tekniknya ada di bagian **Kinerja dan optimasi**
- **Data Manager virtual scroll**: tabel >150 baris di layar lebar hanya merender baris yang terlihat; layout kartu ≤860 px, staging, Save All, Discard, filter, CSV, dan fokus input tetap sama. Scroll 10.000 baris kini 0 frame drop/0 long task (sebelumnya 30 frame drop/40 long task)
- **satu sumber daftar scene**: `atlasLoadScenes()` menggabungkan request bersamaan dan meng-cache hasil 30 detik; panorama viewer dan daftar scene Config baru dimuat saat tabnya dibuka; cache Reports (data 30 detik, dokumen 15 detik) diinvalidasi setiap mutasi; polling PI berhenti saat tab browser tidak aktif
- **database & jaringan**: WAL + `busy_timeout=5000` (fallback DELETE lewat `ATLAS_DB_JOURNAL`), DDL dijaga `PRAGMA user_version` sehingga tidak dijalankan tiap request, indeks baru untuk due date/lampiran terbaru/run prosedur, GET melepas session lock lebih awal; respons dikompres dan aset statis memakai cache 30 hari (`.htaccess` + `router.php`)
- **bug ditemukan saat uji fungsional**: `atlasToast` tidak lagi berputar tanpa henti ketika toast melebihi 5 (dismiss baru melepas elemen setelah animasi 240 ms); marker observation tidak lagi memicu `TypeError` saat fetch scene lama selesai ketika viewer baru masih memuat panorama; halaman akun pending tidak lagi memanggil `getScenes.php`/`piController.php?settings` (403) karena guard kini memeriksa tab yang benar-benar terlihat
- verifikasi: `bash tests/run.sh` lulus **22/22 unit JS + 325/325 API**; `php -l` seluruh file PHP dan `node --check` bersih; suite UI browser terisolasi (DB seed 10.000 observation) **49/49 lulus** — login/register/logout, idle, login ganda, CSRF, role admin/visitor, Viewer, Config, Nav/Tag/Observation, Reports (tanpa membuka dialog print), Procedures, Dashboard, Users, responsif 360/768/1280/1920, tanpa error console dan tanpa 4xx/5xx tak terduga

version 14.7.0
- **optimasi lanjutan untuk data 100k dan beban 24/7** tanpa perubahan UX/API/DOM: daftar besar dikirim **streaming per baris** (`httpRespondRows()`) sehingga puncak memori tidak lagi sebesar seluruh payload dan kompresi gzip tidak fatal; Data Manager Observation memakai payload ringkas `?compact=1` (80,3 MB → 48,0 MB) dengan kolom, CSV, dan modal yang sama; `tagController?all=1` dan `navLinkController?all=1` ikut streaming
- **session lock GET dilepas** juga di Reports (`session_write_close()`), bulk update nav link memakai **prefetch berkelompok** (2 query per baris → 1 query per 400 id; 300 baris ≈12 ms), media unggahan mendapat `Cache-Control` 30 hari + MIME video (`mp4/webm/mp3/wav/ogg`), dan `login_attempts(attempted_at)` diindeks lewat migrasi `ATLAS_DB_VERSION` 4
- hasil ukur seed 1.000 scene/100.000 observation: observation penuh 2,2–2,5 s (sebelumnya 3,3–3,6 s) dengan **byte JSON identik**, gzip penuh 6,4 MB (sebelumnya fatal), tag 0,19 s, nav 0,06 s; UI: tab Observation termuat dengan hanya 20 baris DOM, filter 100k baris 282 ms, simpan edit 552 ms tanpa reload penuh, ekspor CSV 1.111 baris 111 ms
- uji beban (server dev 1 worker, tier 100k): baca ±150 rps (p99 88 ms @ c=10), tulis bulk ±85 rps, campuran 80:20 ±145 rps, login storm 20/20, unggah paralel 5/5, soak 5 menit 41.388 request tanpa error aplikasi maupun `SQLITE_BUSY`; backup `VACUUM INTO` 100k = 550 ms dengan uji pulih berhasil. Bottleneck utama adalah arsitektur `php -S` 1 worker dan payload daftar raksasa — rincian, tabel p50/p95/p99, estimasi kapasitas, dan checklist 24/7 di `docs/OPTIMIZATION_REPORT_2.md`
- verifikasi akhir: `bash tests/run.sh` lulus **22/22 unit JS + 325/325 API**; `php -l` dan `node --check` bersih; UI terisolasi (Chrome headless) memverifikasi virtual scroll, filter, edit/simpan observation, CSV, Reports/Config tanpa error; database, unggahan, dan aplikasi live tidak disentuh (semua uji memakai `ATLAS_DB_PATH` sementara)

version 14.8.0
- **cache panorama di sisi klien**: panorama yang sudah pernah dibuka diambil sekali sebagai Blob lalu disimpan di memori dan IndexedDB (`atlas-panorama-cache`, maksimal 20 entri, entri tertua dipangkas). Scene yang sudah pernah dibuka tidak diunduh lagi, termasuk setelah reload maupun browser ditutup. Memori dibatasi 6 entri / 128 MB dengan scene aktif selalu dilindungi; request yang bersamaan didedupe dan token urutan mencegah panorama scene lama menimpa scene yang dipilih terakhir saat pindah cepat
- **status pemuatan dua fase di Viewer**: scene baru menampilkan `Mengunduh panorama…` dengan progress bar berisi persentase dan ukuran (dari XHR `onprogress`, atau bar indeterminate bila server tidak mengirim `Content-Length`), sedangkan scene yang sudah di cache hanya menampilkan `Memuat panorama…` dengan spinner karena tidak ada transfer jaringan. Overlay ditutup saat Pannellum selesai memuat atau gagal
- **idle timeout dihapus**: user tidak lagi ditendang karena tidak ada aktivitas. Sesi hanya berakhir saat logout, browser ditutup, akun dihapus, atau akun login di perangkat lain (guard satu sesi aktif tetap berjalan). Heartbeat aktivitas masih memperbarui presence Dashboard dengan jendela 15 menit, dan `session.gc_maxlifetime` diperpanjang 30 hari; kartu pengaturan idle di tab Users, timer di navbar, pesan logout karena idle, serta field `idle_minutes` dihapus
- **aset frontend selalu segar**: seluruh CSS/JS dimuat lewat `pv_asset()` dengan `?v=filemtime`, sehingga perubahan UI langsung terpakai meski browser menyimpan aset statis hingga 30 hari
- **Reports**: kotak tab (Snippets/Templates/Groups/Documents/History) kini selebar tombolnya, tidak lagi melar memenuhi toolbar; blok aksi di kanan (termasuk tombol Upload di tab Documents) selalu rata kanan seperti "+ Add Snippet"/"+ Add Group"
- verifikasi: `bash tests/run.sh` lulus **22/22 unit JS + 322/322 API** (tes `set_idle_minutes` diganti regresi sesi tetap valid tanpa aktivitas); `php -l` dan `node --check` bersih. Uji Chrome headless dengan throttling 8 Mbps pada panorama 6 MB/3 MB membuktikan progress bar berjalan (hingga 97%), scene yang sudah di cache dibuka kembali **tanpa request panorama** dan overlay hilang ~160 ms, serta screenshot mengonfirmasi tampilan kedua fase. Uji UI Reports mengonfirmasi lebar kotak tab 486 px untuk konten 485 px dan tombol Upload sejajar dengan + Add Snippet (tepi kanan sama)

version 15.0.0
- **UI baru berbasis shell satu halaman**: seluruh halaman kini didaftarkan lewat `AtlasShell.register()` di `js/atlas/` dan dipilih dengan hash route (`#ringkasan`, `#viewer`, `#temuan`, `#tag`, `#tautan`, `#scene`, `#laporan`, `#prosedur`, `#pengguna`, `#pengaturan`). Sidebar berkelompok (Ringkasan/Viewer, Data lapangan, Pelaporan, Admin) menyusut menjadi rel ikon pada tablet (≤860 px) dan drawer pada ponsel (≤640 px); tata letak shell ada di `css/atlas-shell.css` yang dimuat paling akhir, dan tiap halaman memakai kartu dengan area scroll sendiri. Partial halaman lama dan JS `js/frontend/*` yang digantikan dihapus
- **Simulasi Prosedur berjalan di server**: run dibuat dan dinilai backend dengan id `run_<hex>`, snapshot skenario per run, skor kanonik, dan log aksi idempoten per `requestId` sehingga simpan yang gagal bisa diulang tanpa menggandakan hasil. Riwayat run memakai snapshot saat run dibuat (bukan skenario terbaru), enrollment dan kepemilikan memakai `user_id` yang tidak berubah, dan run lama tanpa identitas/snapshot tetap dibaca sebagai data historis
- **Migrasi aditif Procedures**: kolom `user_id`, `scenario_snapshot`, `run_state`, `action_log` + indeks `idx_proc_runs_user_id` ditambahkan lewat `procedureSchema.php`. Database yang sudah ada dimigrasikan dengan `php tools/migrate_procedures.php --db=path/database.db --backup=path/backup-baru.db` (membuat backup `VACUUM INTO` lebih dulu); tidak ada pemetaan dari username lama
- **Laporan satu dokumen**: pratinjau, cetak, PDF Library, dan lampiran email dibangun dari satu sumber (`atlasBuildReportBody()` dibungkus `atlasBuildReportHtml()`/`atlasBuildReportEmail()`) lalu dipaginasi ke halaman A4 tetap (`atlasPaginateReport()`, 794×1122,94 px) dengan header/footer berulang dan tabel yang tidak terbelah di tengah baris. Cetak menunggu pratinjau terbaru; PDF dibuat per halaman dengan html2canvas + jsPDF; log email ditulis server; lampiran divalidasi sebelum SMTP
- **Sesi dan hak akses**: logout/heartbeat sesi lama tidak lagi mencabut token sesi baru (guard login ganda tetap berlaku), dan status/role tetap disegarkan dari database setiap request
- **File tidak lagi terhapus saat masih dipakai**: panorama, lampiran observation, dan datasheet tag hanya dihapus bila tidak direferensikan entitas lain; datasheet ikut dihitung dalam kuota penyimpanan dan pembersihan orphan (`uploadMaintenance.php` + `tools/audit_uploads.php`)
- **Viewer dan editor tahan perpindahan cepat**: request scene lama, callback PI, pemilihan titik, serta editor tag/temuan terikat pada lifecycle scene/halaman (`sheet.isConnected` + token render); respons basi tidak menimpa scene aktif, listener horizon tidak menumpuk, dan draf/foto pengganti bertahan saat pindah halaman
- **Cakupan grup laporan tidak melebar diam-diam**: grup yang scene terakhirnya dihapus tidak berubah menjadi "semua scene" tanpa konfirmasi; base URL publik yang tidak ditampilkan form tetap dipertahankan, dan pengosongan hanya terjadi bila diminta eksplisit
- **Audit UI 12 November 2026**: 34 temuan (11 P1, 18 P2, 5 P3) diperbaiki dan diuji; rincian per temuan, bukti uji, batasan, dan migrasi ada di `docs/BUG_AUDIT_UI_2026-11-12.md`
- verifikasi: `bash tests/run.sh` lulus **18/18 unit JS + 367/367 pemeriksaan API**; tujuh berkas e2e browser lulus **51/51** (auth 8, backend 16, procedures 2, reports 6, scene 4, smoke 2, ui 13); `php -l` dan `node --check` bersih. Seluruh pengujian memakai salinan aplikasi + database + uploads terisolasi; aplikasi live port 8000, database, dan unggahan asli tidak disentuh, tanpa email nyata maupun koneksi PI produksi

version 15.1.0
- **transfer awal jauh lebih kecil**: `router.php` kini mengirim CSS/JS statis dengan gzip (226,6 KB → 54,5 KB untuk aset shell, −76%) dan `Cache-Control` 30 hari tetap berlaku. Dashboard dingin turun dari 34 request / 1.409,7 KB mentah / 375,5 KB gzip menjadi **14 request / 295,3 KB / 81,1 KB**; biaya CPU gzip hanya ±4% pada benchmark 150 request aset
- **library berat dan modul halaman dimuat on-demand**: Pannellum, Leaflet, html2canvas, dan jsPDF (≈907 KB) tidak lagi dimuat saat startup; modul per rute (`scene`, `laporan`, `prosedur`, `pengguna`, `pengaturan`, `tag`, `tautan`, editor Viewer) dimuat berurutan lewat `atlasEnsurePage()` saat halamannya dibuka. Pindah rute berulang tidak mengunduh modul yang sama dua kali, dan Viewer baru mengunduh Pannellum+Leaflet (343,2 KB mentah → 71,6 KB gzip) saat benar-benar dibuka
- **lencana sidebar tanpa payload raksasa**: `observationController?summary=1` menghitung total/belum selesai di SQL (6,5 ms pada 100k baris) sehingga boot tidak lagi mengunduh seluruh daftar observation; respons ringkas menggantikan daftar penuh yang sebelumnya dipakai hanya untuk menghitung angka
- **OPcache terdokumentasi**: pada salinan terisolasi, OPcache menaikkan throughput `index.php` 151 → 223 rps (+48%, p50 5 → 3 ms); cara mengaktifkannya untuk Apache maupun `php -S` ada di bagian Production
- verifikasi: `bash tests/run.sh` lulus **18/18 unit JS + 370/370 pemeriksaan API**; e2e browser lulus **34/34** pada auth (8), procedures (2), reports tanpa email (5), scene (4), smoke (2), dan ui (13), termasuk pemeriksaan bahwa modul rute hanya dimuat saat dibuka dan rute terlarang tidak memuat modulnya; `php -l` dan `node --check` bersih. Semua uji memakai salinan aplikasi + database + uploads terisolasi; aplikasi live port 8000, database, dan unggahan asli tidak disentuh, dan tidak ada koneksi PI/SMTP nyata

version 15.2.0
- **audit keamanan menyeluruh**: sesi/autentikasi, otorisasi seluruh endpoint, validasi input, SQL, unggahan, penyajian file, XSS/CSRF, dan header diperiksa. Tidak ditemukan SQL injection, bypass autentikasi/otorisasi, bypass CSRF, stored XSS, maupun path traversal yang dapat dieksploitasi; rincian temuan, bukti uji, dan risiko yang diterima ada di `docs/SECURITY_AUDIT_2026-11-12.md`
- **skrip bantu hanya lewat CLI**: `router.php`/`.htaccess` memblokir skrip di bawah `tests/`/`tools/` dengan 403, dan `tools/audit_uploads.php` serta `tests/fixtures/{seed,seed_demo,json_get}.php` juga memasang guard CLI (404) sebagai lapisan kedua. Sebelumnya akses HTTP memicu warning/fatal yang membocorkan path absolut server; aset statis seperti `tests/fixtures/tile.png` tetap tersedia untuk e2e
- **akses PI berlapis**: `action=test` hanya untuk admin, GET settings non-admin hanya mengembalikan `pollInterval`/`staleMinutes` (detail koneksi, akun, dan status password hanya untuk admin), dan batch non-admin dibatasi ke `pi_tag` yang terdaftar di tabel `tags` sehingga kredensial PI tidak bisa dipakai memindai tag lain. Viewer/Tag Editor tetap berfungsi karena hanya memakai dua field tersebut dan tag yang memang dipakai
- **manajemen pengguna diperkuat**: admin aktif terakhir tidak dapat diturunkan atau dihapus (409), dan username dari tambah/ubah akun mengikuti aturan pendaftaran (maksimal 50 karakter, tanpa karakter kontrol atau `& < > " '`)
- **header lebih aman**: `X-Powered-By` dihapus dari respons PHP, aset statis `router.php`, dan Apache (`.htaccess`). CSP `script-src` sengaja belum ditambahkan karena halaman masih memakai inline script; nonce/hash menjadi langkah berikutnya
- verifikasi: `bash tests/run.sh` lulus **18/18 unit JS + 370/370 pemeriksaan API**; e2e browser lulus **51/51** pada auth (8), backend (16), procedures (2), reports (6), scene (4), smoke (2), dan ui (13). Uji HTTP terisolasi memastikan skrip `tools/`/`tests/` dibalas 403, `tile.png` tetap 200, dan `X-Powered-By` tidak ada; uji manajemen pengguna memastikan username `bad<script>` ditolak 422, admin kedua bisa diturunkan/dipulihkan, dan penurunan akun sendiri tetap 409. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tidak ada koneksi PI/SMTP nyata maupun commit/push

version 15.3.0
- **langkah prosedur lintas scene**: setiap langkah kini memiliki **Scene titik langkah** sendiri, sehingga satu skenario dapat memandu peserta berpindah panorama. Detail skenario menampilkan pratinjau hotspot per scene, daftar langkah pada simulasi menampilkan nama scene dan bisa diklik untuk pindah, hotspot hanya muncul di scene langkahnya, dan scene langkah wajib berikutnya terbuka otomatis setelah langkah selesai (termasuk setelah jeda)
- **tambah langkah di tempat**: tombol **Tambah langkah** langsung menyisipkan langkah baru di bawah tanpa memuat ulang halaman dan tanpa mengembalikan posisi gulir ke atas; fokus berpindah ke judul langkah baru. Hapus/urutkan langkah serta tambah/hapus tindakan juga mempertahankan posisi gulir
- **titik langkah mengikuti scene yang dipilih**: bila scene langkah belum punya foto panorama dan titik dipilih di scene lain, langkah otomatis memakai scene tempat titik diklik beserta pitch/yaw-nya (sebelumnya titik tercatat pada scene lama)
- **mode penempatan bertahan saat pindah scene**: saat menaruh tag, temuan, tautan baru, atau titik langkah, membuka scene lain di Viewer tidak lagi menghilangkan prompt klik; mode penempatan dilanjutkan di scene baru dan item tersimpan di scene tersebut. Mode pindah penanda lama tetap ditutup saat scene berganti
- **buku panduan pengguna**: `docs/MANUAL_BOOK.md` diselaraskan dengan alur prosedur lintas scene dan penempatan yang bertahan saat pindah scene, lalu diekspor ke `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx`
- verifikasi: `node --check` bersih; e2e browser lulus **21/21** pada procedures (2), scene (4), smoke (2), dan ui (13); uji terisolasi Chrome headless memverifikasi pratinjau dua scene, tambah langkah tanpa reload dan tanpa lompat gulir, simulasi lintas scene sampai hasil tersimpan (100%), titik langkah dari scene tanpa foto, serta tag yang tersimpan di scene baru setelah pindah scene. Seluruh uji memakai salinan aplikasi + database + uploads terisolasi; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa koneksi PI/SMTP nyata maupun commit/push

version 15.4.0
- **penyaring status akun di halaman Pengguna**: daftar pilihan **Semua status / Menunggu persetujuan / Akun aktif / Akun ditolak** di samping kotak pencarian menampilkan hanya kelompok akun yang dipilih, dengan keadaan kosong yang jelas. Pencarian nama tetap berlaku di dalam kelompok, dan mengganti status mengembalikan daftar akun aktif ke halaman pertama
- **buku panduan pengguna**: `docs/MANUAL_BOOK.md` bagian Pengguna (7.9) kini menjelaskan kotak **Cari nama akun** dan daftar pilihan status, langkah **Menyaring daftar akun** (termasuk keterangan bila kelompok kosong dan pencarian yang tetap berlaku), serta label tombol yang disamakan dengan aplikasi (**Reset kata sandi**). Dokumen diekspor ulang ke `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx`
- verifikasi: `node --check` bersih; uji terisolasi Chrome headless memverifikasi keempat pilihan status, keadaan kosong tiap kelompok, gabungan pencarian + status, dan pemulihan tampilan saat kembali ke **Semua status** tanpa error konsol; DOCX hasil ekspor ulang tervalidasi 36 tabel dan 77 tautan internal tanpa tujuan hilang. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.4.1
- **urutan tab Laporan**: tab **Kelola** (khusus admin) kini berada tepat setelah **Susun laporan**, sebelum **Pustaka dokumen** dan **Riwayat**. Urutan untuk pengguna non-admin tidak berubah, dan tombol pintasan **Kelola** di dalam tab Susun tetap berfungsi
- **buku panduan pengguna**: tabel tab pada bagian Laporan disesuaikan dengan urutan baru; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang dan tervalidasi 77 tautan internal tanpa tujuan hilang
- verifikasi: `node --check` bersih; uji terisolasi Chrome headless memverifikasi urutan **Susun laporan → Kelola → Pustaka dokumen → Riwayat** pada akun admin, perpindahan isi tiap tab, dan tidak ada error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.4.2
- **dokumen laporan lebih terbaca**: statistik temuan kini tampil sebagai lima kartu berwarna (**total** biru, **terbuka** merah, **dikerjakan** kuning, **selesai** hijau, **lewat tenggat** merah tua), dan tabel **Daftar temuan** serta **Ringkasan tag** memakai garis penuh, kepala kolom berlatar abu-abu muda, baris selang-seling, serta lencana status berwarna. Perubahan ada di satu sumber `atlasBuildReportBody()`, sehingga pratinjau, cetak, PDF Library, dan lampiran email tetap identik
- **buku panduan pengguna**: bagian Laporan menjelaskan arti warna statistik dan tampilan tabel dokumen; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; uji terisolasi Chrome headless memverifikasi lima kartu statistik berwarna, kepala tabel berlatar, zebra baris, lencana status (Open/In Progress/Closed), pratinjau nyata dengan gaya baru, pemaginasi A4 tanpa error, dan tidak ada error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.4.3
- **statistik temuan selalu di atas daftar temuan**: urutan bagian di template tidak lagi bisa menaruh **Daftar temuan** mendahului **Statistik temuan**; dokumen mengurutkan ulang saat dibangun sehingga pratinjau, cetak, PDF Library, dan email tetap menampilkan statistik lebih dulu. Daftar **Isi template** di panel kiri mengikuti urutan yang sama, sedangkan urutan bagian yang tersimpan di template tidak diubah
- **margin halaman laporan simetris**: lebar halaman A4 pada pratinjau kini dihitung ulang setiap kali lebar iframe berubah (mis. saat scrollbar halaman utama muncul), sehingga seluruh halaman pas di dalam bingkai dan jarak kiri-kanan sama; dokumen juga dibuat rata tengah. Sebelumnya tepi kanan terpotong sekitar 15 px sehingga dokumen terasa bergeser ke kiri
- **buku panduan pengguna**: bagian Laporan menambahkan keterangan bahwa statistik temuan selalu di atas daftar temuan dan halaman dokumen rata tengah; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6** (termasuk BUG-28 pemaginasi A4 dan BUG-30 urutan bagian); uji terisolasi Chrome headless memverifikasi urutan statistik → daftar temuan untuk template yang tersimpan dengan daftar lebih dulu, pada pratinjau nyata dan dokumen sintetis, serta tepi kiri/kanan halaman sama (22 px pada zoom pratinjau) tanpa luapan horizontal dan tanpa error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.4.4
- **isi dokumen laporan diperbesar**: huruf judul (20 px), judul bagian (16 px), isi dan tabel (13 px / 12 px), kartu statistik (angka 26 px), serta lencana status dinaikkan ukurannya dan jarak sel tabel ditambah, sehingga isi halaman A4 terasa lebih penuh dan mudah dibaca. Tabel tetap memakai lebar penuh halaman, dan pemaginasi A4 menyesuaikan jumlah baris per halaman secara otomatis
- **buku panduan pengguna**: bagian Laporan menambahkan keterangan bahwa ukuran huruf, tabel, dan kartu statistik dibuat lebih besar agar isi halaman terisi penuh; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6** (termasuk BUG-28 halaman pratinjau/PDF identik dan BUG-30 urutan bagian); uji terisolasi Chrome headless mengukur judul 20 px, judul bagian 16 px, isi/tabel 12 px, tabel selebar isi halaman, margin kiri-kanan pratinjau tetap sama, tanpa luapan horizontal dan tanpa error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.0
- **sesi berakhir saat koneksi terputus**: `js/frontend/session-idle.js` kini memantau koneksi, bukan hanya status sesi. Bila perangkat kehilangan jaringan (`offline`), atau pemeriksaan sesi tidak terjawab dalam 8 detik, aplikasi menampilkan pemberitahuan **Koneksi terputus** yang menutup layar dan menandai sesi berakhir. Setelah koneksi kembali, aplikasi memanggil logout server (token sesi dan baris kehadiran dicabut) lalu mengarahkan ke halaman masuk dengan pesan “Sesi Anda diakhiri karena koneksi terputus.” Pengguna harus masuk lagi; tidak ada lagi jendela waktu di mana tab lama tetap tampak aktif
- **login lagi tetap wajib walau tab ditutup**: penanda sekali pakai di `localStorage` (`atlas.relogin`) membuat kunjungan berikutnya memaksa logout lebih dulu di `index.php` bila tab ditutup saat masih offline. Penanda dibersihkan di halaman masuk agar tidak terbawa ke sesi berikutnya. Tidak ada idle timeout baru; sesi hanya berakhir karena koneksi, login di perangkat lain, atau akun dihapus
- **tanpa perubahan UX lain**: pesan kegagalan jaringan sesaat (server menjawab tetapi error) tidak mengakhiri sesi, dan pengguna akun menunggu/ditolak mendapat perilaku yang sama. Alasan logout `offline` dikirim lewat parameter `reason=offline` yang hanya diterima untuk logout ber-CSRF, lalu diteruskan sebagai cookie sekali pakai seperti alasan `concurrent`
- **buku panduan pengguna**: bagian Akun dan koneksi, pesan saat Masuk, “Kenapa saya tiba-tiba keluar”, dan tabel masalah Masuk menjelaskan pemberitahuan **Koneksi terputus** serta langkah masuk kembali; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` dan `php -l` bersih; e2e `auth` + `smoke` lulus **10/10**; uji terisolasi Chrome headless dengan `Network.emulateNetworkConditions` lulus **19/19** — overlay muncul saat offline, penanda terpasang, logout server mencabut `session_token` dan `user_presence`, redirect ke halaman masuk dengan pesan koneksi terputus, masuk ulang berhasil, penjaga awal saat tab ditutup offline mencabut sesi, dan jalur polling gagal (URL `auth.php` diblokir) juga mengakhiri sesi tanpa error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.1
- **margin samping halaman laporan dipersempit**: padding kiri-kanan halaman A4 diturunkan dari 38 px (±10 mm) menjadi 24 px (±6 mm), sehingga lebar isi dokumen bertambah dari 718 px menjadi 746 px. Garis kepala dan kaki halaman ikut mengikuti batas baru, sedangkan pengukuran lebar kolom tabel saat pemaginasi A4 tetap memakai lebar isi yang sama agar tabel tidak terpotong. Perubahan hanya di CSS `atlasBuildReportHtml()`, jadi pratinjau, cetak, PDF Library, dan email tetap identik; margin kiri dan kanan tetap sama besar
- **buku panduan pengguna**: keterangan tampilan dokumen pada bagian Laporan diperbarui (batas halaman tipis ±6 mm, isi lebih lebar, halaman tetap rata tengah); `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6** (termasuk BUG-28 halaman pratinjau/PDF identik, header berulang, dan tanpa baris terpotong); uji ukur Chrome headless pada pratinjau nyata menunjukkan lebar isi 433,2 px (sebelumnya 416,9 px) dengan jarak kiri dan kanan sama 13,9 px (sebelumnya 22,1 px) pada zoom 0,5806, tabel mengikuti lebar isi, tanpa luapan horizontal dan tanpa error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.2
- **isi laporan hampir selebar kertas**: padding kiri-kanan halaman A4 diturunkan lagi dari 24 px menjadi 4 px (±1 mm), sehingga lebar isi naik dari 746 px menjadi 786 px. Garis kepala dan kaki halaman, serta pengukuran kolom tabel pada pemaginasi, ikut memakai lebar baru. Margin kiri dan kanan tetap sama, dan pratinjau, cetak, PDF, serta email tetap identik. Sisa ±1 mm dipertahankan agar garis tepi tabel tidak terpotong saat dicetak
- **buku panduan pengguna**: keterangan tampilan dokumen diperbarui (batas halaman ±1 mm, isi hampir selebar A4); `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6** (termasuk BUG-28 pemaginasi A4, header berulang, tanpa baris terpotong); uji ukur Chrome headless pada pratinjau nyata menunjukkan lebar isi 456,4 px dari halaman 461 px dengan jarak kiri dan kanan sama 2,3 px pada zoom 0,5806, tabel mengikuti lebar isi, dua halaman A4 terbentuk tanpa luapan horizontal dan tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.3
- **statistik temuan rata dengan tabel**: kartu angka pada bagian Statistik temuan sebelumnya menjorok 4 px ke dalam karena padding luar tiap sel. Padding kini hanya berada di antara kartu, sehingga tepi kiri kartu pertama dan tepi kanan kartu terakhir sejajar dengan tepi tabel di bawahnya pada pratinjau, cetak, PDF, dan email
- **warna kartu statistik**: total memakai abu-abu kebiruan `#52606b`, terbuka memakai biru `#1a5276` (warna total sebelumnya), dikerjakan tetap kuning `#b07800`, selesai tetap hijau `#1e7b4f`, dan lewat tenggat memakai merah `#b83a3a` (warna terbuka sebelumnya). Lencana status dan teks tenggat pada tabel tidak berubah
- **buku panduan pengguna**: keterangan warna kartu statistik diperbarui, ditambah catatan bahwa kartu rata dengan tabel; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6**; uji ukur Chrome headless pada pratinjau nyata menunjukkan tepi kartu 2,39–473,61 px sama dengan tepi tabel 2,39–473,95 px (selisih sub-piksel) dan warna kartu sesuai; tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.4
- **jarak dalam sel tabel laporan diperkecil**: padding sel kepala dan isi tabel laporan (Daftar temuan dan Ringkasan tag) turun dari 8×10 px menjadi 6×8 px, sehingga kolom lebih lega, baris lebih padat, dan lebih banyak temuan muat dalam satu halaman A4. Lebar kolom, warna, baris selang-seling, dan pemaginasi A4 tidak berubah; pratinjau, cetak, PDF, dan email tetap identik
- **buku panduan pengguna**: keterangan tampilan dokumen menambahkan catatan jarak dalam sel tabel yang ringkas; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6** (termasuk BUG-28 pemaginasi A4); tangkapan Chrome headless pada lebar A4 penuh menunjukkan tinggi baris turun dari 64 px menjadi 47 px dan tidak ada teks terpotong; tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.5
- **tombol pilih berkas tidak lagi terpotong**: input berkas pada formulir Temuan (Lampiran foto atau video) dan Datasheet memakai `.input.sm`/`.input` yang memaksa tinggi 32–38 px, sedangkan tombol bawaan browser butuh ±40 px sehingga bagian bawahnya terpotong. Aturan `input[type="file"].input { height: auto }` membuat tinggi mengikuti isi; pada pengukuran tinggi naik dari 32 px menjadi 50 px tanpa sisa terpotong. Input berkas tersembunyi (`class="sr"`) tidak terpengaruh
- **kolom Scene laporan cukup lebar**: kolom Scene pada Daftar temuan dinaikkan dari 13% menjadi 15% (Temuan 32% menjadi 30%) agar kode panjang seperti `scene_hsc_1306` tidak menempel pada garis kolom. Ruang teks kolom naik dari 86 px menjadi 101,75 px, sementara teks terpanjang 92,15 px; Ringkasan tag sudah 15% dan tidak berubah
- **buku panduan pengguna**: keterangan tampilan dokumen menambahkan catatan kode scene panjang tampil utuh; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: e2e `reports-audit` + `ui-audit` lulus **19/19**; tangkapan Chrome headless menunjukkan input berkas utuh (isi 48 px dalam kotak 50 px) dan kolom Scene lapang; tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.6
- **margin samping halaman laporan 16 px**: padding kiri-kanan halaman A4 naik dari 4 px menjadi 16 px (±4 mm) sehingga isi dokumen tidak menempel pada tepi kertas. Lebar isi, garis kepala dan kaki halaman, serta pengukuran kolom tabel pada pemaginasi mengikuti batas baru secara otomatis (762 px), jadi judul, tabel, dan kartu statistik tetap rata kiri-kanan dari halaman pertama sampai terakhir
- **tata letak dokumen menyesuaikan lebar isi**: seluruh bagian laporan memakai lebar persentase terhadap isi halaman, sehingga perubahan margin langsung diikuti oleh tabel, kartu statistik, dan teks tanpa posisi tetap. Pratinjau tetap menyesuaikan lebar panel, sedangkan cetak, PDF, dan lampiran email memakai dokumen yang sama; PDF tetap berformat A4
- **buku panduan pengguna**: keterangan batas kiri-kanan halaman diperbarui menjadi 16 px (sekitar 4 mm) dan catatan bahwa lebar isi menyesuaikan; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **6/6**; pengukuran Chrome headless pada lebar A4 penuh menunjukkan isi di 16–778 px (lebar 762 px), kartu statistik dan tabel rata pada tepi yang sama, garis kepala ikut 16 px, dua halaman A4 tanpa luapan; tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.5.7
- **lencana status mengikuti warna statistik**: lencana **Terbuka** pada Daftar temuan kini biru `#1a5276` dengan latar `#e9f1f7`, sama seperti kartu statistik. Dikerjakan tetap kuning `#b07800` dan Selesai tetap hijau `#1e7b4f`, sedangkan teks tenggat lewat tetap merah `#b83a3a`
- **margin file cetak 64 px**: padding kiri-kanan halaman A4 dinaikkan dari 16 px menjadi 64 px (sekitar 17 mm) supaya jarak isi ke tepi kertas sama seperti tampilan pratinjau 100% yang dijadikan acuan. Lebar isi otomatis menjadi 666 px, termasuk garis kepala dan kaki halaman; kolom tabel disesuaikan (Scene 17%, Temuan 26%, Jenis 15%, Status 14%, Tenggat 15%, PIC 13%, dan Ringkasan tag 17/41/20/22) agar `scene_hsc_1306`, lencana **Dikerjakan**, serta teks tenggat tetap utuh tanpa meluber
- **pratinjau laporan responsif**: dokumen pratinjau selalu diskalakan memenuhi lebar panelnya, tidak lagi berhenti pada 100%, sehingga proporsi halaman dan marginnya sama saat tampilan browser 100% maupun 90%. Cetak dan PDF tetap memaksa skala 1 pada halaman A4, jadi hasil cetak tidak ikut membesar
- **buku panduan pengguna**: keterangan warna lencana status dan batas kiri-kanan halaman 64 px (sekitar 17 mm) diperbarui, ditambah catatan pratinjau mengikuti lebar panel pada zoom browser berapa pun; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **7/7** (termasuk REP-09 pratinjau mengisi panel, margin 64 px, warna lencana = statistik, tanpa teks sel meluber) dan `ui-audit` lulus **13/13**; pada Chrome headless 1920 px panel 941 px menampilkan dokumen 941 px (isi 789 px dari 64 px margin) dan warna lencana Terbuka `rgb(26, 82, 118)` sama dengan kartu; tanpa error konsol aplikasi. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.6.0
- **PDF laporan berisi teks asli (vektor)**: unduhan, pustaka, dan lampiran email tidak lagi berupa tangkapan layar (`html2canvas` + JPEG) tetapi digambar langsung dari DOM yang sudah dipaginasi memakai `jsPDF`. Latar, garis tabel, dan lencana status digambar sebagai bentuk, sedangkan teks digambar per baris mengikuti pembungkusan peramban, sehingga tata letaknya sama dengan pratinjau. Teks dapat dipilih, disalin, dan dicari, tetap tajam saat diperbesar, dan berkasnya lebih ringan
- **font tertanam**: `assets/fonts/IBMPlexSans-400.ttf` dan `-600.ttf` (subset, lisensi OFL) didaftarkan ke jsPDF sebagai subset, jadi PDF tetap memakai rupa huruf aplikasi tanpa bergantung pada font perangkat pembaca
- **html2canvas tidak lagi dimuat**: pustaka 194 KB dilepas dari grup `pdf` (`lib/html2canvas.min.js` tetap ada di `lib/` tetapi tidak diunduh); pembuatan PDF laporan dan hasil prosedur hanya memakai jsPDF
- **tanpa resolusi/DPI**: karena tidak ada gambar halaman, tidak ada resolusi yang bisa dinaikkan; ketajaman tidak bergantung pada zoom dan berkas tetap ringan (laporan contoh 1 halaman 20 KB, 120 temuan 12 halaman 87 KB)
- **elipsis selektif**: teks dipotong dengan elipsis di PDF hanya bila benar-benar terpotong di peramban, sehingga judul kepala halaman dan label tabel tampil utuh
- **buku panduan pengguna**: ditambahkan keterangan bahwa PDF berisi teks asli yang bisa dipilih/dicari, tetap tajam, dan tidak punya pengaturan resolusi/DPI; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; e2e `reports-audit` lulus **7/7** (BUG-28: 0 gambar/`DCTDecode`, ≥2 `/FontFile2`, jumlah halaman PDF = halaman pratinjau) dan `ui-audit` lulus **13/13**; PDF contoh 1 halaman 20.238 byte dan laporan 120 temuan 12 halaman 86.887 byte dirender di Chrome headless: header/footer berulang ("Halaman 2 dari 12"), tabel berlanjut tanpa baris terpotong, lencana dan label tampil penuh. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.0
- **sesi berakhir saat server dinyalakan ulang**: sesi login kini terikat pada proses `php -S` yang membuatnya (PID proses, atau PID induk bila `PHP_CLI_SERVER_WORKERS` > 1). Setelah server dimatikan lalu dinyalakan lagi, cookie sesi lama tidak berlaku: request halaman kembali ke layar masuk, endpoint JSON membalas 401, sesi anonim baru dibuat dengan ID baru (anti session fixation), dan baris `user_presence` pengguna lama dibersihkan. Layar masuk menampilkan alasan “Sesi Anda diakhiri karena server dinyalakan ulang.”
- **tanpa perubahan alur lain**: sesi tetap tanpa idle timeout dan satu sesi aktif per akun tetap berlaku; alasan logout lain (`concurrent`, `offline`) tidak berubah. SAPI Apache/FPM tidak diikat karena request dapat dilayani proses berbeda-beda, sehingga sesi di sana berakhir lewat logout, penutupan browser, login di perangkat lain, atau koneksi putus
- **panduan pengguna**: tabel pesan login, daftar “Kenapa saya tiba-tiba keluar”, dan tabel pemecahan masalah menambahkan alasan server dinyalakan ulang; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `php -l` dan `bash -n` bersih; `bash tests/api.sh` lulus **377/377**, termasuk tes baru: admin masih masuk sebelum restart, cookie lama setelah `php -S` dinyalakan ulang dibalas **401**, layar masuk memuat alasan server dinyalakan ulang, login ulang 302, dan endpoint kembali 200. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.1
- **sakelar tema geser**: tombol tema di bilah atas kini berupa sakelar geser berbingkai outline (bukan tombol ikon tunggal). Ikon matahari di sisi kiri untuk tema terang dan bulan di sisi kanan untuk tema gelap; ikon yang aktif menyala (matahari kuning, bulan biru muda) dan yang tidak aktif meredup. Posisi kenop mengikuti tema aktif dan animasinya dimatikan pada `prefers-reduced-motion`
- **state awal yang konsisten**: `partials/head.php` kini menetapkan tema efektif sebelum CSS dicat — tema tersimpan pengguna, atau preferensi sistem bila belum pernah memilih — sehingga sakelar, warna halaman, dan knop tampil sesuai sejak muat pertama; `role="switch"` + `aria-checked` diperbarui setiap kali tema berganti
- **panduan pengguna**: tabel “Mengenal layar dan menu” menjelaskan sakelar tema beserta ikon matahari/bulan; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` dan `php -l` bersih; e2e `smoke` lulus **2/2**, `ui-audit` **13/13**, dan `auth` **8/8**; tangkapan layar Chrome headless pada 1440 px dan 390 px (target sentuh): posisi kenop, warna ikon, `aria-checked`, dan persistensi setelah muat ulang benar, tanpa error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.2
- **ikon outline per jenis temuan**: setiap jenis temuan kini punya ikon outline sendiri di depan namanya, mengikuti ikon aplikasi lama tetapi digambar ulang dalam gaya 16×16 stroke `currentColor` agar seragam dengan ikon aplikasi. Pemetaannya: Integritas aset = mur, Scaffolding = perancah, Kontrol akses = pagar, Bahaya keselamatan = segitiga peringatan, Lingkungan = daun, Korosi = gelas laboratorium, Bocor/tumpahan = tetes air, Kerusakan peralatan = kunci pas, Housekeeping = kilau, Izin kerja = papan klip bertanda centang, Lainnya = papan klip
- **tampil seragam di seluruh layar**: ikon dirender oleh satu helper `atlasObsTypeHtml()` di `js/atlas/utils.js`, sehingga tampil sama di daftar **Temuan**, panel detail, **Ringkasan**, daftar temuan halaman **Scene**, dan panel temuan **Viewer**; ekspor CSV dan laporan cetak tidak berubah
- **dropdown jenis berikon di formulir dan filter**: elemen `<select>` bawaan tidak bisa memuat SVG, jadi isian **Jenis** pada formulir (Temuan, Scene, dan Viewer) serta filter jenis di halaman **Temuan** kini memakai dropdown kustom `atlasIconSelectHtml()` — tombol `role="combobox"` dengan daftar `role="listbox"` yang tiap opsinya memuat ikon outline. Nilai tetap dibawa `<input type="hidden">` dengan id yang sama, sehingga simpan, snapshot/restore, dan filter tidak berubah; navigasi panah/Home/End/Enter/Esc, penutupan saat klik di luar atau gulir, dan posisi menu `fixed` yang tidak terklip panel scroll sudah diuji
- **ikon baru di registri bersama**: delapan ikon outline ditambahkan ke `partials/icons.php` dan `js/frontend/icons.js` (mur, perancah, pagar, daun, tetes air, kunci pas, kilau, izin); tiga lainnya memakai ikon yang sudah ada (peringatan, gelas laboratorium, papan klip)
- **panduan pengguna**: bagian Temuan menjelaskan bahwa setiap jenis punya ikon outline dan di layar mana saja ikon itu muncul; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` dan `php -l` bersih; e2e `smoke` lulus **2/2**, `ui-audit` **13/13**, dan `scene-layout` **4/4**; tangkapan layar Chrome headless 1440 px tema terang/gelap menunjukkan 11 dari 11 baris daftar dan panel detail memuat ikon SVG-nya, pratinjau 11 jenis pada ukuran 13/14/16 px terbaca tanpa tabrakan, 390 px tetap rapi, tanpa error konsol. Dropdown diuji pada formulir Scene, panel Viewer, dan filter Temuan: 11/11 opsi terbaca tanpa gulir (12/12 pada filter), pilih via klik dan keyboard benar, `aria-expanded`/`aria-selected` sinkron, menu `fixed` tetap di dalam viewport 390×844, dan nol error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.3
- **warna berbeda per jenis temuan**: setiap ikon jenis kini punya warna sendiri yang berasal dari keluarga warna berbeda, bukan tint/shade dari warna yang sama — biru (Integritas aset), jingga (Scaffolding), ungu (Kontrol akses), emas (Bahaya keselamatan), hijau (Lingkungan), hijau kebiruan (Korosi), biru muda (Bocor/tumpahan), merah (Kerusakan peralatan), hijau limau (Housekeeping), merah muda (Izin kerja), dan abu-abu (Lainnya)
- **token tema, bukan warna inline**: sebelas token `--obs-icon-*` ditambahkan di blok `:root` dan `html[data-theme="dark"]` (`css/style.css`); elemen `.obs-type` membawa `data-obs-icon` dan CSS memilih warnanya, sehingga warna ikut berganti otomatis saat tema berganti tanpa render ulang. Nilai tema gelap memakai versi lebih terang agar kontras di permukaan gelap
- **seragam di semua tampilan**: karena warna dipasang pada `.obs-type`, warna ikut muncul di daftar Temuan, panel detail, Ringkasan, halaman Scene, Viewer, serta tombol dan menu dropdown **Jenis** pada formulir dan filter; teks label tetap memakai warna teks biasa agar keterbacaan tidak berubah
- **panduan pengguna**: bagian Temuan menyebut warna tiap jenis; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; 11 warna unik terukur dari `getComputedStyle` di tema terang dan gelap pada daftar, detail, dan menu filter; e2e `smoke` **2/2**, `ui-audit` **13/13**, dan `scene-layout` **4/4**; nol error konsol; tangkapan layar 1440 px tema terang/gelap diperiksa. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.4
- **warna status lebih terang di Laporan**: seluruh palet angka ringkasan dan lencana status diganti ke versi lebih terang, dipimpin biru **terbuka** `#2563eb` (dari `#1a5276`): **dikerjakan** `#d97706` (dari `#b07800`), **selesai** `#16a34a` (dari `#1e7b4f`), **lewat tenggat** `#dc2626` (dari `#b83a3a`), dan **total** `#64748b` (dari `#52606b`). Teks lewat tenggat di kolom Tenggat ikut memakai `#dc2626`
- **satu sumber warna**: `TONE` dan kartu statistik di `js/atlas/reports-page.js` memakai nilai yang sama, sehingga pratinjau, cetak, PDF, dan email tetap identik
- **panduan pengguna**: bagian Laporan menjelaskan warna ringkasan yang lebih cerah; `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- verifikasi: `node --check` bersih; warna terukur `rgb(37, 99, 235)`, `rgb(217, 119, 6)`, dan `rgb(22, 163, 74)` pada kartu statistik dan lencana status di pratinjau; e2e `reports-audit` lulus; nol error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.7.5
- **Tautan scene terbuka langsung tanpa error**: peta dependensi pemuat malas di `js/atlas/bridge.js` untuk rute `tautan` kini memuat `js/atlas/horizon.js` sebelum `js/atlas/links-page.js`. Sebelumnya grafik horizon belum tersedia bila halaman dibuka langsung atau dimuat ulang, sehingga muncul pesan “atlasHorizon is not defined”; halaman hanya tampil normal setelah mampir ke Scene/Viewer/Prosedur yang lebih dulu memuat `horizon.js`
- **tombol Coba lagi ikut pulih**: tombol pada kotak galat memanggil ulang render rute, tetapi modul halaman sudah di-cache pemuat malas sehingga dependensi yang hilang tidak pernah dimuat. Dengan urutan dependensi yang benar, render rute normal dan retry kembali berfungsi seperti biasa (alur retry router tidak diubah)
- verifikasi: `node --check` bersih; uji terisolasi: muat langsung `#tautan`, muat ulang penuh, dan skenario render gagal lalu **Coba lagi** memulihkan halaman — 3/3 lulus; e2e `smoke` **2/2** dan `ui-audit` **13/13** (termasuk uji retry kegagalan muat Scene); nol error konsol. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.8.1
- **buku panduan ditulis ulang per peran**: `docs/MANUAL_BOOK.md` kini hanya empat bagian — **Pengantar**, **Penjelasan**, **Tutorial**, dan **Bantuan dan Penanganan Masalah** — dengan tutorial langkah demi langkah memakai label tombol yang sama seperti aplikasi. Tiga buku mandiri dihasilkan ulang: **Admin 19 halaman**, **Kontributor 16**, **Pengunjung 13**. Versi manual naik ke **4.1**
- **buku universal**: edisi baru `docs/MANUAL_UNIVERSAL.md` + `docs/Buku_Panduan_Universal_ATLAS_3SIXTY.docx` (20 halaman) memuat seluruh materi Admin, Kontributor, dan Pengunjung dalam satu buku. Edisi gabungan lama `Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` dan cadangan Admin lama dihapus
- **prasyarat bernomor**: setiap tutorial (17 bagian) diawali **Prasyarat** yang menunjuk nomor bab/subbab, misalnya Viewer 360 memerlukan scene dan panorama dari bagian pembuatan scene, sedangkan pembuatan tag memerlukan scene lebih dulu. Rujukan ditulis sebagai token `{{ref:...}}` di master lalu diterjemahkan ke nomor yang benar untuk setiap buku; bila bagian itu hanya ada di buku lain, teks prasyarat mengarahkan ke buku Admin/Kontributor
- **daftar isi bertaut**: setiap buku diawali halaman **Daftar Isi** berisi seluruh bab dan subbab; tautan internalnya langsung menuju bagian yang dituju (Admin 38 tautan, Kontributor 34, Pengunjung 31, Universal 40) dan diverifikasi tanpa tujuan hilang
- **istilah seragam**: kata “galat” diganti “error” di seluruh isi manual, termasuk judul **4.3 Arti kode error** dan pesan bantuan yang meminta kode error
- **tutorial khusus Pengunjung**: bagian **Membaca nilai proses di panel tag** (nilai PI, keterangan basi, datasheet, tombol **Coba lagi**) dan **Membuka dokumen laporan yang tersimpan** (tab **Pustaka dokumen**, **Cari dokumen**, **Unduh**, serta tab **Riwayat**)
- **verifikasi**: keempat DOCX dibangun ulang dengan `python-docx`; penomoran bab/heading ditulis ulang otomatis, semua rujukan prasyarat berhasil diterjemahkan, tanpa tautan internal yang hilang dan tanpa penanda `role`/`book`/`{{ref:...}}` tersisa; jumlah halaman diukur lewat Word COM. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.8.0
- **setiap pesan galat punya kode**: `errorCodes.php` menjadi registri tunggal kode berformat **E-###** yang dikelompokkan per modul — E-0xx browser/jaringan, E-1xx sesi dan akses, E-2xx galat umum, E-3xx Scene, E-4xx Tautan, E-5xx Tag dan nilai PI, E-6xx Temuan, E-7xx Laporan, E-8xx Prosedur, E-9xx Pengguna dan Pengaturan. Setiap payload JSON berstatus `error` kini membawa field `code`; kode dipilih dari pesan persis, awalan pesan dinamis, akhiran “tidak ditemukan”, lalu cadangan per modul (`E-399`, `E-499`, `E-599`, `E-699`, `E-799`, `E-899`, `E-999`, `E-998`, `E-299`)
- **satu titik injeksi**: `httpRespond`, `httpRespondRows`, dan `jsonError` di `httpResponse.php` menyisipkan kode otomatis; respons yang ditulis langsung (`configFormController.php`, `deleteScene.php`, `getScenes.php`, `databaseConnection.php`, `sessionBootstrap.php`, `auth.php`) juga dibungkus `atlasWithErrorCode()`. Pesan flash layar masuk (`username/akses ditolak`, kata sandi lemah, akun terkunci) dan alasan logout (`E-104`, `E-105`, `E-115`) memakai kode yang sama
- **kode per titik PI**: nilai proses yang gagal dibaca tidak menggagalkan seluruh batch; setiap titik membawa kode sendiri — `E-509` balasan tidak valid, `E-510` kualitas data buruk, `E-511` batch/per titik gagal, `E-102` tag tidak diizinkan, dan `E-908` PI belum dikonfigurasi
- **tampil seragam di UI**: helper `atlasErrText`, `atlasErrCode`, dan `atlasItemErr` di `js/atlas/utils.js` menambahkan “(Kode E-###)” pada toast, kotak galat Ringkasan/Temuan, panel detail, formulir Scene/Tag/Viewer, halaman Pengguna, Prosedur, Laporan, pesan PI di Viewer/Tag, serta layar masuk. Kegagalan sisi klien memakai kode sendiri: `E-001` koneksi, `E-002` balasan rusak, `E-003` sesi formulir, `E-004` halaman gagal dimuat, `E-005` modul halaman, `E-006` pemrosesan di browser, `E-007` panorama, `E-008` berkas/PDF, dan `E-009` alamat endpoint
- **panduan pengguna**: bagian **12.10 Kode galat dan artinya** ditambahkan berisi tabel kelompok kode dan rincian arti/tindakan; tabel pemecahan masalah 5.8, 5.9, dan 12.1–12.8 kini menyebut kode yang relevan, dan contoh pesan bantuan meminta kode galat. `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` diekspor ulang
- **manual dipisah per peran**: `docs/MANUAL_BOOK.md` tetap menjadi master, lalu `python docs/tools/build_manual_books.py` menghasilkan tiga buku mandiri — `docs/MANUAL_ADMIN.md` + `docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx`, `docs/MANUAL_KONTRIBUTOR.md` + `docs/Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx`, dan `docs/MANUAL_PENGGUNJUNG.md` + `docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx` — sementara edisi lengkap `docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx` tetap tersedia. Penanda `<!-- role:... -->` dan `<!-- book:... -->` di master menentukan isi setiap buku; bagian yang tidak relevan dibuang, bab kosong dihapus, nomor bab/heading disusun ulang, daftar isi dibangun ulang, dan tautan internal ditulis ulang otomatis (buku Pengunjung kehilangan bab alur kerja, buku Admin memuat seluruh bab Kontributor)
- **manual diringkas agar mudah dibaca**: isi `docs/MANUAL_BOOK.md` dipadatkan dari 13.711 menjadi 10.638 kata (bab Fitur 4.755 → 3.084 kata) tanpa mengubah nomor/judul bab maupun penanda peran dan buku — tabel form digabung, paragraf panjang dipecah, dan FAQ dijawab satu kalimat; versi manual naik ke **3.0**
- **tabel kode galat disaring per peran**: 12.10 dipecah menjadi kelompok browser/sesi, nilai proses, scene–tautan–tag, temuan, laporan, prosedur, dan pengguna–pengaturan. Buku Pengunjung memuat 69 kode yang relevan, Kontributor 96, dan Admin serta edisi lengkap tetap 107; `E-908` dipindah ke kelompok nilai proses karena muncul di Viewer semua peran. Perkiraan panjang: Pengunjung ±15 halaman A4, Kontributor ±19, Admin ±22. Sekaligus dibetulkan urutan pemrosesan generator: tautan daftar isi sekarang ditulis setelah penomoran ulang bab, sehingga daftar isi buku Pengunjung — yang nomor babnya bergeser — kembali bertaut
- verifikasi: `php -l` dan `node --check` bersih; unit test utilitas **23/23** (termasuk lima kasus baru untuk `atlasErrText`/`atlasErrCode`/`atlasItemErr`/`atlasRequire`); `bash tests/api.sh` **377/377**; e2e `smoke` **2/2**, `auth` **8/8**, `ui-audit` **13/13**, `scene-layout` **4/4**, `reports-audit` **7/7**, `procedures-audit` **2/2**; uji kode di browser terisolasi memastikan layar masuk menampilkan **E-108** dan respons Scene/Tag/Temuan/PI membawa kode modul yang benar; keempat DOCX diperiksa ulang — A4, tautan internal **84/80/68/84** tanpa tautan rusak, tanpa penanda sisa, tanpa bookmark ganda. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.9.0
- **log aktivitas khusus admin**: tabel baru `activity_log` (skema database naik ke versi 5) mencatat waktu UTC, kategori, tindakan, tingkat, pengguna/peran, IP, perangkat, sasaran, ringkasan, dan detail JSON. Penulisan dipusatkan di `activityLog.php` dan bersifat best-effort, sehingga kegagalan mencatat log tidak membatalkan aksi utama. Kata sandi, token, CSRF, cookie, dan header otorisasi dibuang otomatis dari detail; nilai kata sandi tidak pernah disimpan
- **cakupan pencatatan**: masuk berhasil, percobaan masuk gagal, akun diblokir sementara, keluar (`manual`/`offline`), sesi diakhiri karena login di perangkat lain, pendaftaran akun, tambah/ubah/reset/hapus akun, scene, tautan scene (termasuk simpan massal), tag, temuan (termasuk perubahan status dan simpan massal), laporan (susun, hapus, email, dokumen, PDF, cetak, unduhan tautan email), prosedur (skenario, mulai/selesai simulasi, hapus), serta pengaturan PI dan email. Penghapusan, perubahan peran/status, reset kata sandi, dan percobaan masuk gagal diberi tingkat **Peringatan**
- **halaman Log aktivitas**: rute baru `#log` di kelompok menu **Admin**. Menampilkan statistik 24 jam, pencarian, filter **Kategori** dan **Tingkat**, rentang tanggal **Dari**/**Sampai**, **Atur ulang**, detail yang dapat dibuka per baris, dan pager. **Ekspor CSV** mengikuti filter aktif, memakai BOM UTF-8, dan melindungi sel dari formula injection. Server membalas 401 untuk tamu, 403 untuk non-admin, dan 405 untuk selain GET; tidak ada endpoint hapus/ubah sehingga catatan audit tidak dapat dihapus dari aplikasi
- **kode error**: `Hanya admin yang dapat melihat log aktivitas.` dipetakan ke **E-102**, filter/tanggal log yang tidak valid ke **E-912**, dan `activityLogController.php` masuk kelompok modul **pengguna** (E-9xx)
- **menu samping bisa digulir sendiri**: tambahan menu admin membuat isi sidebar melebihi tinggi layar 1024×600 sehingga roda gulir sempat menggeser seluruh halaman. Area navigasi kini menggulir di dalam sidebar (`flex: 1 1 auto`, `min-height: 0`), sementara nama pengguna dan tombol **Keluar** tetap di bawah
- **panduan pengguna**: Tutorial **3.16 Membaca log aktivitas** ditambahkan (fungsi, kategori, tingkat, filter, detail, ekspor CSV, sifat hanya-baca), tabel peran dan daftar halaman admin diperbarui, serta **E-9xx** dan **E-912** dijelaskan. Versi manual naik ke **4.2**; keempat buku dibangun ulang — Admin 20 halaman, Kontributor 16, Pengunjung 13, Universal 20
- verifikasi: `php -l` dan `node --check` bersih; `bash tests/run.sh` lulus **23/23 unit JS + 412/412 pemeriksaan API**, termasuk bagian baru log aktivitas (hak akses 401/403, filter kategori/cari/tanggal, paginasi, CSV, penolakan POST/DELETE, dan penyaringan password/token pada detail); e2e lulus **54/54**, termasuk `activity-log` (admin melihat tabel, filter kategori, keadaan kosong, detail, dan penyaringan rute non-admin) serta `scene-layout` 1024×600 setelah perbaikan sidebar; keempat DOCX diperiksa ulang tanpa tautan internal yang hilang. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.9.1
- **sesi tidak lagi berakhir palsu**: polling `auth.php?action=session_check` sempat tertahan lock sesi PHP selama request berat (baca PI 30 dtk, email SMTP 20 dtk, unggah media/panorama/datasheet), lalu melewati batas 8 dtk dan memaksa logout. Lima controller yang memproses lama kini memanggil `session_write_close()` setelah pemeriksaan hak akses (`piController.php`, `observationController.php`, `reportController.php`, `configFormController.php`, `tagController.php`), sehingga tab lain tetap mendapat jawaban sesi selagi unggahan berjalan
- **toleransi di browser**: `js/frontend/session-idle.js` mengakhiri sesi seketika hanya bila perangkat benar-benar offline. Bila jaringan menyala tetapi permintaan gagal/timeout, sesi baru diakhiri setelah **3 polling gagal berturut-turut**; satu jeda sesaat tidak lagi melempar pengguna ke halaman masuk
- **nilai PI lebih dari 100 tag**: `js/atlas/viewer.js` memecah pembacaan menjadi batch 100 titik, mengikuti batas server, lalu menggabungkan hasilnya. Scene besar kini menampilkan nilai seluruh tag, bukan berhenti pada 100 pertama
- **catatan pengujian PI**: integrasi PI tetap berstatus **masih diuji** karena kondisi server PI milik client belum dipastikan. Pembacaan nilai dan **Uji koneksi** sudah berfungsi, tetapi nama titik, autentikasi, dan jaringan server perlu dikonfirmasi di lokasi sebelum dipakai untuk keputusan operasional
- **koreksi manual (4.3)**: bagian **3.1** menjelaskan pendaftaran lewat tab **Minta akses** (kolom **Nama pengguna**, **Kata sandi**, **Ulangi kata sandi**, tombol **Kirim permintaan**, dan persetujuan Admin). Label tutorial diselaraskan dengan layar: **Semua area**/**Semua scene**/**Semua jenis**, placeholder **Cari judul, ID, scene, atau PIC**, **Simpan status**, **Cari nama atau folder**, dan nomor langkah di panel kanan. **3.16** kini menyebut **Ekspor CSV** berisi maksimal 10.000 catatan, waktu daftar memakai waktu setempat sedangkan **Detail** dan CSV memakai UTC, serta pilihan **Kritis** yang belum terpakai. **4.1** dan **4.3** membedakan pesan server ber-kode **E-###** dari pesan validasi formulir tanpa kode, dan **E-511** (permintaan PI ditolak/gagal) ditambahkan. Catatan bahwa fitur PI masih diuji ada di tutorial Pengunjung, bagian tag Kontributor, dan pengaturan Admin
- **panduan pengguna**: versi aplikasi **15.9.1**, tanggal **17 November 2026**, versi manual **4.3**; keempat buku dibangun ulang — Admin 20 halaman, Kontributor 16, Pengunjung 13, Universal 21
- verifikasi: `php -l` dan `node --check` bersih; unit JS **23/23**, `bash tests/api.sh` **412/412**; e2e **54/54**; keempat DOCX dibangun ulang tanpa tautan internal yang hilang (39/34/31/41 tautan). Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 15.10.0
- **folder uji dan alat bantu tertutup dari HTTP**: `router.php` dan `.htaccess` kini menolak seluruh isi `tests/` dan `tools/`, bukan hanya skrip berekstensi. Sebelumnya `tests/fixtures/demo-data.json` dapat diunduh (200) dan memuat 11 akun contoh beserta kata sandi; kini semuanya dibalas **403**. Satu pengecualian disengaja: `tests/fixtures/tile.png` tetap **200** karena dipakai uji browser e2e. Probe HTTP terisolasi memastikan demo-data, README pengujian, dan `tools/audit_uploads.php` ditolak, sedangkan `css/style.css` tetap 200
- **nilai PI di Editor Tag melewati 100 tag**: `js/atlas/tags-page.js` memecah pembacaan menjadi batch 100 titik seperti Viewer. Sebelumnya daftar tag besar mengirim satu permintaan yang ditolak server (422, **E-910**) sehingga seluruh pratinjau PI di Editor Tag kosong
- **tata letak responsif untuk komputer, laptop, tablet, dan ponsel**: lapisan `css/atlas-shell.css` melengkapi bingkai dengan penyesuaian per halaman. Di **≤1099 px** daftar+detail (Temuan, Tag, Tautan, Prosedur), pengaturan, dan kartu Ringkasan menjadi satu kolom; panorama Viewer dan panel detailnya ditumpuk agar panorama tidak menyempit; Laporan menyusun ulang menjadi template → kirim/simpan → pratinjau. Di **≤900 px** kepala halaman, toolbar, tab, dan pager membungkus atau bergulir sendiri; di **≤760 px** formulir menjadi satu kolom dan dialog EXIF bergulir. Di **≤640 px** menu samping menjadi drawer dengan latar gelap yang dapat diketuk untuk menutup, kartu KPI dua kolom, tombol edit di atas panorama menjadi satu baris yang digeser, judul dan pemilih scene ditumpuk, serta tabel lebar digeser ke samping. Scene Editor tetap mempertahankan daftar dan form bergulir terpisah pada 1024×600
- **panduan pengguna**: bagian **2.4** menjelaskan tampilan ATLAS di komputer/laptop, tablet, dan ponsel (menu ikon, drawer, panorama di atas detail, formulir satu kolom, tabel digeser). Versi aplikasi **15.10.0**, versi manual **4.4**; keempat buku dibangun ulang — Admin 20 halaman, Kontributor 16, Pengunjung 13, Universal 21, tanpa tautan internal yang hilang (39/34/31/41 tautan)
- verifikasi: `php -l` dan `node --check` bersih; unit JS **23/23**, `bash tests/api.sh` **412/412**; e2e **54/54** termasuk `scene-layout` 1440×700 dan 1024×600; tangkapan layar terisolasi pada 360×800, 390×844, 768×1024, 844×390, 1024×768, dan 1366×768 tanpa error konsol, termasuk layar Masuk, akun menunggu, drawer beserta latar gelapnya, serta seluruh halaman pada ukuran layar tersebut. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.0.0
- **koneksi MySQL/MariaDB tanpa mengganti framework**: aplikasi tetap PHP native, memakai `pdo_mysql` dengan konfigurasi XAMPP lokal `127.0.0.1:3306`, database `atlas_3sixty`, user `root`, password kosong. Lima variabel `ATLAS_DB_*` tersedia untuk deployment lain; produksi wajib memakai akun khusus dengan password. SQLite asli dipertahankan sebagai arsip, tidak lagi menjadi database runtime dan tidak disinkronkan dari MySQL
- **query dan transaksi disesuaikan**: upsert MySQL, fungsi waktu UTC, metadata skema, agregasi lampiran, dan parameter pencarian terpisah. Native prepared statements tetap aktif; aturan pembandingan username ditempatkan pada kolom agar MariaDB tidak menganggap parameter sebagai data biner. UPDATE tanpa perubahan tetap menghitung baris yang ditemukan. Perubahan run prosedur dan pembersihan referensi snippet pada template memakai penguncian baris
- **pemulihan presisi dump awal**: setelah persetujuan dan backup `database/bak/mysql_before_nav_precision_20261117_092211.sql`, kolom sudut tujuan tautan diperlebar menjadi DOUBLE dan 697 nilai pitch + 707 nilai yaw dipulihkan dari SQLite baca-saja, hanya bila nilai/identitas masih cocok dengan hasil impor lama. Dump diperbaiki dan impor ulang pada database uji memastikan 2.136 baris, 697 pitch pecahan, serta 707 yaw pecahan. Database aktif tidak diimpor ulang
- **koreksi skema tambahan disiapkan, belum diterapkan ke database aktif**: `database/schema_mysql.sql` dan dump terbaru menyimpan hitungan salah urutan sebagai INT, kunci metadata hingga 768 karakter, dan ID prosedur/laporan case-sensitive. `database/migrate_mysql_compatibility.sql` menyediakan perubahan untuk hasil impor awal; penerapan live menunggu persetujuan dan backup baru. Skrip sudah diuji dua kali pada database terisolasi tanpa mengubah data tujuh tabel
- **pengujian terisolasi dan panduan**: harness membuat database acak `atlas_test_<32 digit hex>` dengan bukti kepemilikan sebelum mengizinkan reset/hapus; salinan aplikasi, unggahan, dan laporan terpisah dari data asli. README instalasi/backup diperbarui, versi aplikasi pada seluruh manual menjadi **16.0.0** (versi manual tetap **4.4**). Empat DOCX diverifikasi dengan 39/34/31/41 tautan internal tanpa tujuan hilang; buku Admin terbaru memakai akhiran `_baru.docx` karena berkas lama terbuka di Word. Integrasi PI tetap dalam tahap pengujian, belum diverifikasi pada server client
- **verifikasi akhir**: lint PHP/Bash/Node bersih; **23/23 unit JS**, **412/412 API**, dan **60/60 e2e browser/backend** lulus pada database MySQL uji dengan skema terbaru. Enam regresi MySQL mencakup native prepare/UTC/UPDATE tanpa perubahan, sudut pecahan, agregasi lampiran panjang, ID case-sensitive, 128 kesalahan urutan, serta metadata dokumen panjang. Pemeriksaan baca-saja pada database aktif memastikan PDO MySQL, MariaDB 10.4.32, 20 tabel, dan zona waktu UTC; database MySQL yang tidak tersedia ditolak tanpa fallback SQLite. SQLite/unggahan/laporan asli tidak diubah oleh pengujian; tanpa commit/push

version 16.1.0
- **empat halaman diperbarui setempat**: Tautan scene, Scene, Laporan, dan Prosedur tidak lagi menjalankan refresh rute untuk pemilihan data, pencarian, pergantian tab, atau perubahan data. Bingkai halaman, kontrol pencarian, dan bagian yang tidak berkaitan dipertahankan; refresh eksplisit dan penjaga navigasi tetap bekerja seperti sebelumnya
- **Tautan dan Scene**: pilihan memakai cache lokal, penghapusan memperbarui daftar/detail terkait, dan penyimpanan Scene menerima baris tersimpan dari server tanpa mengambil ulang seluruh dataset. Form Scene, peta, posisi gulir, serta ketikan baru selama penyimpanan tetap ada. Perubahan tag/temuan/tautan di Scene hanya memuat ulang jenis data tersebut; hasil panorama/EXIF lama tidak menimpa pilihan baru. Pada ponsel, konten panel tidak membuat halaman melebar dan tabel entitas tetap bisa digeser di dalam panel
- **Laporan**: pergantian template mempertahankan kontrol judul/penerima dan elemen pratinjau; pergantian tab hanya mengganti panel isi. Editor Kelola, filter, dan daftar dokumen/riwayat diperbarui terpisah. Simpan/unggah/hapus hanya mengambil daftar terkait, termasuk template setelah penghapusan bagian; penanganan submit ganda, izin peran, dan isi cetak/PDF/email tetap dipertahankan
- **Prosedur**: pilihan skenario, pencarian, serta filter peserta memakai data yang sudah dimuat. Editor memakai cache scene/pengguna dan kembali ke daftar dengan filter/posisi gulir semula. Simpan/hapus hanya menyegarkan skenario atau run terkait; snapshot arsip, pemilihan titik Viewer, dan penjaga simulasi tetap bekerja
- **panduan**: manual aplikasi **16.1.0**, versi manual **4.5**, menjelaskan pembaruan setempat di bagian **2.4**. Empat DOCX dibangun ulang dan diperiksa versi/isinya serta 39/34/31/41 tautan internal tanpa tujuan hilang; Admin terbaru tetap memakai `_baru.docx` tanpa menimpa buku lama yang terbuka di Word
- **verifikasi**: lint JavaScript/PHP dan pemeriksaan whitespace bersih; **23/23 unit JS**, **412/412 API**, serta **79/79 e2e** pada suite lengkap lulus. Setelah koreksi overflow ponsel, seluruh **10/10 uji Scene** dijalankan ulang, termasuk satu regresi baru sehingga total suite kini **80 uji**. Empat halaman juga diperiksa di browser 1440×900, 1024×600, dan 390×844; uji Scene mencakup 360 px serta tabel entitas yang tetap bisa digeser. Pengujian memakai salinan aplikasi/database MySQL terisolasi, tanpa mengubah database/unggahan aktif atau melakukan commit/push

version 16.1.1
- **penanda kolom wajib**: formulir Scene, Tautan scene, Tag peralatan, Temuan, Laporan, Prosedur, serta Pengaturan (PI Historian dan Email laporan) kini menampilkan bintang merah `*` pada setiap kolom yang wajib. Penanda memakai kelas bersama `.req` dengan warna `--negative` sehingga menyesuaikan tema terang (`#c4242a`) dan gelap (`#ef6b6f`); atribut `aria-required` ditambahkan agar pembaca layar tetap mengenali kolom wajib. Judul scene dan Port SMTP tidak ditandai karena opsional; bintang kata sandi hanya muncul bila belum ada kata sandi tersimpan
- **panduan**: versi aplikasi **16.1.1**, versi manual **4.6**, tanggal **17 November 2026**; bagian **1.5** menjelaskan arti bintang merah, dan tutorial **3.7**, **3.8**, **3.9**, **3.10**, **3.11**, **3.13**, serta **3.15** menandai setiap kolom wajib. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa bookmark duplikat maupun tautan internal hilang (39/34/31/41 tautan); buku Admin terbaru memakai `_baru.docx` karena berkas lama masih terbuka di Word
- **verifikasi**: `node --check` bersih untuk lima berkas JS yang diubah; pemeriksaan browser terisolasi membuka setiap formulir di atas dan memastikan seluruh penanda tampil dengan warna negatif tema aktif, tanpa error konsol. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000 beserta database dan unggahan asli tidak disentuh, tanpa commit/push

version 16.1.2
- **berkas unggahan tidak lagi publik**: panorama, lampiran temuan, dan datasheet kini dilayani `serveUpload.php` lewat sesi yang sudah disetujui. Tamu menerima **404**, path traversal dan ekstensi yang tidak diizinkan **403**, sedangkan pengguna yang masuk menerima file dengan tipe konten yang benar, `ETag`, `Cache-Control: private`, dan dukungan **Range** sehingga video tetap bisa dilompati. `router.php` dan `.htaccess` meneruskan `/uploads/...` ke endpoint ini
- **pengerasan unggahan, sesi, dan konfigurasi**: deteksi MIME gagal-tertutup di `uploadMaintenance.php`; kata sandi PI/SMTP dapat dikelola lewat `ATLAS_PI_PASSWORD`/`ATLAS_SMTP_PASSWORD` sehingga tidak dapat diubah dari UI; permintaan PI dibatasi ke HTTP/HTTPS; CSP ditambah `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, dan `form-action 'self'`; HSTS aktif di belakang proxy tepercaya (`ATLAS_TRUST_PROXY=1`) atau `ATLAS_FORCE_HTTPS`; nama berkas panorama kini acak; `scenes.scene_id` unik dengan pesan duplikat yang jelas; tautan file dari server hanya menerima path relatif
- **performa backend**: daftar temuan mengagregasi lampiran satu kali (foto terbaru, jumlah, dan daftar path) alih-alih tiga subquery per baris; penghapusan scene/tag dan pembersihan orphan memindai referensi sekali (`uploadDeleteUnreferencedMany`) sehingga tidak lagi O(n²); kuota unggahan dihitung sekali per request dan ditambah sesuai file yang diterima; daftar run prosedur memilih kolom eksplisit tanpa `action_log` dan dibatasi 500 baris; `getAccounts.php` memakai satu `LEFT JOIN` ke `user_presence`; daftar tabel Ringkasan diambil sekali dari `information_schema`; log aktivitas memakai total statistik saat tanpa filter; indeks baru `idx_proc_runs_created` dan `idx_proc_runs_user_created` tersedia di `database/schema_mysql.sql` serta `database/migrate_proc_runs_index.sql` (terapkan saat database aktif siap)
- **performa frontend**: modul halaman dimuat paralel dengan urutan eksekusi tetap (`el.async = false`); pencarian Temuan/Tag memakai debounce 200 ms; Ringkasan menggabungkan permintaan hitungan navigasi yang datang beruntun; respons halaman yang sudah diganti tidak lagi melukis hasil lama
- **UI ponsel**: tinggi bingkai mengikuti `100dvh` dan seluruh padding memakai `env(safe-area-inset-*)`, sehingga bilah status, notch, serta tombol navigasi gesture maupun fisik tidak menutup isi; drawer, toast, dialog EXIF, dan lightbox ikut menghindari area aman. Tabel yang bisa digeser ke samping memakai `overscroll-behavior-x: contain` tanpa mengunci sumbu tegak, jadi menggeser di atas tabel tetap menggulir halaman
- **panduan**: versi aplikasi **16.1.2**, versi manual **4.7**, tanggal **17 November 2026**; bagian **2.4** menjelaskan area aman dan gulir di ponsel, dan **3.15** menjelaskan kata sandi yang dikelola variabel lingkungan server. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan); buku Admin terbaru memakai `_baru.docx` karena berkas lama masih terbuka di Word
- **verifikasi**: `php -l` bersih untuk 14 berkas PHP dan `node --check` bersih untuk lima berkas JS; e2e terisolasi lulus **80/80** (`smoke`, `backend-audit`, `activity-log`, `procedures-audit`, `auth`, `reports-audit`, `scene-layout`, `ui-audit`). Pemeriksaan HTTP terisolasi memastikan `/uploads/...` dibalas **404** untuk tamu, **403** untuk traversal/skrip, **200** untuk admin dengan tipe `image/jpeg`, dan **206** untuk permintaan Range. Pemeriksaan ponsel 390×844 dengan inset 47 px/34 px menunjukkan bingkai berhenti di 810 px dan geseran tegak di atas tabel menggulir halaman (0 → 299 px). Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.3
- **filter tanggal Log aktivitas seragam dengan filter lain**: isian **Dari** dan **Sampai** di toolbar kini memakai tinggi 32 px, garis tepi `--control`, sudut `--radius-control`, latar `--surface`, dan ukuran huruf yang sama dengan kotak pencarian serta pilihan **Kategori**/**Tingkat**. Sebelumnya aturan global `input[type="date"]` memaksa tinggi minimum 44 px pada tema gelap dan garis tepi biru `--border-strong`, sehingga kotak tanggal tampak lebih tinggi dan berbeda warna. Ikon kalender dibuat sedikit redup dan menjadi jelas saat disentuh/diarahkan. Perubahan hanya pada `css/atlas-pages.css`; tata letak, alur filter, dan perilaku **Atur ulang** tidak berubah
- **metadata skema database aktif diperiksa baca-saja**: MariaDB **10.4.32**, 929 scene, 4 run prosedur, tanpa ID scene ganda. `nav_links.target_pitch`/`target_yaw` sudah **DOUBLE** sehingga bagian terkait `database/migrate_mysql_compatibility.sql` tidak perlu dijalankan lagi. Sebaliknya, migrasi berikut benar-benar **belum** diterapkan pada database aktif: `settings.key` masih `varchar(191)` `utf8mb4_unicode_ci` (diharapkan 768 dan `utf8mb4_bin`), ID `procedures`, `procedure_runs`, `rp_groups`, `rp_snippets`, `rp_templates` beserta `scenario_id` masih `utf8mb4_unicode_ci` (diharapkan `utf8mb4_bin`), `procedure_runs.out_of_order` masih `tinyint(1)` (diharapkan **INT**), `scenes` belum memiliki `ux_scenes_scene_id` (`database/migrate_scene_id_unique.sql`), dan `procedure_runs` belum memiliki indeks `created_at` (`database/migrate_proc_runs_index.sql`). Penerapan ke database aktif tetap menunggu persetujuan dan cadangan baru; tidak ada perubahan data yang dilakukan
- **panduan**: versi aplikasi **16.1.3**, versi manual **4.8**, tanggal **17 November 2026**; bagian **3.16** menjelaskan isian tanggal **Dari**/**Sampai** tampil sebagai kotak berikon kalender yang seragam dengan kotak pencarian dan pilihan di sebelahnya. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan); berkas Admin kini dapat ditulis langsung sehingga `_baru.docx` yang lama tidak dipakai lagi
- **verifikasi**: pengukuran browser terisolasi 1440×900 di halaman Log aktivitas menunjukkan kotak pencarian, pilihan, dan kedua isian tanggal semuanya setinggi **32 px**, garis tepi `rgb(61, 64, 67)`, sudut **0**, latar `rgb(22, 23, 24)`, dengan huruf 14 px; lebar tanggal 138 px dan toolbar tidak meluap. Tidak ada error konsol. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.4
- **tombol panorama tidak lagi tertutup pita kompas**: tombol perbesar, perkecil, dan layar penuh di Viewer kini menjadi anak `.pano-foot` dan diposisikan `bottom: calc(100% + 4px)`, sehingga jaraknya dihitung dari tinggi pita horizon yang sebenarnya (44 px plus legenda dan padding). Sebelumnya posisi tetap `bottom: 82px` pada layar ≤1099 px sementara pita dapat setinggi 88–104 px, sehingga tombol layar penuh terpotong separuh oleh latar pita. Penyesuaian `left` untuk layar sempit tetap dipertahankan; tampilan, ikon, dan perilaku tombol tidak berubah
- **panduan**: versi aplikasi **16.1.4**, versi manual **4.9**, tanggal **17 November 2026**; bagian **3.2** menjelaskan ketiga tombol berada di kiri bawah panorama tepat di atas pita horizon dan tidak tertutup pita, baik di komputer maupun ponsel. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan)
- **verifikasi**: pemeriksaan browser terisolasi pada 1440×900 dan 390×844 mengukur jarak 4 px antara dasar tombol dan puncak pita; seluruh tombol 32×32 px lolos uji `elementFromPoint` (tidak tertutup elemen lain) dan berada di dalam area panorama. Tangkapan layar kedua ukuran memastikan ketiga tombol tampil utuh. Tidak ada error konsol; uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.5
- **kolom kata sandi di layar Masuk disamakan dengan nama pengguna**: aturan global `input[type="password"]` membuat kolom sandi setinggi 44 px, bergaris `--border-strong` (biru), bersudut 6 px, dan berpadding vertikal 10 px, sedangkan kolom teks 38 px, bergaris `--control`, bersudut 0, dan tanpa padding vertikal. Aturan khusus `.auth-form .pwd .input` kini menetapkan 38 px (`min-height: 0`), padding `0 72px 0 12px`, garis `--control`, dan `--radius-control`; keadaan hover dan fokus juga disamakan, termasuk cincin fokus. Berlaku untuk kolom sandi di tab **Masuk**, serta **Kata sandi** dan **Ulangi kata sandi** di tab **Minta akses**. Tombol **Tampilkan** tetap berada di dalam kolom dan berfungsi seperti sebelumnya
- **panduan**: versi aplikasi **16.1.5**, versi manual **4.10**, tanggal **17 November 2026**; bagian **3.1** menjelaskan kedua kolom tampil dengan bentuk yang sama dan tombol **Tampilkan** memperlihatkan isi kata sandi. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan)
- **verifikasi**: pengukuran browser terisolasi pada 560×560 dan 390×844 — halaman Masuk serta formulir Minta akses — menunjukkan tinggi 38 px, padding atas/bawah 0, padding kiri 12 px, garis `rgb(61, 64, 67)`, dan sudut 0 yang sama untuk semua kolom; keadaan fokus juga identik (garis terang, outline 2 px, dan cincin fokus biru). Tombol **Tampilkan** mengubah tipe kolom menjadi teks lalu kembali ke `password` tanpa mengubah tinggi. Suite `auth` lulus **8/8**. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.6
- **tampilan ponsel memakai skala sekitar 67 persen**: `partials/head.php` kini mengenali ponsel dari *user agent* (`iPhone`, `iPod`, `Android ... Mobile`, `Windows Phone`, `IEMobile`, `Opera Mini`) dan mengirim `width=615,viewport-fit=cover`; tablet, iPad, dan komputer tetap memakai `width=device-width,initial-scale=1,viewport-fit=cover`. Browser ponsel mengecilkan kanvas 615 px agar pas dengan lebar layar, sehingga Galaxy A53 (412 px) tampil pada skala ±0,67 dan tata letak tetap memakai mode ponsel (≤640 px). Isi terasa lebih lega, kartu Ringkasan kembali dua kolom lebar, dan tabel lebih sedikit digeser. Ponsel 360 px tampil ±0,585 dan ponsel 430 px ±0,699; mencubit layar tetap dapat memperbesar. Tidak ada perubahan CSS, JS, atau alur aplikasi
- **panduan**: versi aplikasi **16.1.6**, versi manual **4.11**, tanggal **17 November 2026**; bagian **2.4** menjelaskan skala tampilan ponsel, perbedaan skala pada ponsel kecil/besar, dan bahwa komputer serta tablet tetap 100 persen. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan)
- **verifikasi**: emulasi Chrome Android (SM-A536B) lewat CDP menunjukkan `clientWidth` 615 dan `visualViewport.scale` 0,670 pada layar 412×915, 0,585 pada 360×800, dan 0,699 pada 430×932; desktop 1440×900 tetap 1440/1. Sebelas rute (Ringkasan, Viewer, Temuan, Tag, Tautan, Scene, Laporan, Prosedur, Pengguna, Log, Pengaturan) diperiksa pada tata letak 615 px: `documentElement.scrollWidth` selalu 615 tanpa gulir mendatar halaman dan tanpa error konsol; elemen yang melewati tepi hanyalah ubin peta dan hotspot panorama yang memang terpotong wadahnya. Drawer ponsel membuka/menutup dengan latar gelap, tombol zoom dan layar penuh berjarak 4 px di atas pita horizon serta lolos `elementFromPoint`, dan dialog konfirmasi muat penuh (440×144). Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.7
- **halaman tidak lagi macet saat digulir di atas daftar Pustaka dokumen**: `css/atlas-shell.css` mengganti `overscroll-behavior-x: contain` pada panel daftar (`.page-table`, `.tabs`, `.viewer-edit`, `.rp-scroll`) menjadi `auto` pada kedua sumbu. `contain` membuat Chromium mengunci gestur roda yang membawa delta mendatar sekecil apa pun — touchpad hampir selalu mengirim delta seperti itu — ke panel yang menahan sumbu mendatar, sehingga delta tegak ikut dibuang dan halaman tidak bergerak selama penunjuk berada di atas daftar. Penahanan navigasi geser mendatar (kembali ke halaman sebelumnya) dipindahkan ke `html { overscroll-behavior-x: none; }`, dan aturan tinggi panel pada layar ≤1099 px tidak berubah
- **panduan**: versi aplikasi **16.1.7**, versi manual **4.12**, tanggal **17 November 2026**; bagian **2.4** menjelaskan roda mouse atau touchpad menggulir halaman termasuk saat penunjuk berada di atas daftar atau tabel, sedangkan tabel lebar tetap dapat digeser mendatar. Empat DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31/41 tautan)
- **verifikasi**: instance uji terisolasi dengan 40 dokumen Pustaka diukur lewat CDP. Pada 1600×900, roda berdelta `dx=2, dy=100` di atas `.rp-docs` menggulir halaman **0 → 400 px** (sebelum perbaikan tetap 0 px), dan roda tegak murni juga **0 → 400 px**; pada 500×900 gulir tegak tetap **0 → 400 px**. Saat tabel benar-benar melebar di 500 px, geseran miring menggerakkan tabel ke ujung mendatarnya (8 px) dan halaman tidak bergulir, sesuai perilaku standar tabel yang memang dapat digeser. Tampilan, alur, dan gulir mendatar tabel tidak berubah. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.9
- **penanda temuan di Viewer 360 mengikuti jenis dan warna status**: hotspot temuan pada panorama kini memakai ikon jenis temuan di dalam lambang putih, dengan titik status biru untuk **Terbuka**, cincin kuning untuk **Dikerjakan**, dan hijau untuk **Selesai**; daftar **Temuan di scene ini** juga menampilkan ikon jenis di depan judul. Warna status dipusatkan pada token `--status-open` (**#2563eb** pada tema terang, **#60a5fa** pada tema gelap) sehingga chip status di Ringkasan, Temuan, Scene, riwayat status, dan Viewer seragam; cincin **Dikerjakan** tetap `--chart-1` dan **Selesai** tetap `--positive`. Donut **Temuan per status** di Ringkasan memakai biru yang sama, sedangkan lencana akun **Menunggu persetujuan** memakai kelas `s-menunggu` agar tetap kuning. Legenda pita panorama menampilkan bentuk lambang baru; tanda temuan pada **pita horizon** Viewer, Scene, dan Tautan kini berbentuk belah ketupat berwarna status (**Terbuka** biru, **Dikerjakan** kuning)
- **panduan**: versi aplikasi **16.1.9**, versi manual **4.14**, tanggal **18 November 2026**; bagian **3.2** dan **3.4** menjelaskan ikon jenis pada penanda/daftar temuan, warna status biru/kuning/hijau, serta warna tanda temuan pada pita horizon. Tiga DOCX dibangun ulang dan diverifikasi A4 tanpa tautan internal hilang (39/34/31 tautan)
- **verifikasi**: instance uji terisolasi pada 1440×900 memastikan hotspot scene CDU-01 (Terbuka) bertitik `rgb(37, 99, 235)` dan scene T-22 (Dikerjakan) bercincin `rgb(176, 120, 0)` dengan ikon jenis terpasang; chip daftar **Terbuka** biru, **Dikerjakan** kuning berongga, dan **Selesai** hijau pada tema terang maupun gelap; halaman akun menunggu tetap bertitik kuning. Pita horizon Viewer menampilkan belah ketupat `rgb(96, 165, 250)` untuk scene CDU-01 (**Terbuka**) dan `rgb(224, 169, 47)` untuk scene TK-02 (**Dikerjakan**) pada latar gelap, sedangkan pita halaman Scene memakai `rgb(37, 99, 235)` dan `rgb(176, 120, 0)`. Tidak ada error konsol. Suite **23/23 unit JS**, **412/412 API**, dan **80/80 e2e** lulus pada pemeriksaan penanda/daftar temuan; setelah penyesuaian pita horizon, **27/27 e2e** (smoke 2, scene-layout 10, ui-audit 15) dan **22/22 e2e** (procedures-audit 7, ui-audit 15) diuji ulang dan lulus. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.8
- **migrasi skema terakhir diterapkan ke database aktif**: `database/migrate_scene_id_unique.sql` menambahkan `ux_scenes_scene_id` setelah pemeriksaan ulang menunjukkan **0 scene_id duplikat** dari 929 scene, dan `database/migrate_proc_runs_index.sql` menambahkan `idx_proc_runs_created` serta `idx_proc_runs_user_created` pada `procedure_runs` (4 baris). Keduanya diverifikasi lewat `information_schema.STATISTICS`; database sudah dicadangkan lebih dulu oleh pengguna dan aplikasi live tetap merespons **200**
- **buku panduan kini tiga peran**: `docs/tools/build_manual_books.py` tidak lagi menghasilkan edisi Universal; `docs/MANUAL_UNIVERSAL.md` dan `docs/Buku_Panduan_Universal_ATLAS_3SIXTY.docx` dihapus, dan README tidak lagi menautkan berkas Universal maupun `..._baru.docx` yang sudah tidak ada. Tiga buku (Admin, Kontributor, Pengunjung) dibangun ulang dengan versi aplikasi **16.1.8**, versi manual **4.13**, tanggal **18 November 2026**, dan tautan internal **39/34/31** tanpa tujuan hilang
- **verifikasi**: suite terisolasi pada 18 November 2026 lulus **23/23 unit JS**, **412/412 API**, dan **80/80 e2e** (auth 8, smoke 2, scene-layout 10, ui-audit 15, backend-audit 22, reports-audit 14, procedures-audit 7, activity-log 2); ketiga DOCX diperiksa A4 (`11906×16838`) dan memuat versi 16.1.8/4.13. Database live hanya diubah oleh dua migrasi yang diminta; unggahan asli tidak disentuh; tanpa commit/push

version 16.1.10
- **kompatibilitas PI dengan aplikasi lama**: pencarian WebId kini memakai `/points?path=` lebih dulu dengan `rawurlencode` (sama seperti `pi-integration.js` lama, termasuk spasi sebagai `%20`), lalu `/points/findbypath` sebagai cadangan. Penguraian `/batch` menerima format resmi `Items[]` maupun format lama `{req_0:{Status,Content}}`, termasuk varian `Status`/`Content` di dalam `Response`. Bila negosiasi autentikasi berakhir **401**, permintaan diulang sekali dengan header Basic langsung seperti aplikasi lama; percobaan pertama tetap menawarkan Basic/NTLM/Negotiate. Dengan begitu alamat `.../piwebapi`, akun domain, interval 60 detik, dan sertifikat PI buatan sendiri dapat memakai nilai yang sama dengan `pi-config.json` lama; tidak perlu proxy CORS karena server ATLAS yang menghubungi PI
- **yang sengaja tetap berbeda**: kata sandi tidak pernah disimpan di browser atau `localStorage`, tag non-admin dibatasi pada `tags.pi_tag`, nilai `Good=false` tetap menjadi galat **E-510** (aplikasi lama menampilkannya seolah normal), dan server ATLAS/NAS harus bisa menjangkau host PI. Bila server PI memakai Windows Integrated Auth murni, curl di server tetap memerlukan dukungan GSSAPI/NTLM
- **panduan**: versi aplikasi **16.1.10**, versi manual **4.15**, tanggal **19 November 2026**; bagian **3.15** menambahkan catatan bahwa alamat dan akun PI aplikasi lama dapat dipakai apa adanya tanpa proxy CORS. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: `php -l piController.php` bersih dan **23/23 unit JS** lulus; uji koneksi PI/SMTP tidak dijalankan sesuai batasan, sehingga kompatibilitas ini belum dibuktikan terhadap server PI produksi. Tidak ada perubahan UI, aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.11
- **ketahanan integrasi PI**: `piController.php` memberi setiap permintaan batch/uji batas waktu total **25 detik**, sehingga cache WebId dingin atau server PI lambat tidak membuat satu request menggantung. Timeout dilaporkan sebagai **E-909**. Respons **404/410** pada nilai membuang WebId cache milik titik itu agar dibuat ulang pada siklus berikutnya, dan kegagalan autentikasi/jaringan pada `/batch` tidak lagi diulang satu per satu untuk setiap tag (mencegah badai request). Redirect HTTP(S) diikuti maksimal tiga kali tanpa meneruskan kredensial ke host lain
- **validasi alamat PI**: Base URL harus lengkap `http://` atau `https://` dan tidak boleh memuat nama pengguna/kata sandi di dalam URL; keduanya ditolak **E-908** sebelum disimpan. Detail teknis server PI hanya terlihat oleh Admin; pengguna lain menerima pesan **Nilai PI tidak tersedia. Hubungi administrator.**
- **nilai PI di Viewer dan Tag tidak perlu muat ulang**: pembacaan memakai timer berantai (permintaan berikutnya baru dijadwalkan setelah yang sebelumnya selesai) dan pengaturan dibaca ulang tiap siklus, sehingga perubahan interval/ambang dari **Pengaturan** langsung berlaku. Bila pembaruan gagal, nilai terakhir tetap tampil dengan keterangan **gagal diperbarui** dan tombol **Coba lagi**. Halaman **Tag** memperbarui hanya sel nilai PI, sehingga suntingan kuning yang belum disimpan dan fokus pencarian tidak hilang
- **digital state dan indeks**: nilai digital bernama **Error**/sejenisnya kini disimpan sebagai `state` dan tidak lagi dianggap galat; status tetap `Good`. Indeks `idx_tags_pi_tag` ditambahkan pada `tags.pi_tag` (awalan 191 karakter) beserta `database/migrate_pi_index.sql` untuk database yang sudah berjalan
- **panduan**: versi aplikasi **16.1.11**, versi manual **4.16**, tanggal **19 November 2026**; bagian **3.15** menjelaskan validasi alamat, pembaruan otomatis di Viewer/Tag, tombol **Coba lagi**, dan kode **E-909**. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: mock PI Web API lokal pada instance terisolasi lulus **25/25** pemeriksaan — batch `Items`, nilai numerik/satuan, digital state **Error**, `Good=false` → **E-510**, titik tak dikenal → **E-511**, pembuangan cache WebId 404 lalu resolusi ulang, kegagalan batch tanpa fallback per tag, sanitasi pesan non-admin, allow-list **E-102**, serta pembaruan otomatis badge/panel Viewer dan sel Tag tanpa kehilangan suntingan/fokus. Suite penuh lulus **23/23 unit JS**, **415/415 API**, dan **80/80 e2e**. Uji terhadap server PI produksi tetap belum dilakukan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.1.12
- **istilah expired**: label tag **Batas basi PI (menit)** menjadi **Batas expired PI (menit)** pada formulir dan kepala kolom CSV; di **Pengaturan**, **Nilai dianggap basi setelah** menjadi **Nilai dianggap expired setelah**. Lencana PI yang melewati ambang kini bertuliskan **· expired**. Nama field API tidak berubah
- **header log aktivitas tidak lagi tembus**: `thead` tabel di kartu **Log aktivitas** menempel di tepi atas kartu (tanpa jarak padding 16 px) dan memakai latar `--surface` plus garis bawah 1 px, sehingga baris data tidak terlihat menembus header saat digulir. Kartu `.page-table` lain tetap memakai padding semula
- **kolom kata sandi seragam dengan kolom lain**: aturan global `input[type="password"]` di `style.css` (tinggi 44 px, sudut 6 px, garis biru) dikalahkan lewat `.input[type="password"]` di `css/atlas-pages.css`, sehingga kini tinggi **38 px**, sudut `--radius-control`, garis `--control`, dan cincin fokus `--text` seperti field teks. Berlaku untuk kata sandi PI, kata sandi SMTP, dan kolom sandi lain
- **tombol unggah Pustaka dokumen**: tombol kini berisi ikon unggah diikuti teks **Unggah Berkas**, tingginya **38 px** sejajar dengan kolom **Folder** dan tombol pencarian, serta mengikuti warna tema terang/gelap lewat `.btn.primary`. Ikon memakai kunci `upload` pada peta ikon runtime
- **halaman Scene**: tombol foto pada scene baru bertuliskan **Unggah Foto 360** (sebelumnya **Pilih foto 360**), begitu pula teks pratinjau dan pesan galat; pada scene lama tombol tetap **Ganti foto**
- **daftar Temuan di scene ini rata**: status dan judul temuan pada panel kanan Viewer kini sejajar tengah dengan tinggi baris yang sama; sebelumnya teks status bergeser karena titik status `inline-flex` tidak punya garis dasar teks
- **panduan**: versi aplikasi **16.1.12**, versi manual **4.17**, tanggal **19 November 2026**; bagian **3.2** menjelaskan gambar kecil foto/video temuan dan penampil besarnya, bagian **3.6**, **3.8**, **3.11**, dan **3.15** memakai label serta istilah baru. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: instance uji terisolasi memastikan kolom sandi **38 px** dan bentuknya sama dengan field teks lain pada tema terang dan gelap; tombol **Unggah Berkas** **38 px**, tepi bawahnya sejajar kolom Folder, ikon unggah tampil di kedua tema; header log tetap legap pada posisi gulir 1 px dan `elementFromPoint` di tepi kartu mengembalikan elemen header; label **Unggah Foto 360** tampil pada scene baru; daftar **Temuan di scene ini** sejajar dan tombol **Lihat media** tidak lagi muncul. Tidak ada error konsol. Suite **23/23 unit JS**, **415/415 API**, dan **80/80 e2e** lulus. Uji PI/SMTP tidak dijalankan; aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.2.0
- **panel detail di atas tabel pada ponsel**: di halaman **Temuan** dan **Tautan scene**, panel detail yang biasanya di kanan kini tampil **di atas** tabel pada layar ≤760 px, sehingga Anda tidak perlu menggulir melewati daftar panjang untuk membaca detail yang dipilih. Di tablet dan desktop susunan tetap dua kolom
- **panel laporan ikut bergulir**: pada halaman **Laporan** tab **Susun laporan** di desktop, panel kiri (**Template**, **Isi template**) dan panel kanan (**Kirim dan simpan**) kini menempel dan ikut turun saat dokumen pratinjau yang panjang digulir, sehingga tombol **Kirim email**, **Simpan ke pustaka**, **Unduh PDF**, dan **Cetak** tetap terlihat. Pada layar ≤1279 px panel tetap ditumpuk seperti sebelumnya
- **urutan Pengguna di ponsel**: tabel **Yang bisa dilakukan tiap peran** dipindahkan ke **atas** antrean **Menunggu persetujuan** pada layar ≤760 px
- **pilihan scene di Tag peralatan dan Tautan scene**: kedua halaman kini punya dropdown scene di samping filter area, sama seperti halaman **Temuan**. Pilihan scene mengikuti area yang dipilih. Di **Tag peralatan** dropdown menyaring tabel tag; di **Tautan scene** dropdown menyaring daftar sekaligus membuka detail scene yang dipilih
- **placeholder tag**: kolom **Pabrikan** dan **Model** di **Tag peralatan** menampilkan tulisan abu-abu **Pabrikan** dan **Model** saat masih kosong
- **panduan**: versi aplikasi **16.2.0**, versi manual **4.18**, tanggal **19 November 2026**; bagian **3.4** (Temuan), **3.6** (Tag), **3.7** (Tautan), **3.9** (Laporan), dan **3.14** (Pengguna) memuat perilaku baru. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: instance uji terisolasi pada 412×915 memastikan detail Temuan (`top` 382) dan Tautan (357) berada di atas tabel (1154 dan 793), panel peran Pengguna (325) di atas antrean (748), dropdown scene memfilter dan memilih baris pada **Tautan scene**, serta dropdown scene dan placeholder **Pabrikan**/**Model** tampil pada **Tag peralatan**. Pada 1440×900 dengan dokumen panjang, gulir 400 px membuat panel kiri dan kanan menempel 24 px di bawah tepi atas lembar. Tidak ada error konsol. Suite **23/23 unit JS**, **415/415 API**, dan **80/80 e2e** lulus. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.3.0
- **riwayat status dan daftar temuan bergulir sendiri**: panel **Riwayat status** di detail **Temuan** dan daftar **Temuan di scene ini** di **Viewer 360°** kini menampilkan lima baris sekaligus (tinggi 160 px untuk riwayat dan 154 px untuk daftar Viewer). Bila datanya lebih, daftar bergulir sendiri tanpa memanjangkan panel atau mendorong peta **Posisi di area**. Judul temuan yang panjang dipotong satu baris dengan elipsis dan tetap terbaca lengkap saat temuan dipilih
- **daftar tautan per scene bergulir sendiri**: di detail **Tautan scene**, tabel **Keluar dari scene ini** dan **Masuk ke scene ini** menampilkan lima baris sekaligus (tinggi 276 px termasuk kepala tabel), lalu bergulir sendiri dengan kepala tabel tetap terlihat
- **seluruh data tag bisa disunting dari tabel**: tabel **Tag peralatan** tetap ringkas dengan sunting cepat **Keterangan**, **Pabrikan**, dan **Model**, ditambah tombol panah di samping nomor tag yang membuka baris **Semua data**. Baris itu memuat semua isian yang bisa disunting: nomor tag, ikon, Equipment ID, tanggal pasang, spesifikasi, lokasi, titik PI, satuan PI, nama variabel PI, batas expired PI, dan tautan. Semua perubahan tetap masuk antrean **Simpan semua** dan ditandai kuning. Di ponsel isian **Semua data** tersusun satu kolom selebar layar
- **pencarian tag lebih luas**: pencarian di **Tag peralatan** kini juga mencocokkan Equipment ID, spesifikasi, lokasi, titik PI, dan nama variabel PI
- **nama pengguna di sidebar tidak menimpa tombol Keluar**: nama akun dan peran kembali tersusun dua baris di footer sidebar. Sebelumnya aturan `.who` milik tabel **Pengguna** dan **Log aktivitas** ikut berlaku di sidebar sehingga keduanya berjajar mendatar dan menabrak tombol **Keluar**; kini nama panjang dipotong elipsis dan tombol tetap utuh di kanan
- **panel detail Temuan bisa digulir kembali**: pembungkus panel detail kini menjadi satu-satunya area gulir, sehingga roda mouse menggeser panel meski kursor berada di atas lampiran atau **Riwayat status**. Sebelumnya elemen detail di dalam pembungkus tidak bisa bergulir sendiri tetapi menahan gestur, akibatnya panel tidak bergerak sama sekali. Daftar riwayat dan tabel tautan yang sudah mencapai ujungnya kini meneruskan gulir ke panel induk
- **panduan**: versi aplikasi **16.3.0**, versi manual **4.19**, tanggal **19 November 2026**; bagian **3.2** (Viewer), **3.4** (Temuan), **3.6** (Tag), dan **3.7** (Tautan) menjelaskan perilaku baru, termasuk panel detail yang bergulir sendiri dan meneruskan gulir setelah daftar di dalamnya mencapai ujung. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: pada instance uji terisolasi, riwayat **Temuan** berhenti di 160 px dan bergulir (8 baris, tinggi isi 416 px), tabel tautan berhenti di 276 px (8 baris, 420 px), dan daftar Viewer berhenti di 154 px (8 baris, 250 px). Tabel **Tag peralatan** kembali tujuh kolom tanpa gulir mendatar pada lebar desktop, 21 baris memiliki akordeon **Semua data** dengan 11 isian, sunting isian akordeon menyalakan **Simpan semua**, dan **Buang perubahan** mematikannya. Pada 412×915 akordeon tersusun satu kolom dan panel detail Temuan tetap di atas tabel. Roda mouse di atas lampiran menggeser panel detail Temuan ke batas gulir 138 px dan riwayat yang sudah di ujung meneruskan gulir ke panel; panel detail **Tautan scene** ikut bergulir (720 px). Footer sidebar menampilkan nama dan peran dua baris tanpa menabrak tombol **Keluar** (nama 105 px, tombol 35 px di kanannya, tanpa gulir mendatar). Tidak ada error konsol. Suite **23/23 unit JS**, **415/415 API**, dan **80/80 e2e** lulus. Aplikasi live, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 16.4.0
- **menu akun titik tiga di sidebar**: tombol **Keluar** diganti tombol titik tiga (**⋮**) di samping nama dan peran. Menu yang terbuka berisi **Pengaturan akun** dan **Keluar**; menu tertutup saat halaman dipilih, saat area lain diklik, atau saat **Escape** ditekan. Di tablet menu terbuka ke samping deretan ikon; di ponsel terbuka ke atas di dalam laci menu
- **halaman Pengaturan akun untuk semua peran**: nama pengguna bisa diganti (langsung tersinkron ke sidebar dan untuk masuk), foto profil bisa diunggah (JPG/PNG/WEBP maksimal 2 MB, disajikan lewat jalur unggah yang aman dan ikut pembersihan orphan) atau dihapus, dan info peran serta tanggal bergabung ditampilkan. Halaman dibuka dari menu akun tanpa tautan tersendiri di navigasi
- **ganti kata sandi bertahap**: tombol **Ubah kata sandi** meminta **Kata sandi sekarang** lebih dulu; setelah cocok barulah dua kolom **Kata sandi baru** dan **Ulangi kata sandi baru** muncul. Penyimpanan memverifikasi ulang sandi sekarang dan menerapkan kebijakan sandi yang sama dengan pendaftaran. Sesi di perangkat ini tetap aktif; hanya sesi lain yang tidak terpengaruh karena token sesi tidak diubah
- **lupa kata sandi di layar masuk**: tautan **Lupa kata sandi?** mengubah layar masuk menjadi formulir satu kolom **Nama pengguna**. Tombol **Minta reset password** selalu menjawab dengan pesan yang sama (tanpa membocorkan akun terdaftar) dan menampilkan **Permintaan sudah dikirim, mohon hubungi admin untuk mempercepat proses.** Permintaan berulang dalam 10 menit digabung menjadi satu baris dan tidak menambah log
- **antrean reset di halaman Pengguna**: bagian **Permintaan reset kata sandi** tampil paling atas untuk admin, memuat akun peminta dan waktunya. Admin dapat **Reset kata sandi** (membuat sandi sementara dan mencabut sesi lama akun itu) atau **Tandai selesai**. Kode error baru E-913–E-918 menjelaskan kegagalan verifikasi sandi, konfirmasi, nama pengguna, foto profil, dan permintaan yang sudah ditangani
- **skema database**: migrasi `database/migrate_account_profile.sql` menambah kolom `users.avatar` dan tabel `password_reset_requests` (satu permintaan terbuka per akun). Migrasi aditif ini sudah diterapkan ke database live tanpa mengubah data yang ada
- **panduan**: versi aplikasi **16.4.0**, versi manual **4.20**, tanggal **19 November 2026**; bagian **2.2**, **2.3**, **2.4**, **3.1**, **3.14**, dan **4.3** menjelaskan menu akun, pengaturan profil, alur lupa kata sandi, antrean admin, serta kode E-913–E-918. Tiga DOCX dibangun ulang dan diverifikasi A4 (`11906×16838`) dengan tautan internal **39/34/31** tanpa tujuan hilang; folder dokumentasi saudara disinkronkan
- **verifikasi**: suite **23/23 unit JS**, **503/503 API**, dan **85/85 e2e** lulus. E2E mencakup menu titik tiga, halaman Pengaturan akun untuk admin dan pengunjung, perubahan nama yang langsung tampil di sidebar, alur sandi salah → konfirmasi → dua kolom sandi baru → login dengan sandi baru, pesan lupa kata sandi, dan penanganan antrean oleh admin. API mencakup verifikasi/ganti sandi, nama duplikat/terlarang, unggah-ganti-hapus foto, deduplikasi permintaan reset, serta reset admin yang mencabut sesi. Uji PI/SMTP nyata tidak dijalankan; aplikasi live, database, dan unggahan asli tidak dihentikan; tanpa commit/push

version 16.4.1
- **umpan balik kirim email laporan**: tombol **Kirim email** di tab **Susun laporan** kini menampilkan **Laporan sudah terkirim** saat pengiriman berhasil, atau **Laporan gagal terkirim** disertai alasan dari server dan kode galatnya (mis. **E-709** untuk kegagalan SMTP) saat pengiriman gagal. Teks email uji di **Pengaturan** tidak berubah karena memakai jalur pengiriman yang sama di server
- **panduan**: versi aplikasi **16.4.1**, versi manual **4.21**, tanggal **20 November 2026**; bagian **3.10** (Kirim laporan lewat email) menjelaskan kedua teks umpan balik, dan baris **E-709** pada tabel kode galat diselaraskan. Tiga DOCX dibangun ulang; folder dokumentasi saudara disinkronkan
- **verifikasi**: `node --check` bersih, unit JS **23/23**, API **503/503**, dan e2e `reports-audit` **14/14** lulus. E2E mencakup teks **Laporan sudah terkirim** pada pengiriman berhasil dan **Laporan gagal terkirim. Email gagal dikirim: … (Kode E-709)** pada kegagalan yang dimock, sekaligus memastikan server tetap satu-satunya penulis log email (tanpa GET/log kedua). Uji ini berjalan setelah database MySQL lokal diperbaiki dari kegagalan pemulihan Aria. SMTP nyata sudah diuji pengguna dengan dua akun Gmail; tidak ada perubahan PHP. Aplikasi live dan unggahan asli tidak dihentikan; tanpa commit/push

version 17.0.0
- **antarmuka berbahasa Inggris**: seluruh teks yang dilihat pengguna kini berbahasa Inggris (ganti total, tanpa sakelar bahasa): menu dan judul halaman, tombol, label formulir, dialog konfirmasi, toast, pesan galat dan sukses dari server, layar masuk dan halaman tunggu akun, isi laporan/PDF/email, header CSV, serta PDF hasil simulasi. Atribut `<html lang="en">`, tanggal `17 Nov 2026`, angka `1,234.5`, arah mata angin N/E/S/W
- **glosarium**: Ringkasan → Dashboard, Temuan → Observations, Tag peralatan → Equipment tags, Tautan scene → Scene links, Laporan → Reports, Prosedur → Procedures, Pengguna → Users, Log aktivitas → Activity log, Pengaturan → Settings, Masuk/Minta akses/Keluar → Sign in/Request access/Sign out, Kontributor/Pengunjung → Contributor/Visitor, Terbuka/Dikerjakan/Selesai → Open/In progress/Closed. Pesan sukses memakai pola "{Entity} added/updated/deleted successfully." dengan jamak yang benar ("(1 row)" / "(2 rows)") lewat `atlasPlural()` di JS (`utils.js`) dan PHP (`httpResponse.php`). Nama berkas unduhan kini `equipment-tags.csv`, `observations-YYYYMMDD.csv`, dan `activity-log-*.csv`
- **kode galat tetap sama**: semua kunci `errorCodes.php` diterjemahkan bersama pesannya, sehingga setiap pesan mempertahankan kode `E-###`-nya. Penjaga baru `tests/fixtures/error_code_inventory.php` membandingkan kode 348 pesan server dengan baseline (`error-codes-baseline.json`, ditulis dari kode sebelum diterjemahkan); pesan sukses tidak dijaga
- **penjaga teks Indonesia**: `tests/js/english-ui.test.js` memindai literal string JS/PHP dan teks partial, lalu gagal bila menemukan kata penanda bahasa Indonesia (pengecualian di `tests/fixtures/english-ui-allow.txt`). Kedua penjaga kini dijalankan `tests/run.sh`
- **yang tetap bahasa Indonesia**: rute hash (`#temuan`, `#tag`, …), id, kelas CSS, nilai `data-*`, nilai database (termasuk nilai `entity` log aktivitas yang kini dipetakan ke label Inggris di halaman log), komentar kode, changelog ini, dan buku panduan. **Buku panduan belum diterjemahkan**, jadi nama tombol di panduan berbeda dengan layar; kode galatnya tetap cocok. Data lama di database (ringkasan log, judul temuan, nama template) tampil apa adanya
- **perbaikan CSP layar masuk**: tab **Sign in / Request access** dan tombol **Show** kata sandi sebelumnya diblokir CSP (onclick inline dan `<script>` tanpa nonce). Kini memakai `data-href` / `data-toggle-pwd` dengan delegasi di `bridge.js`, dan skrip inline diberi nonce
- **tabel laporan**: teks "N days overdue" di kolom Due boleh membungkus agar tidak meluber di PDF
- **verifikasi**: unit JS **29/29** (termasuk format tanggal, angka, tenggat relatif, dan `atlasPlural`), pemindai teks **0 temuan**, inventaris kode galat **348/348 identik**, API **505 lulus / 2 gagal**, e2e **76/86**. Dua kegagalan API (`Kode log non-admin` E-999≠E-102 dan `POST ke log ditolak` 400≠405) dan **9** kegagalan e2e yang menunggu `AtlasViewer.loaded` (panorama gagal dimuat: "blob … could not be accessed", E-007) sudah ada di kode sebelum perubahan ini; dibuktikan dengan menjalankan salinan `HEAD` yang belum diubah. Satu kegagalan e2e lain (BUG-28, jsPDF gagal dimuat saat suite penuh) lulus saat dijalankan sendiri. Aplikasi live, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 17.1.0
- **kartu modern di seluruh aplikasi**: garis tepi kartu (`--card-edge`) diganti bayangan lembut dua lapis lewat token baru `--shadow-card`, dan sudut kartu menjadi 12 px (`--radius-card`). Berlaku untuk Reports (panel kiri/kanan, kartu Manage), Observations, Equipment tags, Scene links, Scene, Users, Settings, Account settings, Procedures, dan kartu KPI Dashboard (garis warna di atasnya dipertahankan). Panel di dalam kartu halaman (`.page-table > .panel`, mis. Account settings) dibuat datar agar bayangan tidak menumpuk
- **kontrol dan chip 6 px**: `--radius-control` dan `--radius-chip` dari 0 menjadi 6 px, sehingga tombol, input, dan pil serasi dengan kartu. Tetap siku: lembar utama (`--radius-sheet`), panorama viewer, pelat nomor tag, dan penanda legenda grafik; setiap aturan `border-radius: 0` yang dipertahankan di `css/atlas-pages.css` kini diberi komentar alasannya. Cincin `:focus-visible` tidak lagi memaksa sudut siku
- **mode gelap**: bayangan hampir tak terlihat di latar gelap, jadi `--shadow-card` gelap memakai cincin 1 px `--card-edge` di dalam bayangan (bukan `border`). Token baru ada di ketiga blok token (`:root`, `prefers-color-scheme: dark`, `[data-theme="dark"]`)
- **tab segmented**: `.tabs` (Reports, Observations, layar Sign in / Request access) kini wadah abu membulat dengan tab aktif berupa tombol permukaan (`--shadow-tab`), menggantikan garis bawah. Di layar ≤640 px wadah selebar layar; di atas itu selebar isi, dan di ≤900 px wadah bergulir mendatar bila tab tidak muat. Cincin fokus tab digambar di dalam tombol agar tidak terpotong area gulir
- **aksen petrol**: satu warna aksen `#0e6f7a` (gelap `#4db6c1`) lewat enam token `--accent*` untuk menu sidebar aktif, tab aktif, template dan scene terpilih, tombol utama, fokus input dan keyboard, serta tautan. Kontras dihitung ≥ 4.5:1 di kedua tema. Prinsip lama "warna hanya untuk data dan status" diganti "satu aksen untuk interaksi; warna lain tetap untuk data dan status". Tidak berubah: `--primary` (toast dan penanda langkah prosedur), warna status dan pil, kuning pelat tag, warna grafik, toggle hijau
- **fokus input seragam**: `.input`, `.select`, kolom cari (`.filter input`), kolom sandi, `.cell-edit`, `.iselect-btn`, dan `.log-date .input` memakai tepi aksen + halo `--accent-pale`, menggantikan biru `--brand`/`--focus-ring` dari `style.css`. Outline-nya `2px solid transparent` (bukan `none`) supaya fokus tetap tergambar di mode kontras tinggi Windows
- **bayangan tidak terpotong**: kotak gulir yang menempel pada kartu (`#obsDetailWrap`, `.scene-config`) diberi `padding: 4px` dengan `margin: -4px` (tata letak tetap) supaya bayangan dan tepi gelap kartu di dalamnya tidak terpotong; diperlukan karena garis tepi lama berada di dalam kotak sedangkan bayangan di luarnya
- **tanpa perubahan**: layout (grid, lebar kolom, jarak), PHP, JS aplikasi, markup, teks, dan database. Buku panduan tidak perlu diperbarui karena tidak ada teks atau tombol yang berganti
- **uji baru**: `tests/js/css-skin.test.js` (token ada di ketiga blok, blok gelap sinkron, tidak ada `border` ber-`--card-edge`, nilai radius dan aksen sesuai spec, warna status tidak berubah; ikut `tests/run.sh`) dan `tests/e2e/visual-skin.test.mjs` (62 uji gaya terhitung di browser: kartu, tab, aksen, kontras, terang/gelap, layar 768 dan 390 px, dan pemeriksaan bayangan tidak terpotong leluhur ber-overflow untuk 13 kartu). `tests/e2e/lib/shot.mjs` menerima argumen lebar
- **verifikasi**: unit JS **29/29**, kulit CSS **6/6**, pemindai teks **0 temuan**, inventaris kode galat **348/348 identik**, API **505 lulus / 2 gagal** (dua kegagalan lama yang sama seperti 17.0.0). E2E penuh terakhir **138/148**: 9 kegagalan lama yang semuanya menunggu `AtlasViewer.loaded` (panorama gagal dimuat, sudah ada sebelum perubahan ini) ditambah satu uji baru yang flaky karena membaca warna tepi sebelum transisi 150 ms selesai (sudah diperbaiki; `visual-skin` setelahnya **62/62**, dijalankan ulang sendiri). Screenshot terang/gelap pada 1440 dan 390 px diperiksa manual; review akhir oleh reviewer terpisah menemukan 3 masalah penting (bayangan terpotong, fokus select/kolom cari, outline kontras tinggi) yang diperbaiki di versi ini; tanpa commit/push

version 17.1.1
- **POST ke PI Web API tidak lagi ditolak CSRF**: `piController.php` kini menyertakan header `X-Requested-With: XMLHttpRequest` pada setiap permintaan PI. PI Web API 2017 ke atas mengaktifkan perlindungan CSRF secara default dan mewajibkan header ini pada POST/PUT/PATCH/DELETE — nilainya bebas, yang penting ada. Tanpa header, permintaan dicatat sebagai `CSRF attack … was detected` di log PI dan ditolak (umumnya **403**). Server PI versi lama atau yang `EnableCSRFDefense`-nya dimatikan hanya mengabaikan header ini, dan permintaan GET tidak berubah. Bila instalasi PI dikonfigurasi memakai nama header CSRF non-standar, nama itulah yang harus dikirim, bukan header bawaan ini
- **baca EXIF panorama dari cache tidak lagi diblokir CSP**: `sessionBootstrap.php` menambahkan `blob:` pada `connect-src` (`connect-src 'self' blob:`). Panorama yang sudah di-cache disajikan sebagai object URL `blob:`, dan pembacaan GPS/tanggal pada halaman Scene memakai `fetch()` ke URL tersebut; sebelumnya CSP menolaknya sehingga EXIF panorama tersimpan gagal dibaca. Tidak ada domain luar baru yang diizinkan, `img-src` (tile OpenStreetMap, `blob:`, `data:`) tidak berubah, dan batas cache panorama tetap: memori **6 entri / 128 MB** dengan scene aktif dilindungi, serta IndexedDB **20 entri terbaru** dengan entri terlama dibuang lebih dulu
- **verifikasi**: `php -l` bersih untuk `piController.php` dan `sessionBootstrap.php` (PHP 8.2.12). POST ke server PI lokal sudah diuji pengguna dan berhasil. Pembacaan EXIF dari panorama ter-cache di browser dan POST ke PI produksi belum diuji pada kesempatan ini; aplikasi live, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 17.1.2
- **dua kegagalan tes log aktivitas ditutup**: pesan `Only admins can manage the activity log.` kini dipetakan ke **E-102** (sebelumnya jatuh ke fallback E-999), dan POST dengan aksi tak dikenal dibalas **405** dengan pesan `Unknown POST action.` (**E-201**) alih-alih 400/E-999. Baseline inventaris kode galat diperbarui hanya untuk dua entri itu (`activityLogController.php` n=1 → E-102, n=4 → E-201); penulisan ulang penuh lewat `error_code_inventory.php --write` tidak dipakai karena ikut menggeser tiga entri `accountController.php` yang tidak terkait
- **buku panduan diselaraskan dengan UI berbahasa Inggris**: seluruh label di master `docs/MANUAL_BOOK.md` memakai teks yang sama dengan layar — menu (Dashboard, Observations, Equipment tags, Scene links, Reports, Procedures, Users, Activity log, Settings, Account settings), tombol (Sign in, Save, Save changes, Reload, Try again, Approve, Reset password, Start/Finish simulation, Manage, Compose report, Save to library, Attach PDF, Send and save), kolom (Title, Type, Description, PIC and Due, Tag number, Specification, Install date, PI variable, PI stale limit (minutes), Passing score (%), Recipients), status (Open, In Progress, Closed, Overdue, Not closed, Active, Rejected, Pending approval), serta pesan (Incorrect username or password!, Too many failed sign-in attempts…, Report sent, The report could not be sent, Upload storage is full. (Code E-609), Downloading panorama…, Not updated since, This tag is not linked to a PI point.). Tabel peran, daftar halaman, tabel jenis bagian laporan, opsi urutan langkah (**Must be in order** / **Any time**), dan contoh pesan bantuan ikut diperbaiki; versi aplikasi pada sampul **17.1.2** dan versi manual **5.1**
- **klaim integrasi PI disamakan dengan kenyataan**: catatan di tutorial nilai proses (3.5), tag (3.6), dan pengaturan (3.15) tidak lagi menyebut "siap produksi"/"terhubung penuh", melainkan **tahap pengujian** yang belum diverifikasi pada server PI produksi milik client
- **README**: angka suite menjadi **29 unit test JS + 507 pemeriksaan API** (diukur 4 Desember 2026, 0 gagal) dan e2e **109 uji** pada sepuluh berkas (termasuk `account` dan `visual-skin` yang sebelumnya tidak terdaftar); bagian baru **Status integrasi PI** menjelaskan batas pengujian, kompatibilitas `pi-config.json` aplikasi lama, dan kode E-509/E-510/E-511/E-908/E-909

version 17.1.3
- **perbaikan 25 Desember 2026 — halaman gagal 429 (E-104)**: setelah perbaikan polling dan pemisahan aksi, tur halaman normal masih bisa menghabiskan 10/menit per endpoint+aksi karena satu halaman memanggil 2–8 endpoint dan navigasi cepat meminta `getScenes.php`/`observationController.php` berulang kali. `atlasApi` di `js/atlas/bridge.js` kini menyimpan balasan GET sukses **15 detik** (di-cache per URL+metode) dan mengosongkan cache pada setiap request tulis; `auth.php` dan `piController.php` tidak pernah di-cache. Uji unit baru (`tests/js/utils.test.js`) memastikan GET sama hanya satu request, request tulis mengosongkan cache, dan PI/auth tidak di-cache (unit JS **32/32**). Batas total 10/menit ikut menghitung polling sesi otomatis (`session_check` tiap 10 detik = 6/menit, heartbeat `session_activity` = 2/menit) dan setiap halaman memanggil 2–4 endpoint, sehingga kuota habis sebelum Observations, Equipment tags, dan halaman lain selesai memuat data (hanya cache Dashboard/Viewer yang sempat tampil). Perbaikan: `sessionBootstrap.php` sekarang (1) mengecualikan polling sesi — tidak dihitung dan tidak ditolak — dan (2) menghitung batas **per endpoint+aksi per akun**: 10/menit per pengguna masuk per endpoint+aksi (`?action`, `?what`, `action_type`), 60/menit per tamu/IP per endpoint+aksi, batas tulis 60/menit per IP tetap jendela tetap 60 detik. Pemisahan aksi ditambahkan karena halaman Procedures memanggil `proceduresController.php?what=scenarios` dan `?what=runs` pada render yang sama (begitu juga Reports), sehingga hitungan per endpoint saja masih menghabiskan kuota 10/menit. Spam ke satu endpoint+aksi tetap ditolak setelah 10 permintaan dengan **429** + `Retry-After` + **E-104**; aksi atau endpoint lain tetap boleh. Permintaan ke PI (uji koneksi dan batch) tetap dikecualikan. Batas per akun bersifat pribadi: 2 pengguna aktif berarti 2 x 10 permintaan per menit per endpoint+aksi. Batas diperiksa sebelum CSRF dan pengambilan data. Hitungan disimpan di sesi: pengguna lain tidak terpengaruh, login berhasil mengosongkan hitungan sehingga login ulang benar-benar mulai dari nol, dan tamu tanpa cookie belum dibatasi lintas sesi. Nilai dapat ditimpa lewat `ATLAS_RATE_LIMIT_PER_MINUTE`, `ATLAS_RATE_LIMIT_ANON_PER_MINUTE`, dan `ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE`
- **pemulihan 429 (E-104) yang konsisten (25 Desember 2026)**: uji spam ganti halaman menunjukkan server pulih tepat setelah jendela 60 detik, tetapi klien mengabaikan `Retry-After` dan tombol Try again memanggil ulang semua endpoint tiap klik, sehingga bucket yang sudah pulih langsung habis lagi dan halaman tetap menampilkan E-104; cache GET 15 detik juga membuat Dashboard lalu kembali kadang menghilangkan galat dan kadang tidak. `atlasApi` di `js/atlas/bridge.js` kini mencatat waktu tunggu dari header `Retry-After` (cadangan field `retry_after`): selama waktu itu masih berjalan, semua request data ditahan tanpa dikirim dan galat menyebut sisa detiknya (`Too many request. Please wait for N seconds`) yang berjalan mundur tiap detik di layar sampai menjadi `Too many request. Please press try again.` saat waktu habis, sedangkan permintaan PI dan `auth.php` tetap jalan; GET identik yang berjalan bersamaan digabung menjadi satu request, dan balasan GET sukses yang masih di cache tetap dipakai. Respons 429 kini juga membawa field `retry_after` di samping header. Uji unit baru (`tests/js/utils.test.js`) memastikan 429 menyimpan waktu tunggu, request data lain ikut ditahan, PI/auth tetap dikirim, request kembali dikirim setelah waktu habis, dan GET kembar hanya satu request (unit JS **37/37**); `tests/api.sh` memeriksa field `retry_after` (**580/580** lulus, 25 Desember 2026). Verifikasi browser lokal (Chrome headless, salinan aplikasi + database terisolasi, batas default): spam ganti halaman 12 detik belum memicu 429 karena cache 15 detik (28 request), lalu spam ganti halaman sambil ganti scene Viewer memicu 429 pertama `tagController.php?scene_id=10` (`Retry-After: 38`) dan halaman `#tag` menampilkan `Too many requests. Please wait 38 seconds. (Code E-104)`; dua kali Try again selama menunggu mengirim **0 request** dan sisa detik turun 38 → 36; setelah 37 detik Try again memuat halaman Equipment tags (42 baris, `tagController.php?all=1` dan `getScenes.php?fields=list` balas 200). Tanpa commit/push
- **hitung mundur 429 (E-104) dan teks baru (25 Desember 2026)**: pesan galat di layar kini berbunyi `Too many request. Please wait for N seconds` dan angkanya berjalan mundur tiap 250 ms sampai waktu tunggu habis, lalu berganti menjadi `Too many request. Please press try again.` (akhiran `(Code E-104)` tetap). `docs/MANUAL_BOOK.md` dan tiga buku turunan (`MANUAL_ADMIN.md`, `MANUAL_KONTRIBUTOR.md`, `MANUAL_PENGGUNJUNG.md`) menambah baris masalah umum dan memperbarui arti kode E-104; DOCX belum dibangun ulang karena Python/python-docx tidak tersedia di mesin ini
- **transaksi database untuk penulisan multi-langkah**: simpan pengaturan PI (6 kunci `pi_*` + hapus cache `pi_webids` + log), tambah/ubah/reset kata sandi/hapus akun beserta `user_presence` dan log, ganti nama pengguna (termasuk pindah `user_presence`; gagal memindah presence kini membatalkan ganti nama), ganti kata sandi sendiri, serta ubah status observasi beserta riwayat status dan log kini dibungkus `beginTransaction()` / `commit()` dan `rollBack()` saat gagal di tengah. `activityLog()` tetap best-effort; file di disk tidak ikut transaksi database
- **uji**: `tests/api.sh` menguji throttling dengan setelan default pada server sementara kedua di port berikutnya (server utama memakai nilai environment tinggi agar pemeriksaan fungsional tidak tersandung) dan akun sementara (dihapus di akhir): 5 permintaan PI → 200 dan tidak memakai kuota, 12 `session_check` + 3 `session_activity` → 200 dan tidak memakai kuota, 10 permintaan `getScenes.php` pertama pengguna masuk → 200, ke-11 → 429 + `E-104` + `Retry-After` 1–60, `getScenes.php?fields=list` (endpoint sama) tetap 429, endpoint lain (`dashboardController.php`) tetap 200, 10 aksi `proceduresController.php?what=scenarios` → 200 dan ke-11 → 429, `?what=runs` tetap 200, PI tetap 200 saat kuota habis, pengguna lain tetap 200, tamu 60 permintaan `index.php` pertama → 200 dan ke-61 → 429. `php -l` bersih untuk `sessionBootstrap.php`, `piController.php`, `userManagement.php`, `accountController.php`, dan `observationController.php`; inventaris kode galat identik dengan baseline (348 pesan); **563/563 pemeriksaan API lulus** (0 gagal, 25 Desember 2026). Rollback diuji terisolasi dengan trigger MySQL yang memaksa query gagal di tengah: **5/5 lulus** (status observasi, pengaturan PI + cache WebId, hapus akun + presence, ganti nama pengguna + presence, ganti kata sandi semuanya kembali ke keadaan semula). Aplikasi live hanya dibaca (sesi live disalin ke sesi debug sementara lalu dihapus); database dan unggahan asli tidak diubah; tanpa commit/push
- **pemisahan bucket `observationController.php` dan server dengan `router.php` (25 Desember 2026)**: pengujian performa menemukan `observationController.php`, `?summary=1` (Dashboard), `?scene_id=…` (Viewer), `?id=…` (Observations), dan daftar tanpa parameter berbagi satu kuota 10/menit. `sessionBootstrap.php` kini memberi kunci bucket terpisah untuk jenis tampilan GET `list`, `summary` (`?summary=1`), `scene` (`?scene_id=…`), dan `detail` (`?id=…`); nilai id/scene_id tidak masuk kunci sehingga mengganti-ganti id tetap kena batas yang sama. Server live 25 Desember 2026 pukul 19:37 WIB sudah berjalan ulang dengan `php -S localhost:8000 router.php` (PID 904; sesi lama berakhir dan semua pengguna keluar), setelah hanya akun admin yang tercatat aktif dalam 15 menit terakhir. Hasil ukur ulang: `/` 7.734 → 2.893 byte, `js/atlas/bridge.js` 13.694 → 5.197 byte, `css/style.css` 97.147 → 18.891 byte (semua `Content-Encoding: gzip`), dan pada salinan sementara database live + `router.php`: `getScenes.php` 229.634 → 18.327 byte (92%), `navLinkController.php?all=1` 237.028 → 27.081 (89%), `tagController.php?all=1` 134.499 → 11.365 (92%), `observationController.php` 6.210 → 1.427 (77%). Path sensitif kini 403: `/README.md`, `/database/schema_mysql.sql`, `/docs/OPTIMIZATION_REPORT_2.md`, `/.git/config`, `/router.php`. `tests/api.sh` menambah 16 pemeriksaan throttle untuk keempat jenis tampilan (termasuk `?compact=1` dan id lain tetap ditolak, dengan observation sementara yang dibuat lalu dihapus); **579/579 pemeriksaan API lulus** (0 gagal, 25 Desember 2026). Salinan database sementara (`atlas_perf_*`) dan server uji sudah dihapus; database live tidak diubah; tanpa commit/push
- **alat bangun manual**: `REF_ALIASES` untuk `masuk` dan `viewer` disesuaikan agar rujukan prasyarat tetap terpetakan setelah judul subbab berubah; `__pycache__/` dan `*.pyc` masuk `.gitignore` dan pyc yang terlanjur terlacak dikembalikan ke HEAD
- verifikasi: `bash tests/run.sh` lulus **29/29 unit JS + 507/507 API**; inventaris kode galat **348 pesan** identik dengan baseline setelah dua entri diperbarui; tiga DOCX dibangun ulang dengan tautan internal **39/34/31** tanpa tujuan hilang, versi 17.1.2 pada sampul dan footer, tanpa sisa penanda `{{ref:}}`/`<!-- role -->`, tanpa label bold berbahasa Indonesia dan tanpa nomor subbab ganda. Aplikasi live port 8000, database, dan unggahan asli tidak disentuh; tanpa commit/push

version 17.2.0
- **restyle menyeluruh, tata letak tetap**: 12 layar aplikasi ditambah layar Sign in mendapat sistem visual baru tanpa mengubah grid, lebar kolom, urutan, markup, rute, id, maupun handler. Perbandingan DOM sebelum/sesudah pada 13 layar tidak menemukan tautan, kolom, atau tombol yang hilang; perbedaan yang ada hanya data live dan token CSRF tautan Sign out yang memang berganti per sesi
- **token di satu tempat**: berkas baru `css/tokens.css` kini satu-satunya sumber warna, font, radius, jarak, durasi, dan z-index (blok `:root`, `prefers-color-scheme: dark`, dan `html[data-theme="dark"]`); `css/base.css` memuat aturan dasar (`overflow-x: clip` pada `html`/`body`, cincin `:focus-visible`, angka tabular, fallback `prefers-reduced-motion`). Blok token lama di `css/style.css` dan sistem token prototipe di `css/atlas-pages.css` diganti pemetaan nama lama ke token baru, jadi nama seperti `--accent`, `--primary`, `--ground`, dan `--card-edge` tetap berlaku. **208 literal warna** di CSS menjadi token; warna inline di JS (`session-idle.js`, `viewer.js`, `settings-page.js`) ikut dipindah ke token
- **warna**: tema terang "paper" (latar sedikit dingin) dan tema gelap "graphite" dalam tiga tingkat terang. Biru merek `#1d6fb8` dipertahankan dan menjadi warna **instrumen** (nilai terukur, tab dan menu aktif, KPI); **amber** menjadi warna **manusia** (tombol utama, temuan, cincin fokus, status In progress). Aksen petrol `#0e6f7a` dari 17.1.0 tidak dipakai lagi. Ikon jenis temuan memakai satu tangga oklch berparameter (`--obs-icon-l` / `--obs-icon-c`) sehingga terang dan gelap berganti bersama
- **permukaan**: kartu dan panel memakai garis tepi 1 px dan sudut 10 px, menggantikan bayangan dua lapis dan sudut 12 px dari 17.1.0; kontrol 6 px dengan tinggi 36 px. Elemen yang melayang (dialog, modal EXIF, toast `atlas-pages.css`) memakai bayangan tanpa tepi; menu, dropdown cari tag, kompas peta, dan kartu Sign in memakai tepi tanpa bayangan. `backdrop-filter` dihapus dari empat overlay (scrim dinaikkan agar tetap terbaca); efek zoom saat hover pada pin temuan dan kartu KPI dihapus
- **tipografi**: Host Grotesk untuk teks dan Atkinson Hyperlegible Mono untuk angka/pembacaan instrumen, keduanya subset latin variabel 400–500 di `lib/fonts/` (lisensi OFL, dimuat lokal dan di-preload dari `partials/head.php`, tanpa CDN). Font PDF laporan (IBM Plex Sans di `assets/fonts/`) tidak berubah. Label berhuruf kapital berjarak (`.obs-meta dt`, `.pi-section-header`, `.dash-kpi-label`, dan lainnya) menjadi huruf biasa berbobot 500
- **teks gabungan bertitik tengah ditulis ulang** menjadi kalimat: mis. "N with GPS in N areas", "N of T runs passed", "templates and sections", "Role: X. Member since D.", "N entries, page X of Y", "Page i of n, created D", ", valid for 30 days"; PIC dan tenggat dipisah lewat `<span class="meta-part">`. Judul scene di halaman Scene dan Procedures kini hanya judul, tanpa awalan `scene_id`. Panah setelah **Sign in** dan emoji 📌/📋 di viewer diganti ikon/teks biasa. Teks progres unduhan panorama menjadi "N% of X MB"
- **laporan dan email**: PDF, pratinjau, dan email uji tidak bisa membaca variabel CSS, jadi warnanya kini berasal dari satu palet `ATLAS_RP_INK` di `js/atlas/utils.js` (teks, garis, biru merek, amber, hijau, merah beserta latar pucatnya). Akibatnya warna lencana status di dokumen berubah: Open biru merek, In progress amber `#8a5a12`, Closed hijau `#1f6b4d`
- **kontras dan aksesibilitas**: rasio diukur di browser pada kedua tema — tombol utama 5.52/10.68, menu sidebar aktif 6.17/6.83 (`--accent-ink` terang memakai `--brand-hover` karena biru merek di atas tint hanya 4.34:1), tab aktif 7.30/8.64, teks sekunder 7.43/10.49. Status nonaktif memakai tiga kanal (warna, opasitas, kursor); bilah progres panorama memakai `transform: scaleX()` alih-alih menganimasikan `width`
- **tanpa perubahan**: PHP selain `partials/head.php` dan `partials/loginAndRegisterPage.php`, database, endpoint, kode galat, dan buku panduan (tidak ada nama tombol yang berganti, tetapi screenshot di panduan kini berbeda tampilan)
- **uji yang perlu keputusan**: uji yang mengunci tampilan 17.1.0 tidak diubah dan kini gagal — `tests/js/css-skin.test.js` **3/6** (radius 12 px dan nilai hex `--primary`/status; uji aksen `#0e6f7a` sudah gagal sebelum versi ini), `tests/e2e/visual-skin.test.mjs` **34 lulus / 27 gagal** (sebelumnya 54/8; 8 kegagalan lama sudah mengharapkan petrol), dan REP-09 di `reports-audit` (mengharapkan warna lencana lama `#2563eb`/`#d97706`/`#16a34a`). Uji kontras di `visual-skin` gagal karena pengurainya hanya membaca `rgb()`, bukan karena kontras kurang; uji layar Sign in di berkas yang sama keluar dari sesi sebelum gagal sehingga uji sesudahnya ikut habis waktu (dijalankan dengan `--test-skip-pattern="layar Sign in"` untuk angka di atas)
- **verifikasi**: unit JS **29/29**, pemindai teks Inggris **0 temuan**, API **507/507**; e2e `account` 5/5, `activity-log` 2/2, `auth` 8/8, `backend-audit` 22/22, `scene-layout` 10/10, `smoke` 3/3, `ui-audit` 15/15, `reports-audit` 13/14 (REP-09; BUG-21/25 sekali gagal lalu lulus saat diulang), `procedures-audit` 5/7 (dua kegagalan BUG-05..08 dan BUG-07 sama persis pada salinan `HEAD` yang belum diubah). Inventaris kode galat berbeda di 11 entri `piController.php`, berkas yang tidak disentuh versi ini. Screenshot sebelum/sesudah diambil dari salinan sementara database live (`atlas_restyle_capture`, sudah di-drop); database live, aplikasi port 8000, dan unggahan asli tidak disentuh; tanpa commit/push

version 17.3.0
- **audit UI menyeluruh**: semua layar utama diaudit di 375 px dan 1280 px, lewat critique desain, audit aksesibilitas/performa/responsif, Web Interface Guidelines, dan web quality. Hasilnya 57 temuan, 7 di antaranya gugur dalam verifikasi, dan sisanya P1 3, P2 21, P3 26. Laporan lengkap (lokasi, bukti, dampak, prioritas, status) ada di `AUDIT.md`. Semua P1 dan P2 diperbaiki, kecuali yang butuh keputusan pemilik aplikasi
- **tata letak**: panel detail Observations dan Scene links tidak lagi menempel di atas daftar di ≤1099 px dan tidak menutupi kolom Due di 1280 px. Tabel Observations, Scene links, Equipment tags, Activity log, Users, dan riwayat run Procedures muat di regionnya dari 375 sampai 1440 px: kolom sekunder disembunyikan di lebar menengah dan tombol aksi boleh turun baris, padahal sebelumnya Delete/PDF terpotong. Tab membungkus di ≤900 px. Baris terpilih memakai isian tinta yang sama dengan menu aktif. Sel Equipment tags memakai gaya field biasa. Peringatan Settings tidak lagi memakai garis tangerine
- **aksesibilitas**: ada tautan "Skip to main content". Drawer ponsel menahan fokus: konten di belakangnya inert, dan Esc atau ketukan latar mengembalikan fokus ke tombol menu. Layar Sign in punya `main` dan `h1`, dan tab Sign in/Request access kini tautan dengan `aria-current`. Baris tabel terpilih memakai `aria-current`. `meta theme-color` mengikuti tema
- **performa**: kartu detail Observations digambar langsung dari data daftar, sehingga CLS ponsel turun dari 0,349 menjadi 0,007. Preload font memakai URL yang sama dengan `fonts.css`, jadi font tidak lagi diunduh dua kali. Viewer meminta daftar scene bersamaan dengan pustaka, uji WebGL di-cache, dan peta mini dibangun saat browser senggang; LCP lab di ponsel turun 250 sampai 450 ms. TBT Viewer di ponsel masih di atas 1 detik karena dekode panorama di Pannellum
- **keamanan**: folder `docs/` kini diblokir di `router.php` dan `.htaccess`. Sebelumnya buku panduan Admin dan skrip Python pembuatnya bisa diunduh tanpa login. Buku panduan sesuai peran diunduh lewat menu akun **Help** (`helpManual.php`, khusus akun approved)
- **teks dan alur**: mengubah peran di Users kini meminta konfirmasi. "Active accounts" menjadi "Approved accounts", dan kartu Active users di Dashboard kini hanya menghitung akun approved, sehingga angkanya berubah. Bila beberapa tag gagal dibaca dari PI, muncul satu pemberitahuan ringkas. Reports mendapat tombol "Preview full size", dan "Manage" menjadi "Templates and groups". "Cannot be left/reached" menjadi "No outgoing/incoming links", "Recent runs" menjadi "All runs", dan "Changed cells are marked yellow." menjadi "Changed cells are highlighted.". Teks Forgot password dan layar tunggu diperjelas, dan layar tunggu mendapat tombol **Check again**. IP kini tampil di rincian Activity log. Elipsis memakai `…`
- **kode galat**: tidak ada pesan galat baru. Baseline bertambah 4 baris `helpManual.php` dengan kode yang sudah ada, dari 349 menjadi 353 pesan
- **buku panduan**: `docs/MANUAL_BOOK.md` dan turunannya diperbarui untuk label yang berubah. Satu baris terakhir belum masuk DOCX karena python-docx tidak tersedia; jalankan `python docs/tools/build_manual_books.py`
- **perlu konfirmasi**: viewport 615 px di ponsel, sesi berakhir saat koneksi putus, persetujuan akun hanya berdasarkan username, foto contoh di layar masuk, ikon merek, noindex, kontak admin di layar tunggu, dan resolusi panorama untuk ponsel. Rinciannya ada di `AUDIT.md`
- **verifikasi**: unit JS **29/29**, CSS skin **6/6**, pemindai teks Inggris bersih, kode galat identik dengan baseline (**353** pesan), API **532/532**, e2e **156/156** (termasuk tes baru untuk skip link, drawer, kartu detail, konfirmasi peran, pemberitahuan PI, pratinjau penuh, dan lebar tabel). Angka performa adalah lab satu mesin, bukan Lighthouse atau data lapangan

version 17.3.1
- **Scene links dan Equipment tags tidak lagi macet saat dibuka**: masalah ini diukur dengan salinan data live (930 scene, 829 tautan, 288 tag) di database uji sekali pakai. Penyebabnya ada di browser, bukan di server. Setiap kali halaman dibuka, baris diklik, atau kata dicari, seluruh tabel dibangun ulang dan ribuan listener dipasang ulang. Scene links menyaring 829 tautan untuk setiap scene demi menghitung Out/In, sedangkan Equipment tags mem-parse sekitar 1,4 MB HTML (25 ribu elemen, 70% di antaranya baris detail yang tersembunyi)
- **Scene links (`js/atlas/links-page.js`)**:
  - Hitungan Out/In dibaca dari indeks `Map` yang dibangun sekali per perubahan data.
  - Mengganti pilihan hanya memperbarui panel detail, tombol aksi, dan `aria-current` pada dua baris.
  - Klik dan Enter pada baris memakai delegasi event, sehingga listener turun dari 1.928 menjadi 71.
  - Daftar di atas 150 scene menampilkan 60 baris lebih dulu, lalu sisanya ditambahkan per frame.
  - Opsi filter Scene baru diisi saat kontrolnya difokus.
  - Tabel langsung digambar tanpa menunggu data tag/observation, yang hanya dipakai pita cakrawala.
  - Menghapus tautan hanya menulis sel yang berubah.
  - Halaman kini punya `unmount` yang menghentikan timer dan melepas pita.
  - CSS: `#linkTable` memakai `table-layout: fixed`, dan kode scene yang lebih panjang dari kolomnya dipatahkan di dalam selnya.
- **Equipment tags (`js/atlas/tags-page.js`)**:
  - Tabel dibangun sekali per kunjungan. Cari, filter, dan Discard hanya melepas atau memasang baris yang sudah ada, atau mengembalikan sel yang berubah.
  - Isi baris detail (chevron) baru dibangun saat pertama kali dibuka, sehingga elemen turun dari 25.169 menjadi 7.916.
  - Event memakai delegasi pada lembar kerja, sehingga listener turun dari 4.956 menjadi 63.
  - Baris ditampilkan bertahap: 60 baris dulu, lalu 80 baris per frame.
  - Siklus PI hanya menulis sel yang isinya berubah.
  - Parameter baru yang opsional, `getScenes.php?fields=list`, hanya mengirim id, kode, judul, dan area, sehingga respons turun dari 224 KB menjadi 61 KB. Tanpa parameter, `getScenes.php` tetap mengirim semua kolom.
- **angka (lab satu mesin, median 5 run, lama → baru)**:
  - CPU normal:
    - Scene links: tabel tampil 230 → 113 ms, long task terpanjang 73 → 0 ms, klik baris 55 → 13 ms.
    - Equipment tags: tabel tampil 160 → 95 ms, total blocking time 92 → 33 ms, cari 415 → 252 ms (termasuk jeda ketik 200 ms), Discard 266 → 16 ms.
  - CPU 4× lebih lambat:
    - Scene links: long task 401 → 146 ms, klik baris 212 → 33 ms.
    - Equipment tags: long task 723 → 176 ms, cari 1.315 → 334 ms, Discard 1.253 → 80 ms.
  - Pada CPU normal, waktu sampai semua baris terpasang hampir sama (300–330 ms) karena baris ditambahkan bertahap, tetapi halaman tetap responsif selama itu.
- **tata letak Equipment tags dengan data nyata**:
  - Label tag beberapa kata ("Emergency Push Button") membuat kolom Tag selebar 220 px, sehingga kolom kanan terpotong pada lebar 375–861 px. Kini label yang berspasi boleh patah di spasi (kelas `plate-wrap`), sedangkan nomor tag tanpa spasi (001-FV-0859) tetap satu baris.
  - Pada 641–760 px, lebar minimum kolom Description dan Manufacturer turun dari 100 menjadi 80 px.
- **belum berubah**:
  - Mengosongkan kotak cari Scene links (menampilkan ulang sekitar 920 baris) masih memakan 57–72 ms pada CPU normal dan 317–421 ms pada CPU 4×.
  - Daftar Observations di server masih memakan 24–46 ms karena memakai tabel sementara di disk (MariaDB 10.4).
- **tes**:
  - `ui-audit` mendapat tes PERF-TAUTAN dan PERF-TAG. Keduanya memakai data demo yang diperbanyak di browser tanpa menyentuh database, mencakup cek tabel tag muat di 375 dan 641 px, dan gagal pada kode lama.
  - `api.sh` mendapat 4 pemeriksaan `getScenes.php?fields=list`.
- **verifikasi**: unit JS **29/29**, CSS skin **6/6**, pemindai teks Inggris bersih, kode galat identik dengan baseline (**353** pesan, tanpa pesan baru), API **536/536**, e2e **158/158**. Database live hanya dibaca untuk menyalin data ke database uji. Tanpa commit/push
- **audit keseluruhan dan penyelarasan manual (25 Desember 2026)**: audit menemukan regresi merge pada throttling PI dan warna laporan. `piController.php` kembali membatasi aksi `test`/`batch` 10 permintaan/menit per pengguna (429 + `Retry-After` + `E-512`), `tests/api.sh` menambah 5 pemeriksaan throttle PI, dan baseline kode galat kembali identik (**353** pesan). `js/atlas/reports-page.js` tidak lagi mengirim warna literal `${ATLAS_RP_INK.text}`/`${ATLAS_RP_INK.zebra}` saat menyimpan template, bagian, atau grup baru. `README.md` dan manual diselaraskan ke versi aplikasi **17.3.1**, versi manual **5.5**, tanggal 25 Desember 2026; tiga DOCX dibangun ulang dengan `py -3 docs/tools/build_manual_books.py` (tautan internal 41/36/31, tidak ada tujuan hilang), dan bab 2.8 kini menjelaskan batas permintaan serta pesan E-104/E-512. Verifikasi: `php -l` bersih, unit JS **37/37**, CSS skin **6/6**, teks Inggris bersih, kode galat identik baseline (**353** pesan), API **585/585**, e2e Reports **15/15**; halaman manual tanpa penanda tersisa, nomor subbab unik, dan semua tautan daftar isi cocok. Tanpa commit/push

version 17.4.0
- **Revisi klien (29 Desember 2026)**: semua dropdown bisa diketik, panah tautan di Viewer mengikuti arah yang diisi, field Icon tag menampilkan gambar ikon, waktu temuan bisa diisi mundur (**Found**), nama di tabel halaman Scene membuka Viewer, dan laporan bisa dikirim per halaman
- **WAJIB sebelum memasang kode ini, migrasi `found_at`**:
  - Cadangkan database dulu (`outside of program/tools/backup_database.php`), karena `ALTER TABLE` melakukan commit otomatis.
  - Jalankan `database/migrate_observation_found_at.sql` dengan persetujuan admin. Langkah 1 memeriksa `INFORMATION_SCHEMA`; bila kolom `found_at` sudah ada, lewati langkah 2-4. Langkah berikutnya menambah kolom `observations.found_at`, mengisinya dengan `created_at` untuk temuan lama, lalu menjadikannya `NOT NULL DEFAULT CURRENT_TIMESTAMP`.
  - Tanpa migrasi ini, menyimpan temuan (baru maupun edit) gagal karena kolomnya belum ada. Daftar temuan tetap terbaca, tetapi Found kosong.
  - Instalasi baru dari `database/schema_mysql.sql` sudah memuat kolom ini.
- **Dropdown bisa diketik (`js/atlas/combo.js`, baru)**:
  - Setiap `<select>` (kecuali `multiple`) dipasangi combobox secara otomatis lewat `MutationObserver`, termasuk filter dan dialog. Berkas dimuat di `views/home.php` setelah `utils.js`, hanya untuk akun approved.
  - Dua cara mencari: ketik untuk menyaring (potongan teks, tanpa beda huruf besar-kecil), atau buka daftar penuh lalu gulir. Hasil tidak dibatasi jumlahnya, supaya opsi mana pun tetap bisa dicapai dengan menggulir.
  - Menyaring berjalan di browser tanpa memanggil server. Daftar di atas 200 opsi (misalnya 930 scene) disaring 100 ms setelah ketikan berhenti.
  - `<select>` asli tetap ada dan tersembunyi, sehingga kode halaman tetap membaca `select.value` dan event `change`; mengisi `select.value` dari kode ikut memperbarui teks. Keyboard mengikuti pola combobox ARIA 1.2: ketikan menyorot opsi pertama yang cocok, Enter atau Tab memilih opsi yang disorot, Enter pada kotak tertutup membuka daftar (tidak pernah men-submit form), dan Esc membatalkan. Saat kotak ditinggalkan dengan cara lain, hanya teks yang sama persis dengan satu opsi yang diterima; teks lain dikembalikan, jadi nilai bebas tidak pernah diterima.
  - Pada daftar panjang, ketikan yang masih menunggu jeda langsung disaring saat Enter, Tab, atau panah ditekan, sehingga pilihan tidak diambil dari daftar lama. Status wajib ikut terbaca pembaca layar (`aria-required` disalin ke input).
  - Dropdown berikon lama (`atlasIconSelectHtml`, `atlasSyncIconSelect(s)`, `atlasWireIconSelects`, CSS `.iselect*`) dihapus. Type temuan dan filter Type kini memakai `<select>` + `data-icon`, dengan warna per jenis lewat `data-icon-tone="obs"`.
  - `links-page.js`: opsi `#linkScene` diisi saat event `atlas-combo-open`, bukan saat fokus.
- **Panah arah tautan (`js/atlas/viewer.js`, `css/atlas-pages.css`)**: hotspot tautan kini berupa lingkaran putih (36 px, sasaran sentuh 44 px) berisi panah navigasi gelap yang diputar sesuai `symbol` (delapan arah, lewat `data-dir`), dengan label pil gelap di bawahnya. Warnanya memakai token media (`--media-ink`, `--media-plate-ink`, `--scrim-4`), jadi sama di tema terang dan gelap; saat diarahkan lingkaran berubah ke `--media-plate`. Hanya lingkaran yang membentuk kotak hotspot, sehingga pusatnya tepat di titik tautan dan label tidak menggeser posisinya. Simbol yang tidak dikenal memakai panah maju. Ikon panah navigasi `nav` dan empat ikon serong baru (`arrow-up-right`, `arrow-up-left`, `arrow-down-right`, `arrow-down-left`) didaftarkan di `js/frontend/icons.js` dan `views/partials/icons.php`. Daftar **Arrow direction** memakai `ATLAS_LINK_SYMBOLS` (`utils.js`) dan menampilkan gambar panahnya
- **Icon tag bergambar**: field Icon di formulir tag dan di baris detail Equipment tags menampilkan ikon outline dari `ATLAS_TAG_ICONS`. Field Icon yang diubah diberi sorotan yang sama dengan field lain yang diubah
- **Found (waktu temuan)**:
  - Formulir temuan mendapat field `datetime-local` **Found** selebar form (supaya jam tidak terpotong di ponsel), bawaan waktu sekarang dengan `max` = sekarang. Nilainya dikirim sebagai UTC hanya bila diubah; bila tidak diubah, server mempertahankan nilai lama (`COALESCE`).
  - `ObservationController.php` memvalidasi format `YYYY-MM-DD HH:MM:SS` dan menolak waktu di masa depan (toleransi 5 menit) atau sebelum tahun 2000. Tiga pesan baru memakai kode **E-601**, dan baseline kode galat diperbarui.
  - Detail Observations dan panel temuan di Viewer menampilkan **Found**, dan CSV mendapat kolom **Found at**. **Recorded** tetap berisi waktu input. Kolom CSV **Found at** dan **Recorded at** ditulis dalam jam lokal seperti tampilan; sebelumnya **Recorded at** berisi UTC mentah.
  - `bridge.js` mendapat `atlasUtcToLocalInput` dan `atlasLocalInputToUtc`.
- **Scene → Viewer (`js/atlas/scene-page.js`)**: nomor tag dan judul temuan membuka Viewer dengan item itu terpilih, sedangkan nama scene tujuan tautan membuka Viewer menghadap panah itu. Isian form tag/temuan/tautan yang sedang terbuka disimpan sebagai draf
- **Laporan per halaman (`js/atlas/reports-page.js`)**:
  - Field **Pages** (misalnya `1-2, 4`) di panel Send and save berlaku untuk Download PDF, Print, Save to library, dan Send email.
  - `atlasParsePages` / `atlasPageRanges` (`utils.js`) memeriksa bahwa nomor dimulai dari 1, tidak melebihi jumlah halaman, dan rentangnya naik. Batas diperiksa sebelum rentang dijabarkan, dan isian yang salah tampil di bawah field.
  - PDF hanya berisi halaman terpilih. Footer tetap memakai nomor asli ("Page 2 of 5"), dan nama file mendapat akhiran `_p2` / `_p1-2_4`.
  - Print menyembunyikan halaman lain di iframe pratinjau dan menampilkannya kembali pada `afterprint`.
  - Send dengan sebagian halaman selalu melampirkan PDF, dan isi email diganti catatan "Page 2 of 5 attached". Bila Pages mencakup semua halaman, toggle Attach PDF tetap berlaku.
  - Mengganti template mengosongkan Pages.
- **manual**: bagian layar utama, Viewer, Temuan, Tag, Tautan, Scene, dan Laporan diperbarui. Buku Admin, Kontributor, dan Pengunjung (MD + DOCX) dibangun ulang
- **tes**:
  - Berkas baru `revisi-klien.test.mjs` berisi 19 tes REV-1 s.d. REV-5, dan `reports-audit` mendapat 4 tes REV-6. Lima tes dan satu tes REV-6 berasal dari review akhir: Tab dan blur, Enter pada daftar panjang, Enter pada kotak tertutup, `aria-required`, jam lokal di CSV, serta Pages vs Attach PDF dan pergantian template.
  - Unit JS mendapat tes `atlasParsePages`, `atlasPageRanges`, dan konversi waktu Found. `api.sh` mendapat pemeriksaan `found_at`.
  - Tiga tes lama hanya diganti selektornya karena `<select>` kini tersembunyi di balik combobox.
- **verifikasi**: unit JS **41/41**, CSS skin **6/6**, pemindai teks Inggris bersih, kode galat identik dengan baseline (**356** pesan), API **602/602**, e2e **181/181**. Cek browser memakai salinan data live (930 scene, 829 tautan, 289 tag) di database uji: membuka daftar 930 scene dan mengetik di dalamnya tanpa long task >50 ms, panah serong terbaca di tema terang dan gelap pada 1280 dan 375 px. Semua tes berjalan pada database uji sekali pakai; database live tidak ditulis dan migrasi tidak dijalankan
- **Buku panduan memakai templat baru dan isinya diaudit terhadap aplikasi**:
  - DOCX Admin, Kontributor, dan Pengunjung kini dibuat dari templat Word di `outside of program/docs/templates/` (sampul, tabel informasi, daftar isi bernomor halaman, gaya). `build_manual_books.py` tidak lagi memerlukan `python-docx`; nomor halaman daftar isi diambil dari Microsoft Word bila terpasang.
  - Isi yang dikoreksi: empat kartu angka **Dashboard** dan tabnya, warna tombol utama dan status temuan, daftar yang tidak lagi bergulir sendiri, akun **Rejected**, tombol ubah di **360° Viewer**, alamat IP pada **Activity log**, nama kategori **Sign-in & sessions**, dan sebutan layar lama.
- **Perbaikan 360° Viewer**: daftar **Observations in this scene** dengan lebih dari 6 temuan tidak lagi menimpa judul dan peta **Position in area**. Penyebabnya batas tinggi `.obs-mini.scroll-5` yang tertinggal ketika gulir dalam dimatikan di 17.3.0; aturan dan kelas `scroll-5` yang sudah tidak terpakai dihapus. Tes baru `R3` di `ui-audit.test.mjs` memeriksa 12 temuan pada 1440, 1024, dan 390 px
- **Memilih temuan di panel 360° Viewer**: panel (di layar sempit: halaman) otomatis kembali ke detail temuan yang dipilih dari daftar, dan mengeklik penanda di panorama juga membawa panel ke detailnya. Fokus keyboard tetap di temuan yang dipilih meskipun panel digambar ulang, termasuk saat foto temuan selesai dimuat, sehingga Tab melanjutkan ke temuan berikutnya. Tes baru `R4` di `ui-audit.test.mjs`
- **Fokus setelah mengganti status temuan**: di panel **360° Viewer** fokus keyboard dan posisi gulir panel tetap di tempatnya setelah status tersimpan, baik dengan Enter maupun Tab. Di layar sentuh kotak status tidak difokuskan lagi supaya papan ketik tidak terbuka. Di halaman **Observations** fokus kembali ke **Save status** setelah halaman digambar ulang, kecuali pengguna sudah pindah ke isian lain. Tes baru `R5` dan `R6` di `ui-audit.test.mjs`
- **Status temuan yang gagal disimpan**: di panel **360° Viewer** kotak status kembali ke status yang tersimpan bila penyimpanan gagal, sehingga tidak lagi menampilkan status yang belum tersimpan dan pilihan yang sama bisa langsung dicoba lagi. Tes baru `R7` di `ui-audit.test.mjs`
- **Hover kartu Dashboard**: keempat kartu angka kini berubah warna saat disorot. Sebelumnya hanya kartu pertama, karena aturan `.figures .kpi + .kpi` menimpa warna hover kartu lainnya. Tes baru di `visual-skin.test.mjs` memeriksa keempat kartu di tema terang dan gelap
- **Kartu Dashboard untuk pengunjung dan ponsel**: kartu **Panorama scenes** dan **Equipment tags** tidak lagi berupa tautan bagi pengunjung, karena halamannya memang tertutup untuk peran itu dan kliknya hanya kembali ke Dashboard. Di layar sempit, isi kartu kiri tidak lagi menempel ke tepi dan garis atas dua kartu bawah (sisa desain lama) dihapus. Tes: `auth.test.mjs` dan `visual-skin.test.mjs`
- **Observations**: **View in Viewer** di panel detail kini berupa tombol dengan ikon, bukan teks bergaris bawah. Jaraknya dijaga di layar lebar maupun ponsel. Tes baru `REV-7` di `revisi-klien.test.mjs`
- **Scene links**: kode scene berlatar biru di tabel dan di panel detail (scene terpilih, tujuan, dan asal tautan) kini membuka scene itu di **360° Viewer**, dengan klik maupun Enter. Bagian lain dari baris tetap memilih baris. Manual bagian tautan antar-scene diperbarui dan buku dibangun ulang. Tes baru `REV-8` di `revisi-klien.test.mjs`
- **Layar Sign in baru**: poster klien (`assets/brand/login-poster.jpg`) memenuhi jendela, dan formulir berada di kartu mengambang di kanan dengan logo ATLAS (`assets/brand/logo-atlas3sixty.webp`, latar hitam dibuat transparan). Berlaku juga untuk **Request access**, **Forgot password**, dan halaman tunggu akun. Kartu tidak menutupi teks poster; di bawah lebar 1200 px atau rasio 7:5 poster menjadi pita di atas formulir. Poster dimuat dari satu partial, `views/partials/authPoster.php`. Tes baru di `auth.test.mjs`
- **Favicon**: ikon tab browser memakai pin merah dari logo (`assets/brand/favicon.ico`, ukuran 16, 32, dan 48 px)
- **Logo di sidebar dan ejaan nama**: logo ATLAS tampil di samping nama aplikasi di sidebar; di rel ikon tablet logo menggantikan "A3". Nama ditulis **Atlas 3Sixty** di semua layar, judul tab, laporan, dan email (termasuk nama pengirim)
- **Buku panduan**: nama aplikasi ditulis **Atlas 3Sixty** di sampul, kepala halaman, dan isi buku Admin, Kontributor, dan Pengunjung (versi manual **5.7**). Nama berkas DOCX tidak berubah

Perubahan terbaru — 30 Desember 2026 (belum dirilis)
- **Pencarian global seperti mesin pencari**: mengetik di kotak cari bar atas menampilkan dropdown hasil di bawahnya, dikelompokkan **Tags**, **Scenes**, dan **Observations** dengan sorotan kata kunci. Panah atas/bawah memilih hasil, Enter membuka hasil terpilih (bila daftar belum tampil, Enter menjalankan pencarian dan membuka hasil teratas), Esc atau klik di luar menutup daftar, Ctrl+K memfokuskan kotak cari. Data (`tagController.php?all=1`, `getScenes.php`, `observationController.php`) di-cache 15 detik dan dikosongkan saat ada perubahan data. Kode dipindah dari `js/atlas/router.js` ke `js/atlas/dashboard-page.js`; gaya dropdown ditambah di `css/atlas-pages.css`.
- **19 stub URL lama di root**: satu file per URL di `routes/api.php`, isinya hanya `<?php require __DIR__ . '/index.php';`. `/auth.php` dan endpoint lama tidak 404 lagi di server tanpa rewrite (Nginx, `php -S` tanpa router, Apache tanpa `.htaccess`).
- **Konfigurasi Nginx siap deploy (`deploy/nginx/atlas.conf`)**: memblokir 403 folder/file sensitif (`app/`, `config/`, `database/`, `data/`, `docs/`, `routes/`, `views/`, `outside of program/`, dotfile, `.db`/`.md`/`.log`/`.bak`, skrip di `uploads/`, `tests/`/`tools/`, `router.php`), me-rewrite `/uploads/...` ke `index.php` agar media lewat `ServeUploadController`, menambah gzip, cache 30 hari untuk aset statis, `Cache-Control: no-store` untuk PHP, dan menyembunyikan `X-Powered-By`. Parameter FastCGI ditulis langsung tanpa file include.
- **verifikasi**: `php -l` ke-19 stub bersih; `curl -I http://localhost:8000/auth.php` menjawab **200**, `health.php` **200**, endpoint berlogin **401**, `serveUpload.php` 404 dari controller (bukan 404 server). Keseimbangan kurung blok `deploy/nginx/atlas.conf` diperiksa. Nginx tidak terpasang di mesin pengembangan, jadi `nginx -t` dan uji HTTP lewat Nginx belum dijalankan. Tanpa commit/push.
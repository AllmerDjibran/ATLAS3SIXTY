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
[`docs/BUG_AUDIT_UI_2026-11-12.md`](docs/BUG_AUDIT_UI_2026-11-12.md). Hasil regresi
terakhir: 18 unit JS, 370 pemeriksaan API, dan 51 uji browser — semuanya lulus.

---

## Tech stack

| Lapisan | Teknologi |
| --- | --- |
| Backend | PHP 8.2, endpoint per fitur berbentuk controller JSON (tanpa framework) |
| Database | SQLite lewat PDO (`database/database.db`), foreign key diaktifkan |
| Frontend | Vanilla JS (tanpa build step), dimuat sebagai script biasa |
| Panorama | Pannellum (lokal di `lib/`) |
| Peta | Leaflet (lokal di `lib/`) + tile OpenStreetMap |
| Email laporan | PHPMailer v7.1.1 (lokal di `lib/phpmailer/`, tanpa Composer) |
| PDF laporan | jsPDF (lokal di `lib/`) + font IBM Plex Sans tertanam di `assets/fonts/` untuk teks vektor per halaman A4, tanpa gambar raster dan tanpa pengaturan DPI |
| Data industri | PI Web API lewat curl (`piController.php`) |

Tidak ada Composer maupun `npm install`. Menjalankan = nyalakan server PHP.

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
| **Pengguna** | Khusus admin: daftar akun, tambah akun, ubah role/status, reset password, hapus akun |
| **Pengaturan** | Khusus admin: PI Web API (termasuk ambang stale) dan SMTP laporan |

Navigasi memakai hash route (`#ringkasan`, `#viewer`, `#temuan`, `#tag`, `#tautan`,
`#scene`, `#laporan`, `#prosedur`, `#pengguna`, `#pengaturan`); tiap halaman
didaftarkan lewat `AtlasShell.register()` di `js/atlas/`.

---

## Struktur folder

```
ATLAS 3SIXTY/
├── index.php                 front controller + shell (memilih halaman lewat hash)
├── auth.php                  login, register, logout (termasuk reason=offline), session_check
├── sessionBootstrap.php      sesi + CSRF + security header + sinkron role/status
├── httpResponse.php          helper JSON terpusat (jsonOk/jsonError/httpRespondRows)
├── databaseConnection.php    koneksi SQLite + pembuatan skema + index + migrasi
├── uploadMaintenance.php     referensi uploads + kuota + pembersihan orphan
├── router.php                penjaga path untuk server bawaan PHP
├── .htaccess                 padanan router.php untuk Apache
├── *Controller.php           endpoint JSON per modul (config, observation, tag, pi,
│                             navLink, report, procedures, dashboard)
├── procedureSchema.php       migrasi aditif procedure_runs (dipakai tools/)
├── getAccounts.php           daftar akun (admin only)
├── userManagement.php        aksi tulis akun (admin only)
├── deleteScene.php           hapus scene + nav link/tag/observation terkait (transaksi)
├── tools/                    audit_uploads.php, migrate_procedures.php
├── tests/                    unit JS + integrasi API + e2e browser terisolasi
├── partials/                 head, navbar/shell, login, akun pending, ikon
├── js/atlas/                 UI baru: router, bridge, halaman per rute, Viewer, editor
├── js/frontend/              ikon SVG + penjaga sesi/koneksi (session-idle.js)
├── css/                      style.css (token) + atlas-pages.css + atlas-shell.css
├── lib/                      Pannellum, Leaflet, PHPMailer, html2canvas, jsPDF
├── data/reports/             dokumen laporan (jangan diakses lewat HTTP)
├── database/                 database.db (jangan diakses lewat HTTP)
└── uploads/                  panos/, observations/, datasheets/
```

---

## Menjalankan

### Development (server bawaan PHP)

`router.php` **wajib** disertakan, kalau tidak maka `database/` dan file `.md`
terbuka lewat HTTP:

```bash
cd "ATLAS 3SIXTY"
php -S localhost:8000 router.php
```

Buka `http://localhost:8000/`.

### Tes otomatis

```bash
bash tests/run.sh
```

`tests/api.sh` menyalin aplikasi, database, dan folder uploads ke folder sementara,
lalu menjalankan server di port terpisah (default `8099`). Data asli dan instans yang
sedang berjalan tidak disentuh. Saat ini suite berisi **18 unit test JS** dan **367
pemeriksaan integrasi API**: autentikasi/CSRF/registrasi/lockout/logout, pencabutan sesi,
scene & panorama, tag, nav link, observation & media (termasuk cascade hapus scene),
user management, PI/dashboard, Laporan (CRUD snippet/template/group, dokumen, email
config, lampiran), Prosedur (skor kanonis, snapshot, identitas run), kuota/keamanan
unggahan, blokir router, serta tools audit uploads.

Uji browser memakai Chrome/Edge lewat `tests/e2e/` (tanpa dependensi npm) dan
menjalankan aplikasi pada salinan terisolasi dengan database fixture:

```bash
node --test tests/e2e/auth.test.mjs
node --test tests/e2e/smoke.test.mjs
node --test tests/e2e/scene-layout.test.mjs
node --test tests/e2e/ui-audit.test.mjs
node --test tests/e2e/backend-audit.test.mjs
node --test tests/e2e/reports-audit.test.mjs
node --test tests/e2e/procedures-audit.test.mjs
```

Ketujuh berkas e2e saat ini berisi **51 uji** (login/pending/menu per peran, layout
Scene, alur UI dan backend audit, laporan, prosedur, serta smoke test). Ringkasan
temuan dan status perbaikannya ada di
[`docs/BUG_AUDIT_UI_2026-11-12.md`](docs/BUG_AUDIT_UI_2026-11-12.md); checklist manual
tambahan ada di `TESTING_REPORT.md`. Buku panduan pengguna (untuk Admin,
Kontributor, dan Pengunjung, ditulis tanpa istilah teknis) ada di
[`docs/MANUAL_BOOK.md`](docs/MANUAL_BOOK.md); versi Word untuk dibaca di laptop
atau ponsel ada di
[`docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx`](docs/Buku_Panduan_Pengguna_ATLAS_3SIXTY.docx).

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

Aktifkan **OPcache** di php.ini produksi (`opcache.enable=1`, `opcache.memory_consumption=128`).
Diukur pada salinan terisolasi, OPcache menaikkan throughput `index.php` dari 151 ke
223 rps (+48%, p50 5→3 ms). Untuk `php -S` di Windows/XAMPP:

```bash
php -d zend_extension=php_opcache.dll -d opcache.enable=1 -d opcache.enable_cli=1 -S 0.0.0.0:8000 router.php
```

### Variabel lingkungan (opsional)

| Nama | Fungsi |
| --- | --- |
| `ATLAS_DB_PATH` | Pindahkan `database.db` ke luar web root, mis. `F:/atlas-data/database.db` |
| `ATLAS_DB_JOURNAL` | `delete` memaksa journal mode DELETE (untuk DB di share jaringan); default WAL |
| `ATLAS_PI_PASSWORD` | Password PI Historian diambil dari environment, bukan dari tabel `settings` |
| `ATLAS_UPLOAD_QUOTA_MB` | Batas total penyimpanan `uploads/` dalam MB (default `2048`) |

Skema dan tabel dibuat otomatis saat koneksi pertama, jadi folder kosong pun langsung jalan.

### Backup database (WAL)

Mode default sekarang **WAL** agar pembaca dan penulis tidak saling mengunci. Saat WAL aktif,
perubahan terbaru bisa berada di `database.db-wal`, jadi **jangan hanya menyalin `database.db`**.
Gunakan salah satu cara berikut saat aplikasi berhenti atau dalam jendela tenang:

```bash
sqlite3 database/database.db "VACUUM INTO 'database/database_backup.db'"
```

atau `sqlite3 database/database.db ".backup 'database/database_backup.db'"`.
Kedua perintah menghasilkan satu file konsisten; file `-wal`/`-shm` tidak perlu disalin.
Jika database diletakkan di share jaringan yang tidak mendukung WAL, set
`ATLAS_DB_JOURNAL=delete` dan kembali ke prosedur salin file biasa saat aplikasi berhenti.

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

Agar tautan itu bisa dibuka dari luar, isi setting **Public base URL**
(`settings.rp_public_base`, mis. `https://atlas.example.com/balikpapan`). UI baru tidak
menampilkan field ini; nilai yang sudah tersimpan dipertahankan saat konfigurasi email
disimpan, dan nilai kosong hanya terhapus bila dikirim eksplisit. Bila kosong, alamat
diturunkan dari request yang sedang dibuka — cukup untuk uji lokal, tapi tidak boleh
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
[`docs/OPTIMIZATION_REPORT_2.md`](docs/OPTIMIZATION_REPORT_2.md).

---

## Keamanan

Diterapkan terpusat di `sessionBootstrap.php` yang di-include semua endpoint:

- **CSRF**: token per sesi, wajib untuk semua request selain GET/HEAD/OPTIONS.
  `js/atlas/bridge.js` membungkus `fetch` sehingga header `X-CSRF-Token` terkirim
  otomatis; form native (login/register) memakai field `csrf` tersembunyi, dan logout
  menuntut `?csrf=` sehingga tidak bisa dipicu situs lain.
- **Status HTTP konsisten**: `httpResponse.php` menjadi helper JSON terpusat; error
  memakai 401 (belum login), 403 (peran/status/CSRF), 404 (data hilang), 409
  (konflik), 422 (validasi), 405 (aksi/metode), 413 (kuota upload), 502 (SMTP/PI),
  dan 500 (database) — bukan lagi 200 berisi `status:error`.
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
- **Skrip bantu hanya lewat CLI**: `tools/` dan `tests/fixtures/` menolak eksekusi
  HTTP (404) dan diblokir `router.php`/`.htaccess`, sehingga pesan error atau path
  absolut server tidak bocor.
- **Hak akses selalu dari database**: role dan status disegarkan tiap request, sehingga
  akun yang ditolak atau dihapus langsung kehilangan akses tanpa perlu logout.
- **Akses PI berlapis**: uji koneksi dan detail koneksi (URL, akun, status password)
  hanya untuk admin, sedangkan permintaan batch non-admin dibatasi ke tag PI yang
  terdaftar di aplikasi.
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
  dibersihkan otomatis saat ada unggahan berikutnya; `php tools/audit_uploads.php`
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
- Skema warna = biru (tema terang dan gelap). Sumber kebenaran HANYA design token di blok
  `:root` / `html[data-theme="dark"]` pada `css/style.css` — jangan menambah hex warna baru
  di file CSS/JS lain; warna status (`--amber`/`--danger`/`--success`/`--info`) dan penanda
  posisi (`--accent`) sengaja dipertahankan agar maknanya tidak ikut berubah.

---

## Riwayat versi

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

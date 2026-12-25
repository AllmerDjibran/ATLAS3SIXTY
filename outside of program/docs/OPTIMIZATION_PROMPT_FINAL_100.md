# Prompt Penyempurnaan ATLAS 3SIXTY — Menuju Skor Sempurna 100/100

Gunakan prompt ini untuk sesi eksekusi perbaikan akhir (*Final Enterprise Polish*) pada aplikasi **ATLAS 3SIXTY** (Pertamina HSC RU V Balikpapan).

---

## TUJUAN UTAMA
Meningkatkan seluruh skor sub-sistem yang saat ini berada di nilai **95–98** menjadi **100/100 sempurna**, memastikan aplikasi tahan terhadap lingkungan kilang terisolasi (*air-gapped*), beban ekstrem, kegagalan jaringan eksternal, serta memiliki otomasi pemeliharaan penuh tanpa intervensi manual.

---

## ATURAN ARSITEKTUR & PRINSIP (WAJIB DIPATUHI)
1. **Zero-Dependency Runtime**: Dilarang menambahkan dependensi runtime Composer (`vendor/`) maupun npm (`node_modules/`). Stack tetap: **PHP 8.2 native**, **MySQL PDO**, **Vanilla JS** tanpa build step.
2. **Backward Compatibility**: Jangan merusak kontrak API JSON yang sudah ada (`status: success/error`, format kode error `E-###`, CSRF via `X-CSRF-Token`).
3. **UX & Kontrak Desain**: Tidak boleh ada *breaking changes* pada tampilan yang membingungkan operator/inspektor.
4. **Verifikasi Mandiri**: Setiap perubahan file PHP wajib lolos `php -l`, tes unit JS wajib `23/23 lulus`, dan seluruh link pada manual book wajib valid (`hilang = 0`).

---

## 5 PAKET TUGAS PENYEMPURNAAN (100/100 SCORE)

### PAKET 1: Arsitektur & Keamanan (98 ➔ 100)
1. **Perketat CSP (`script-src` & `connect-src`)**:
   * Pindahkan payload inisialisasi sesi di `index.php` dari script inline mentah ke tag `<script type="application/json" id="atlasSession">` atau gunakan atribut `nonce` per request.
   * Perbarui header CSP di `sessionBootstrap.php`: tambahkan `default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob: https://*.tile.openstreetmap.org`, dan `connect-src 'self'`.
2. **Implementasikan Throttling / Rate-Limiting Berbasis IP**:
   * Pada `sessionBootstrap.php`, buat fungsi pembatas frekuensi request berbasis tabel/file cache ringan di server (misal: maksimal 120 req/menit untuk API umum, 5 req/menit untuk reset password dan registrasi akun baru). Kembalikan kode HTTP `429 Too Many Requests` dengan error code `E-104` saat limit terlampaui.
3. **Kunci Kredensial Default pada Mode Produksi**:
   * Pada `databaseConnection.php`, periksa environment `APP_ENV`. Jika bernilai `production`, tolak eksekusi jika `ATLAS_DB_PASSWORD` kosong atau jika username masih menggunakan default tanpa proteksi.

### PAKET 2: Backend & Controller (96 ➔ 100)
1. **Buat Endpoint Health Check Publik (`health.php`)**:
   * Endpoint mandiri dan ringan untuk Load Balancer dan monitoring server IT Pertamina.
   * Tidak membutuhkan sesi login, namun dibatasi hanya untuk request GET/HEAD.
   * Melakukan verifikasi:
     - Koneksi database MySQL (`SELECT 1`).
     - Izin tulis dan sisa kapasitas penyimpanan folder `uploads/` dan `data/reports/`.
     - Status ekstensi kritis (PDO MySQL, cURL, zlib, gd/exif).
   * Return JSON status 200 `{ "status": "healthy", "timestamp": "...", "db": "ok", "storage": "ok" }` atau 503 jika database terputus.
   * Daftarkan pengecualiannya di `router.php` agar dapat diakses tanpa sesi.
2. **Implementasikan Circuit Breaker pada `piController.php`**:
   * Jika panggilan AVEVA PI Web API mengalami kegagalan koneksi/timeout berturut-turut sebanyak 3 kali, aktifkan status *circuit-trip* selama 60 detik (simpan timestamp kegagalan di cache/settings).
   * Selama circuit aktif, kembalikan respons cepat `status: 'temporary_unavailable'` tanpa membiarkan worker PHP menunggu timeout cURL 25 detik.
3. **Global Uncaught Error Handler**:
   * Pada `httpResponse.php`, daftarkan `set_exception_handler()` dan `set_error_handler()` untuk menangkap `Throwable`/`Error` tak terduga, lalu mengembalikan respons JSON standar berkode `E-500` daripada membiarkan fatal error membocorkan stack trace.

### PAKET 3: Viewer 360° & Visualisasi (95 ➔ 100)
1. **Dukungan Minimap Offline untuk Kilang Air-Gapped**:
   * Pada `js/atlas/map.js`, tambahkan penanganan *tile loading error* pada layer Leaflet.
   * Jika tile OpenStreetMap gagal dimuat (karena jaringan kilang terisolasi dari internet), tampilkan layer grid fallback offline skematik lokal dengan indikator utara dan koordinat relatif, sehingga minimap tidak tampak rusak/blank.
2. **Deteksi WebGL & Fallback Anggun (*Graceful Degradation*)**:
   * Pada `js/atlas/viewer.js`, sebelum memanggil `pannellum.viewer()`, periksa ketersediaan WebGL via `window.WebGLRenderingContext`.
   * Jika GPU/peramban tidak mendukung WebGL, tampilkan pesan informatif ramah: *"Akselerasi 3D WebGL tidak aktif di peramban ini"* dan sediakan mode pratinjau gambar 2D datar beserta daftar hotspot dalam bentuk kartu interaktif.

### PAKET 4: Database & Integritas Data (97 ➔ 100)
1. **Konsolidasi Skema Master Definitif**:
   * Pastikan seluruh perbaikan dari `migrate_mysql_compatibility.sql` dan `migrate_pi_index.sql` (indeks `idx_tags_pi_tag`) sudah terintegrasi rapi di dalam `database/schema_mysql.sql`.
2. **Skrip Otomasi Backup & Rotasi (`tools/backup_database.php`)**:
   * Buat skrip CLI mandiri `tools/backup_database.php` yang dapat dijadwalkan via Windows Task Scheduler / Linux Cron:
     - Melakukan dump database aman (`mysqldump --single-transaction --hex-blob`).
     - Menyimpan file terkompresi dengan format tanggal ke folder backup.
     - Melakukan rotasi otomatis: menghapus file backup yang berusia lebih dari 30 hari.
3. **Manajemen Retensi Log**:
   * Tambahkan parameter/tool pembersihan log historis pada `activityLogController.php` atau skrip maintenance untuk mengarsipkan log yang lebih tua dari 365 hari.

### PAKET 5: Pelaporan / Reports Engine (95 ➔ 100)
1. **Mitigasi Timeout Pengiriman Email Masal**:
   * Pada `reportController.php`, jika penerima email lebih dari 10 alamat, lakukan pengiriman dengan pembagian *chunk* dan perpanjang `set_time_limit(120)` serta tangani kegagalan parsial per penerima agar proses tidak berhenti di tengah jalan.
2. **Validasi Wajib `rp_public_base` di Pengaturan**:
   * Pada `js/atlas/settings-page.js`, berikan peringatan visual jika field URL Publik belum disetel saat SMTP aktif, mencegah tautan email mengarah ke IP privat atau localhost pengirim.
3. **Penyimpanan Riwayat Draf Template Laporan**:
   * Pada tabel `rp_templates`, simpan timestamp dan versi draf terakhir sebelum ditimpa, memungkinkan pemulihan template jika terjadi kesalahan sunting.

---

## VERIFIKASI AKHIR & PEMBARUAN DOKUMENTASI
1. Jalankan `php -l` pada seluruh file PHP untuk memastikan 0 error sintaks.
2. Jalankan `node tests/js/utils.test.js` untuk memastikan seluruh fungsi utilitas lulus.
3. Jalankan `& "C:\Users\allme\AppData\Local\Python\bin\python.exe" docs/tools/build_manual_books.py` untuk mengompilasi ulang seluruh buku panduan per peran (`.md` dan `.docx`) tanpa ada tautan hilang.
4. Perbarui catatan riwayat audit di `docs/SECURITY_AUDIT_2026-11-12.md` atau buat dokumen `docs/FINAL_COMPLIANCE_100.md` yang merangkum pencapaian skor 100/100 di seluruh komponen.

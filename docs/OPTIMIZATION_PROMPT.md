# Prompt Optimasi ATLAS 3SIXTY (3 Fase + Fase 0)

Prompt ini dipakai untuk sesi optimasi efisiensi menyeluruh: database, backend, dan frontend.

---

## KONTEKS PROYEK

Proyek: ATLAS 3SIXTY (`F:\ProgrammingProjects\PERTAMINA\ATLAS 3SIXTY`)

Stack: PHP 8.2 tanpa framework, SQLite + PDO, frontend vanilla JS (SPA berbasis panel/tab), Pannellum untuk panorama, PI Web API untuk data historian. Aplikasi live berjalan di port 8000.

## TUJUAN

Optimasi efisiensi aplikasi menyeluruh (database, backend, frontend) tanpa mengubah tampilan, alur, perilaku, maupun hasil fitur. Target skala: ±10.000 observasi, ribuan scene/tag/nav link, banyak gambar/panorama, data PI, dan ratusan pengguna observasi lapangan.

Masalah yang dilaporkan: masih ada sedikit "ngeframe"/patah-patah saat berpindah halaman.

## ATURAN WAJIB (TIDAK BOLEH DILANGGAR)

1. Balas dalam Bahasa Indonesia.
2. Jangan pernah membaca, menulis, atau memigrasikan `database/database.db` asli. Semua pengujian memakai database terpisah lewat environment variable `ATLAS_DB_PATH`.
3. Jangan menyentuh aplikasi live di port 8000 dan jangan menghentikan prosesnya.
4. Jangan menghapus file untracked milik user (uploads panorama/observation, `data/reports`, `database/bak`, dan file lain yang bukan buatan pengujian). Hapus hanya artefak yang Anda buat sendiri.
5. Jangan commit/push kecuali diminta eksplisit.
6. Hanya ubah kode yang benar-benar Anda pahami. Jika ragu, catat sebagai "perlu keputusan user" dan jangan diubah.
7. Pertahankan UX: id/class DOM, struktur HTML, label, urutan langkah, format respons JSON, nama endpoint, dan pesan pengguna tidak boleh berubah. Optimasi tidak boleh terlihat oleh user.
8. Jangan menambah dependensi baru, framework, atau library.
9. Jangan refactor kode yang tidak terkait masalah efisiensi yang ditemukan.
10. Setiap perubahan harus punya alasan terukur (baseline → after), bukan tebakan.

## FASE 0 — BASELINE DAN PROFILING (lakukan sebelum mengubah apa pun)

1. Jalankan suite tes yang ada dan catat hasilnya sebagai baseline:
   `bash tests/run.sh` (baseline saat ini: 21 lulus JS, 325 lulus API)
2. Buat instance uji terisolasi:
   - Salin proyek memakai bsdtar: `C:/Windows/System32/tar.exe`, kecualikan `database/`, `uploads/`, `.git/`, `data/`. Jangan memakai GNU tar atau Compress-Archive.
   - Arahkan `ATLAS_DB_PATH` ke file DB sementara di folder temp.
   - Jalankan server uji di port selain 8000, misalnya 8101 (sebelum) dan 8102 (sesudah).
3. Buat skrip seed deterministik ke DB sementara: ±300 scene, 10.000 observasi, ±20.000 lampiran observasi, 5.000 tag, 3.000 nav link, beberapa user (`admin`/`TestPass#2026`), riwayat observasi, dan data PI tiruan bila memungkinkan.
4. Ukur baseline di browser (browser-use) untuk:
   - Startup/landing: jumlah request, total byte, waktu sampai Dashboard terlihat, DOMContentLoaded/load.
   - Setiap tab: Viewer, Config, Nav Links, Tag Editor, Observations, Reports, Dashboard, Procedures, Users.
   - Klik ulang tab yang sama (uji cache), perpindahan cepat antar tab, scroll tabel besar.
   - Long task (>50 ms) via `PerformanceObserver('longtask')` dan frame drop via sampling `requestAnimationFrame` selama transisi halaman.

   Baseline terakhir yang tercatat (DB seed di atas): startup 5 request/~79 KB; Nav Links 831 KB/41 ms; Tag Editor 2,73 MB/70 ms; Observations 9,04 MB/761 ms; Reports 11,7 MB/1.382 ms; Dashboard 2 KB/24 ms; startup lama sebelum optimasi 15 request/~9,9 MB. Gunakan angka ini sebagai pembanding, tetapi tetap ukur ulang baseline sendiri.

5. Catat juga query lambat: aktifkan `EXPLAIN QUERY PLAN` untuk query utama (observasi, tag, nav link, scene, dashboard, laporan) pada DB seed.

## FASE 1 — AUDIT SELURUH KODE DAN BUAT CATATAN EFISIENSI (tanpa mengubah kode)

1. Baca seluruh kode yang relevan: semua file PHP di root, `js/frontend/*.js`, `partials/*.php`, `index.php`, `auth.php`, `databaseConnection.php`, `tests/`.
2. Untuk setiap temuan, buat catatan dalam tabel dengan kolom:

   ID | File:baris | Masalah | Usulan perubahan | Dampak yang diharapkan | Risiko | Cara verifikasi

3. Kelompokkan temuan menjadi: Database/Skema/Query, Backend/PHP, Frontend/JS, Aset/Jaringan.
4. Contoh pola yang layak dicari (bukan daftar wajib):
   - Query berulang/N+1, `SELECT *` yang tidak perlu, kolom besar (TEXT/BLOB) ikut ditarik.
   - N+1 pada lampiran/history, COUNT/agregasi berulang, query tanpa indeks, `LIKE '%...%'`.
   - DDL/migrasi berjalan di setiap request, transaksi terlalu lama, session lock ditahan pada GET.
   - Payload JSON besar yang tidak semuanya dipakai UI; endpoint yang bisa digabung/di-cache.
   - Request ganda saat startup/tab switch, cache TTL tidak ada, invalidasi cache berlebihan.
   - DOM dibangun ulang seluruhnya padahal hanya sebagian berubah; render ribuan baris sekaligus.
   - Gambar/panorama/aset berat dimuat sebelum dibutuhkan; tidak ada lazy loading.
   - Event listener terpasang berulang, timer tidak dibersihkan, polling PI terlalu sering.
5. Tandai prioritas: P1 (dampak besar, risiko rendah), P2 (dampak sedang), P3 (mikro-optimasi). Tandai juga temuan yang sengaja TIDAK diubah beserta alasannya.
6. Sertakan perkiraan target perbaikan (mis. startup < 500 KB, switch tab tanpa request bila cache valid).
7. Tampilkan ringkasan catatan ini ke user sebelum masuk Fase 2. Jika ada perubahan berisiko tinggi (mengubah bentuk respons, menghapus field, mengubah alur auth/upload), tanyakan dulu.

## FASE 2 — IMPLEMENTASI OPTIMASI

1. Kerjakan berdasarkan prioritas P1 → P2 → P3. Satu batch kecil per topik, lalu langsung verifikasi.
2. Aturan implementasi:
   - Jangan mengubah kontrak API (nama field, tipe, status code) kecuali aditif dan aman.
   - Jangan mengubah id/class/nama fungsi yang dipakai modul lain; cek referensi dengan grep dulu.
   - Optimasi frontend harus tetap menghasilkan DOM dan perilaku yang sama; gunakan cache, lazy activation, chunked render, debounce, dan dedupe request, bukan mengubah fitur.
   - Optimasi backend harus tetap mengembalikan hasil identik; gunakan indeks, query yang lebih selektif, `session_write_close()` pada GET, dan gate migrasi skema.
   - Setiap penambahan cache wajib punya strategi invalidasi yang jelas (TTL + invalidasi saat mutasi).
3. Setelah setiap batch:
   - `php -l` pada semua file PHP yang diubah.
   - Jalankan `bash tests/run.sh`; tidak boleh ada regresi (target: ≥21 JS, ≥325 API lulus).
   - Jika mengubah perilaku yang tercakup tes, perbarui/tambah tes yang sesuai.
4. Jaga kompatibilitas skema: gunakan `PRAGMA user_version` untuk migrasi sekali jalan, dan `BEGIN IMMEDIATE` + `busy_timeout` agar aman saat banyak worker.
5. Jika sebuah optimasi ternyata tidak terbukti lebih cepat saat diukur, kembalikan perubahan itu dan catat hasilnya. Jangan mempertahankan perubahan berdasarkan asumsi.

## FASE 3 — PENGUJIAN EFISIENSI DAN FUNGSIONALITAS

### A. Pengukuran efisiensi (bandingkan baseline vs sesudah, di instance terisolasi)

1. Waktu load halaman: navigation timing (`responseEnd`, `domContentLoaded`, `load`), waktu sampai konten Dashboard/tab pertama terlihat, dan waktu sampai data tabel terisi.
2. Jumlah request dan total byte saat startup dan saat membuka setiap tab.
3. Klik ulang tab dalam TTL cache: target 0 request data (selain heartbeat auth bila memang ada).
4. Kelancaran navigasi: jumlah long task >50 ms, total durasi long task, dan frame drop saat berpindah tab serta saat scroll tabel 10.000 baris.
5. Waktu respons endpoint utama di server (`getScenes`, `observationController`, `tagController`, `navLinkController`, `dashboardController`, `reportController`) dengan DB seed besar.
6. Uji beban ringan: beberapa request GET paralel untuk memastikan session lock tidak memblokir.

Sajikan hasil dalam tabel Sebelum vs Sesudah (request, byte, ms, long task).

### B. Pengujian fungsional menyeluruh (semua fitur dan subfitur, tanpa bug)

- Login/register/logout, idle timeout, login ganda, CSRF, role admin vs user.
- Viewer: pilih scene, panorama termuat, minimap/kompas, hotspot tag & observation, pencarian tag, data PI tampil dan status stale.
- Config: tambah/edit/hapus scene, upload panorama, nav link editor, observation editor, tag editor, pengaturan PI, pencarian/filter daftar.
- Nav Links, Tag Editor, Observations: muat data besar, edit inline, simpan, hapus, filter, pagination/scroll, konsistensi jumlah baris.
- Reports: pilih template/grup, preview, cetak, simpan ke PDF Library, unduh, unggah/hapus dokumen, email. Ingat: JANGAN klik tombol cetak saat pengujian via MCP karena dialog print memblokir browser-use; verifikasi jalur cetak lewat fungsi/endpoint yang sama tanpa membuka dialog.
- Procedures: mulai sesi, checklist, timer, simpan langkah, task editor, enrollment.
- Dashboard: kartu statistik, grafik, active users, refresh.
- Users: tambah, edit role/status, reset password, hapus, pencarian, pagination.
- Pastikan konsol browser bebas error dan tidak ada respons 4xx/5xx tak terduga.

### C. Kriteria lulus

- Semua tes otomatis lulus tanpa regresi.
- Startup dan perpindahan tab tidak lebih lambat dari baseline; idealnya jauh lebih ringan.
- Tidak ada long task besar saat berpindah tab pada data 10.000 baris.
- Semua fitur/subfitur di atas berfungsi sama seperti sebelum optimasi.
- Tidak ada perubahan visual/UX yang bisa dikenali user.

### D. Jika ada bug/regresi

Perbaiki, ulangi pengujian terkait, dan catat di laporan.

## KETENTUAN TEKNIS PENGUJIAN UI (browser-use)

- `evaluate_script` wajib berupa function declaration, misalnya: `function() { ... }`.
- Jangan klik tombol print/cetak.
- Cookie browser berlaku per host, bukan per port. Jika menguji dua instance di `127.0.0.1:8101` dan `127.0.0.1:8102`, login ulang setelah berpindah origin, atau gunakan host berbeda (`127.0.0.1` vs `localhost`).
- Login form bisa dikirim dengan `document.getElementById('loginForm').requestSubmit()`.
- Halaman di browser otomatis bisa berstatus hidden sehingga `requestAnimationFrame` berhenti; perhitungkan ini saat memeriksa render bertahap (chunk). Verifikasi jumlah data via label/atribut, bukan hanya jumlah node yang sempat dirender.
- Hentikan server uji berdasarkan PID yang mendengarkan port (`netstat -ano`), jangan mematikan proses port 8000.

## PEMBERSIHAN

1. Hentikan hanya server uji (8101/8102) dan hapus folder/DB/log/skrip seed sementara yang Anda buat.
2. Pastikan uploads user, `data/reports`, `database/bak`, dan database asli tidak berubah.
3. Pastikan aplikasi live di port 8000 tetap berjalan dan tidak tersentuh.
4. Tampilkan `git status` dan pastikan tidak ada file uji yang tertinggal di repo.

## FORMAT LAPORAN AKHIR

1. Ringkasan perubahan per lapisan (Database, Backend, Frontend, Aset).
2. Tabel catatan Fase 1: temuan P1/P2/P3, apa yang dikerjakan, apa yang sengaja dilewati + alasan.
3. Tabel metrik Sebelum vs Sesudah (startup, tiap tab, klik ulang, long task, waktu endpoint).
4. Hasil pengujian fungsional per fitur/subfitur (lulus/gagal + catatan).
5. Hasil suite otomatis (jumlah lulus/gagal) dan lint PHP.
6. Risiko/keterbatasan yang tersisa dan rekomendasi lanjutan.
7. Konfirmasi kebersihan: live port 8000 utuh, DB asli utuh, file user utuh, artefak uji dihapus.
8. Jangan commit kecuali diminta.

## TAMBAHAN (disarankan)

- Mulai dari optimasi berisiko rendah dengan dampak besar (startup request, query tanpa indeks, render ribuan baris, cache TTL, lazy load) sebelum mikro-optimasi.
- Selalu ukur sebelum dan sesudah setiap batch; simpan angka mentah agar bisa dibandingkan.
- Utamakan solusi sederhana (cache, indeks, dedupe, chunked render) dibanding arsitektur baru.
- Jika satu perubahan menyentuh lebih dari 3 modul, pecah menjadi batch lebih kecil.
- Sediakan rollback plan per batch (`git diff` per file) agar mudah dibatalkan bila metrik memburuk.
- Perhatikan memori: hindari menyimpan salinan besar data (JSON 9 MB) berlapis-lapis di JS.
- Pastikan optimasi tetap aman untuk ratusan pengguna: tidak ada cache global di server yang membocorkan data antar user/role.

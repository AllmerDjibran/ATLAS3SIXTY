# Prompt Optimasi ATLAS 3SIXTY — Ronde 2 (Efisiensi Lanjutan)

Prompt ini untuk sesi optimasi lanjutan setelah ronde 1 (v14.6.0). Fokus ronde ini:
**membaca seluruh kode, menemukan alur yang bisa disederhanakan/dipercepat tanpa
mengubah hasil, mengimplementasikannya, lalu membuktikan halaman lebih cepat dimuat,
navigasi lebih lancar, dan seluruh fitur/subfitur tetap bekerja sesuai tujuannya.**

Ronde ini juga harus membuktikan **kesiapan operasi 24/7 dengan data besar dan banyak
pengguna**: simulasi request berulang/paralel, data hingga ratusan ribu baris, dan
ribuan pengguna aktif. Hasil uji beban wajib disertai **kapasitas aman** dan **solusi
untuk setiap bottleneck** yang ditemukan — bukan hanya angka benchmark.

---

## KONTEKS PROYEK

- Proyek: ATLAS 3SIXTY, `F:\ProgrammingProjects\PERTAMINA\ATLAS 3SIXTY`
- Stack: PHP 8.2 tanpa framework, SQLite + PDO, vanilla JS tanpa build step,
  Pannellum, Leaflet, PHPMailer lokal, PI Web API lewat `piController.php`.
- Aplikasi live berjalan di port 8000 (jangan disentuh).
- Baseline ronde 1 (v14.6.0, DB seed 300 scene / 10.000 observation / 5.000 tag /
  3.000 nav link): startup 32 request / 0,99 MB, Dashboard 114 ms, 1.963 node DOM,
  0 long task; klik ulang tab 0 request; scroll 10.000 baris 0 frame drop.
  Angka ini adalah titik awal ronde 2, **bukan** hasil akhir yang boleh diklaim.
- Ronde 1 sudah menerapkan: virtual scroll Data Manager, `atlasLoadScenes()` dedupe +
  TTL 30 dtk, cache Reports, WAL + `busy_timeout`, DDL digate `PRAGMA user_version`,
  `session_write_close()` pada GET, kompresi + cache aset, penundaan panorama/Config,
  pause polling PI saat tab hidden. Jangan mengulang optimasi itu tanpa bukti masih
  menjadi bottleneck.

---

## PRINSIP PRIORITAS: 5 V BIG DATA

Setiap temuan Fase 1, urutan pengerjaan Fase 2, dan metrik Fase 3 dinilai dengan
lima lensa berikut. Urutannya bukan sekadar daftar: **Value menentukan apakah suatu
optimasi layak dikerjakan, sedangkan Veracity adalah syarat yang tidak boleh
dikorbankan.**

| V | Arti di ATLAS 3SIXTY | Contoh peluang | Metrik utama |
| --- | --- | --- | --- |
| **Volume** | Ukuran data yang dipindah, disimpan, dirender, atau diunggah | payload observation 20 MB, 10.000 baris DOM, duplikasi data, JSON/aset besar, lampiran media | byte respons, request, node DOM, heap, ukuran DB |
| **Velocity** | Kecepatan aliran data dan respons terhadap user | startup, aktivasi tab, polling PI, request berurutan yang bisa paralel, N+1, session lock | ms (TTFB/load/Dashboard), long task, frame drop, request/detik |
| **Variety** | Keragaman bentuk dan jalur data | JSON, SQLite, panorama, foto/video, PDF, email, PI, endpoint yang tumpang tindih | jumlah jalur/duplikasi, waktu per jalur, konsistensi format |
| **Veracity** | Kebenaran, kesegaran, dan keutuhan data | cache basi, race ganti scene/marker, data ganda, validasi hilang, error tertutup | 0 data salah, 0 error console, jumlah baris cocok DB, hasil identik antar jalur |
| **Value** | Manfaat nyata bagi user lapangan/operator | mempercepat alur yang benar-benar dipakai (Viewer, Config, Data Manager, Reports), bukan mikro-optimasi | dampak pada alur kerja, prioritas P1/P2 |

Aturan penerapan 5 V:

1. **Veracity tidak boleh turun** demi Volume/Velocity. Cache yang membuat data basi,
   race yang menimpa scene baru, atau baris ganda adalah kegagalan, bukan optimasi.
2. **Value menentukan prioritas.** Optimasi yang tidak terasa pada alur kerja user
   diturunkan ke P3, sekalipun angkanya terlihat bagus di benchmark.
3. **Volume dan Velocity adalah target utama** ronde ini: kurangi byte/request/DOM dan
   persingkat waktu sampai layar pertama berguna.
4. **Variety dikurangi bila aman**: gabungkan jalur yang duplikat, satukan format
   keluaran, dan hapus kode yang menangani kasus yang tidak ada — selama hasil identik.
5. Jika dua usulan setara, pilih yang **paling sederhana** dan yang paling banyak
   **menghapus kode/jalur**, bukan yang paling banyak menambah cache/abstraksi.
6. Setiap temuan wajib menyebut V mana yang diperbaiki dan V mana yang harus dijaga
   (contoh: "Velocity naik, Veracity dijaga dengan invalidasi saat mutasi").

---

## ATURAN WAJIB (TIDAK BOLEH DILANGGAR)

1. Balas dalam Bahasa Indonesia.
2. Jangan pernah membaca, menulis, atau memigrasikan `database/database.db` asli.
   Semua pengujian memakai database terpisah lewat environment variable `ATLAS_DB_PATH`.
3. Jangan menyentuh aplikasi live di port 8000 dan jangan menghentikan prosesnya.
4. Jangan menghapus file untracked milik user (uploads panorama/observation,
   `data/reports`, `database/bak`, `docs/`, dan file lain yang bukan buatan pengujian).
   Hapus hanya artefak yang Anda buat sendiri.
5. Jangan commit/push kecuali diminta eksplisit.
6. Hanya ubah kode yang benar-benar Anda pahami. Jika ragu, catat sebagai
   "perlu keputusan user" dan jangan diubah.
7. **Hasil yang sama adalah syarat mutlak.** Perubahan alur diperbolehkan selama
   output, DOM yang terlihat, teks, urutan langkah, status, dan efek sampingnya
   identik untuk input yang sama. Perubahan yang terlihat user (visual, label,
   kontrak JSON, status code, alur auth/upload) harus diajukan dulu.
8. Jangan menambah dependensi baru, framework, library, atau build step.
9. Jangan refactor kode yang tidak terkait efisiensi/simplifikasi yang ditemukan.
10. Setiap perubahan harus punya alasan terukur (baseline → after), bukan tebakan.
    Jika tidak terbukti lebih cepat/lebih sederhana, kembalikan perubahan dan catat.
11. Pertahankan area beku: keluaran Reports (preview/print/PDF/email harus identik),
    perilaku Pannellum, prosedur simulasi, sesi/CSRF, dan keamanan unggahan.
12. Jangan mengejar "cepat" dengan mengorbankan kebenaran: jangan menambah cache
    global yang membocorkan data antar user/role, jangan menunda data yang terlihat
    di layar pertama, jangan menghilangkan validasi/otorisasi.

### Ketentuan teknis pengujian UI

- `evaluate_script` (browser-use) wajib berupa function declaration, mis.
  `function() { ... }`.
- Jangan klik tombol print/cetak (dialog print memblokir otomasi). Verifikasi jalur
  print/PDF lewat fungsi atau endpoint yang sama tanpa membuka dialog.
- Cookie browser berlaku per host, bukan per port. Login ulang setelah berpindah origin.
- Hentikan server uji berdasarkan PID yang mendengarkan port (`netstat -ano`),
  jangan mematikan proses port 8000.
- Salin proyek memakai `C:/Windows/System32/tar.exe` (bsdtar), bukan GNU tar atau
  Compress-Archive. Kecualikan `database/`, `uploads/`, `.git/`, `data/`.

---

## FASE 0 — BASELINE DAN PETA KODE (singkat, wajib sebelum mengubah kode)

Tujuan: memastikan ronde 2 diukur dari kondisi nyata, bukan dari angka lama.

1. Jalankan `bash tests/run.sh` dan catat hasilnya sebagai baseline fungsional.
2. Buat instance uji terisolasi (port selain 8000, mis. 8111) dan DB sementara
   lewat `ATLAS_DB_PATH`.
3. Seed data deterministik dan bisa diulang, dalam tiga tier:
   - **Tier A (regresi cepat)**: 300 scene, 10.000 observation, 20.000 lampiran,
     5.000 tag, 3.000 nav link.
   - **Tier B (wajib, mendekati produksi)**: 1.000 scene, 100.000 observation,
     200.000 lampiran (metadata; file media boleh dummy kecil), 20.000 tag,
     10.000 nav link, beberapa akun tiap role, riwayat observation, data PI tiruan.
   - **Tier C (opsional, batas atas)**: 2.000 scene, 500.000 observation,
     1.000.000 lampiran, 50.000 tag, 25.000 nav link — hanya bila hardware dan
     waktu memungkinkan.
   Gunakan beberapa file panorama nyata yang dipakai bersama oleh banyak scene agar
   uji tidak menghabiskan disk. Catat ukuran DB dan jumlah file setelah seed.
4. Ukur baseline (3 kali, ambil median) untuk:
   - startup cold cache dan warm cache: TTFB, DOMContentLoaded, load, waktu sampai
     Dashboard/tab pertama terlihat, waktu sampai main thread idle;
   - request count + total byte saat startup dan saat membuka tiap tab;
   - waktu aktivasi tiap tab, klik ulang dalam TTL, dan perpindahan cepat antar tab;
   - long task >50 ms (jumlah + total durasi), frame drop saat transisi dan saat
     scroll tabel 10.000 baris, jumlah node DOM, dan heap;
   - waktu respons endpoint utama (`getScenes`, `observationController`,
     `tagController`, `navLinkController`, `dashboardController`,
     `reportController`, `piController`) di DB seed besar.
5. Buat peta kode ringkas: urutan script, global state, event listener per modul,
   peta panggilan fetch, dan query DB utama. Simpan sebagai catatan kerja (boleh di
   chat; jangan menambah file permanen di repo kecuali diminta).
6. Simpan angka mentah baseline (JSON/log) agar bisa dibandingkan setelah Fase 2.
7. Ukur **baseline beban ringan** pada Tier A dan Tier B: 10 dan 25 koneksi paralel
   selama 60 detik untuk endpoint baca utama (detail skenario di Fase 4). Ini menjadi
   pembanding "sebelum" untuk throughput, p95, dan error rate.
8. Catat spesifikasi mesin uji (CPU, RAM, disk, OS, versi PHP/Apache/browser) karena
   kapasitas hanya bermakna bila hardware-nya disebutkan.

---

## FASE 1 — AUDIT SELURUH KODE DAN CATATAN EFISIENSI

Baca seluruh kode yang relevan: semua PHP di root, `partials/`, `js/frontend/`,
`css/`, `tests/`, `tools/`, `router.php`, `.htaccess`, `databaseConnection.php`,
`sessionBootstrap.php`, dan konfigurasi. Untuk setiap temuan, buat catatan dengan
kolom:

`ID | File:baris | V | Kategori | Masalah | Usulan (alur/simplifikasi) | Hasil yang harus tetap sama | Dampak yang diharapkan | Risiko | Cara verifikasi`

Kolom **V** berisi satu atau lebih label 5 V yang relevan (mis. `Velocity+Volume`,
`Variety`, `Veracity`), dan setiap usulan wajib menjelaskan V mana yang diperbaiki
serta V mana yang harus dijaga.

Kategori yang dicari (bukan daftar wajib):

- **Alur & duplikasi**: request ganda, fetch berurutan yang bisa paralel, perhitungan
  berulang, invalidasi cache berlebihan, render ulang seluruh DOM untuk perubahan
  kecil, event listener terpasang berulang, state global yang bisa disederhanakan.
- **Simplifikasi**: kode mati, helper duplikat, cabang yang saling menutupi,
  kompatibilitas lama yang tak terpakai, parameter tidak dipakai, logika yang bisa
  diganti satu panggilan standar tanpa mengubah hasil.
- **Data & query**: N+1, `SELECT *`, kolom besar yang tidak dipakai, indeks hilang,
  COUNT/agregasi berulang, transaksi terlalu lama, query per baris pada bulk.
- **Render & DOM**: `innerHTML` besar, layout thrash/forced reflow, pengukuran layout
  di dalam loop, ribuan listener, kurang event delegation, animasi yang memicu layout.
- **Jaringan & cache**: payload yang tidak dipakai UI, TTL terlalu agresif/terlalu
  longgar, tidak ada invalidasi, request yang bisa digabung, polling berlebihan,
  kompresi/cache aset, urutan preload.
- **Startup & aset**: script eager yang tidak dibutuhkan di layar pertama, pekerjaan
  berat di `DOMContentLoaded`, library berat dimuat sebelum dibutuhkan, gambar besar
  tanpa dimensi/lazy.
- **Ketahanan yang memengaruhi performa**: race yang memicu retry/error berulang,
  promise tanpa penanganan, timer yang tidak dibersihkan, kebocoran memori.
- **Skalabilitas & konkurensi**: session lock, transaksi tulis panjang, `SQLITE_BUSY`,
  cache global yang tercampur antar user, polling PI tanpa coalescing, upload paralel,
  pertumbuhan file/log/WAL, serta titik yang macet bila data atau jumlah user naik
  10–100×. Setiap temuan sebutkan batas aman saat ini dan solusinya.

Tandai prioritas (selalu pertimbangkan 5 V dan jangan menurunkan Veracity):

- **P1** — memperbaiki **Velocity/Volume** secara signifikan pada alur yang bernilai
  tinggi (Value), risiko rendah, hasil mudah dibuktikan, dan Veracity tetap terjaga.
- **P2** — dampak sedang, atau butuh perubahan alur internal; Value jelas tetapi
  verifikasinya lebih panjang.
- **P3** — mikro-optimasi/simplifikasi kecil, atau perbaikan yang belum terbukti
  terasa oleh user (Value rendah).

Tandai juga temuan yang **sengaja tidak diubah** beserta alasannya (mis. berisiko
menurunkan Veracity, mengubah kontrak, atau Value-nya tidak sebanding).

Aturan audit:

- Setiap usulan harus menyebutkan **hasil yang harus tetap sama** (contoh: "jumlah
  baris, teks, urutan, status, dan file yang dihasilkan identik").
- Jika satu perubahan menyentuh >3 modul, pecah menjadi batch lebih kecil.
- Jika usulan mengubah kontrak API, alur auth/upload, atau tampilan, tandai
  "perlu keputusan user" dan jangan langsung dikerjakan.
- Cari peluang **menghapus** kode, bukan hanya menambah cache/abstraksi. Solusi paling
  sederhana yang mencapai hasil sama lebih diutamakan.
- Tunjukkan ringkasan catatan ke user sebelum Fase 2: top 10 peluang, perkiraan
  dampak, risiko, dan daftar yang butuh keputusan. Tunggu keputusan untuk item
  berisiko tinggi; item P1 yang aman boleh lanjut.

---

## FASE 2 — IMPLEMENTASI

1. Kerjakan P1 → P2 → P3, satu batch kecil per topik, lalu verifikasi langsung.
   Dalam prioritas yang sama, urutkan berdasarkan **Value** lebih dulu, lalu
   **Velocity/Volume**; tolak perubahan yang menaikkan salah satunya dengan
   mengorbankan **Veracity**. Kurangi **Variety** (jalur/kode duplikat) bila hasilnya
   identik.
2. Untuk setiap batch:
   - jelaskan alur lama vs baru secara singkat dan mengapa hasilnya sama;
   - `php -l` untuk file PHP yang berubah dan `node --check` untuk JS;
   - jalankan `bash tests/run.sh` (target: tidak ada regresi; tambah tes bila
     perilaku yang tercakup tes berubah);
   - ukur ulang metrik yang relevan; jika tidak membaik, kembalikan perubahan.
3. Jaga kontrak: nama endpoint/field, status code, pesan pengguna, id/class DOM,
   urutan langkah, dan format file tidak berubah kecuali disetujui user.
4. Cache baru wajib punya strategi invalidasi yang jelas (TTL + invalidasi saat
   mutasi) dan tidak boleh membocorkan data antar user/role.
5. Setiap perubahan harus mempertimbangkan konkurensi: transaksi tulis sesingkat
   mungkin, file I/O di luar transaksi, retry/backoff untuk `SQLITE_BUSY`, jangan
   menahan session lock pada GET, dan jangan menambah lock global pada hot path.
   Jika bottleneck hanya bisa diselesaikan dengan arsitektur baru (mis. database
   client-server, Redis, queue, object storage), catat sebagai **keputusan user**
   dan jangan dipaksakan di ronde ini.
6. Jangan menunda pemuatan data yang langsung terlihat; yang boleh ditunda hanya
   yang belum dibutuhkan (mis. tab tersembunyi, preview/pick orientation).
7. Simpan rollback plan per batch (file apa saja yang berubah; tanpa commit).
8. Di akhir Fase 2, perbarui README (bagian kinerja/versi) hanya setelah semua
   verifikasi lulus dan angkanya final.

---

## FASE 3 — PENGUJIAN EFISIENSI DAN FUNGSIONALITAS

### A. Efisiensi (bandingkan baseline ronde 2 vs sesudah)

Sajikan tabel Sebelum vs Sesudah:

1. **Load halaman** (cold dan warm, median 3 run): TTFB, DOMContentLoaded, load,
   waktu sampai Dashboard/tab pertama terlihat, dan waktu sampai main thread idle.
2. **Request & byte**: startup dan setiap tab; klik ulang tab dalam TTL (target 0
   request data selain heartbeat auth); perpindahan cepat antar tab.
3. **Kelancaran navigasi**: jumlah/total long task >50 ms, frame drop, jumlah node
   DOM, dan heap saat transisi serta saat scroll 10.000 baris.
4. **Endpoint**: median waktu respons dan ukuran payload untuk endpoint utama pada
   DB seed besar.
5. **Beban ringan**: beberapa GET paralel untuk memastikan session lock tidak
   memblokir; tidak ada respons 5xx/timeout.
6. **Stabilitas**: buka-tutup tab berulang (mis. 3 siklus) untuk mendeteksi
   pertumbuhan memori/listener yang tidak dibersihkan.

**Pembacaan hasil dengan 5 V.** Setiap angka di atas harus dikaitkan ke V yang
relevan, dan hasilnya dilaporkan per V:

| V | Yang dibuktikan | Bukti yang dikumpulkan |
| --- | --- | --- |
| Volume | data yang dipindah/dirender lebih kecil | byte respons, jumlah request, node DOM, heap, ukuran payload per tab |
| Velocity | aliran data dan respons lebih cepat | TTFB/DCL/load/Dashboard, aktivasi tab, long task, frame drop, waktu endpoint |
| Variety | jalur/format data lebih sedikit dan konsisten | jumlah endpoint/jalur duplikat yang dihapus, hasil identik antar jalur (mis. preview vs PDF vs email) |
| Veracity | data tetap benar dan segar | jumlah baris UI == DB, tidak ada duplikat, cache terinvalidasi setelah mutasi, hasil 3 run konsisten, 0 error console |
| Value | perbaikan terasa pada alur kerja nyata | metrik pada layar/tab yang benar-benar dipakai lebih dulu, bukan hanya benchmark sintetis |

**Uji Veracity wajib** (jangan hanya mengandalkan angka cepat):

- bandingkan jumlah baris/objek di UI dengan hasil query DB pada data seed;
- lakukan mutasi (tambah/edit/hapus) lalu pastikan cache yang terkait langsung
  menampilkan data terbaru tanpa reload penuh;
- ulangi navigasi dan aksi yang sama 3 kali; hasil, urutan, dan pesan harus identik;
- ganti scene/tab cepat berkali-kali; pastikan tidak ada data/marker scene lama
  yang tertinggal atau menimpa scene baru;
- bandingkan keluaran Reports antar jalur (preview, PDF, email) bila tersentuh;
- pastikan tidak ada request 4xx/5xx tak terduga atau error console.

Target kelulusan (relatif terhadap baseline ronde 2):

- startup dan aktivasi tab **tidak lebih lambat**; minimal satu metrik utama
  (byte startup, waktu Dashboard, atau long task) membaik secara signifikan;
- tidak ada long task besar saat berpindah tab pada data 10.000 baris;
- navigasi tab terasa mulus (tidak ada frame drop yang terlihat pada transisi);
- tidak ada regresi fungsional.

### B. Fungsional (semua fitur dan subfitur)

Uji di instance terisolasi dengan DB seed besar. Untuk setiap butir, hasil harus
sesuai tujuan fitur, tanpa error console, dan tanpa 4xx/5xx tak terduga.

- **Auth**: register → pending, login pending, persetujuan admin, login/logout,
  idle timeout, login ganda (sesi lama ditendang), CSRF ditolak tanpa token,
  matriks role admin/contributor/visitor.
- **Viewer**: pilih scene, panorama termuat, dropdown scene, minimap, kompas,
  hotspot tag & observation, pencarian tag, nilai PI tampil, indikator stale,
  ganti scene cepat berkali-kali.
- **Config**: tambah/edit/hapus scene, upload/ganti panorama, EXIF, north offset,
  nav link editor, observation editor, tag editor, pengaturan PI, pencarian/filter.
- **Nav Links / Tag Editor / Observations**: muat data besar, edit inline/modal,
  staging + Save All + Discard, filter, pencarian, scroll, ekspor CSV, konsistensi
  jumlah baris, layout kartu di layar sempit.
- **Reports**: template/grup, preview, generate ulang, print/PDF lewat jalur yang
  sama **tanpa membuka dialog print**, simpan/unduh PDF Library, unggah/hapus
  dokumen, email (config + kirim), konsistensi hasil antar jalur.
- **Procedures**: daftar skenario, mulai sesi, checklist, timer, simpan langkah,
  task editor (tambah/hapus baris tidak menghilangkan isian), evaluasi skor,
  enrollment/riwayat, abandon.
- **Dashboard**: KPI, kartu statistik, grafik/aktivitas, refresh, data setelah
  aktivitas fitur lain.
- **Users**: tambah, edit role/status, reset password, hapus, pencarian, pagination,
  validasi idle 0 menit.
- **Lintas fitur**: tema terang/gelap, responsif 360/768/1280/1920 tanpa overflow,
  logout, akses tanpa login, akses role yang tidak berhak, empty state, data 10.000
  baris, dan error jaringan yang ditangani dengan pesan wajar.

### C. Kriteria lulus

- Semua tes otomatis lulus tanpa regresi.
- Semua butir fungsional di atas lulus.
- Tidak ada perubahan visual/UX yang bisa dikenali user.
- Tidak ada error console maupun respons 4xx/5xx tak terduga.
- Hasil Reports (preview, PDF, email) tetap identik seperti area beku.
- **Veracity**: tidak ada data basi/ganda/hilang setelah mutasi, jumlah baris cocok
  DB, hasil berulang konsisten, dan urutan/nilai tidak berubah.
- **Value**: perbaikan terukur pada alur yang benar-benar dipakai user (Viewer,
  Config, Data Manager, Reports), bukan hanya pada benchmark sintetis.

### D. Jika ada bug/regresi

Perbaiki, ulangi pengujian terkait, tambahkan tes regresi bila memungkinkan, dan
catat di laporan (gejala, akar masalah, perbaikan, bukti).

---

## FASE 4 — UJI BEBAN, SKALA DATA, DAN KETAHANAN 24/7

Tujuan fase ini bukan sekadar "lulus", tetapi mengetahui **batas aman aplikasi**,
**kapasitas riil pada hardware uji**, dan **solusi untuk setiap bottleneck** agar
aplikasi layak dipakai 24/7 dengan data besar dan banyak pengguna.

> Catatan penting: server bawaan PHP (`php -S`) hanya satu worker dan tidak mewakili
> kapasitas produksi. Uji beban wajib memakai stack mendekati produksi (Apache +
> opcache, atau php-fpm bila tersedia). Jika hanya ada server bawaan, hasilnya
> dilabeli "batas dev server" dan tidak boleh diklaim sebagai kapasitas produksi.

### A. Model beban dan target kapasitas

1. Bedakan **total user terdaftar**, **user aktif**, **koneksi paralel**, dan
   **request/detik (RPS)**. Jangan menyamakan "1.000 user" dengan "1.000 koneksi".
2. Gunakan Little's Law untuk menerjemahkan user menjadi beban:
   `RPS ≈ jumlah user aktif ÷ think time rata-rata`.
   Contoh: 1.000 user aktif dengan think time 30 detik ≈ 33 RPS; puncak 3× ≈ 100 RPS.
3. Tetapkan target ronde ini secara eksplisit, minimal:
   - throughput yang dibutuhkan untuk skenario user di atas + **headroom 50%**;
   - p95 endpoint baca ≤ 500 ms dan p95 endpoint tulis ≤ 1.000 ms pada target RPS
     dan Tier B (atau jelaskan bila hardware tidak sanggup);
   - error 0% untuk 5xx dan 0 `SQLITE_BUSY` yang sampai ke user;
   - UI tetap dapat dinavigasi (tidak freeze) saat beban target berjalan.
4. Jika target tidak tercapai, laporkan **kapasitas riil** dan apa yang menjadi
   pembatas — jangan menaikkan angka target agar terlihat lulus.

### B. Skenario uji beban wajib

| # | Skenario | Beban / durasi | Yang diukur |
| --- | --- | --- | --- |
| 1 | **Read-heavy ramp** (`getScenes`, observation list, tag all, nav link, dashboard) | 10 → 25 → 50 → 100 → 200 koneksi; 60–120 dtk per langkah | throughput, p50/p95/p99, error rate, CPU/RAM |
| 2 | **Repeat/cached** (tab dan endpoint yang sama berulang) | 50 koneksi; 3 menit | request data yang benar-benar dikirim, load server, konsistensi |
| 3 | **Write contention** (single/bulk observation, save tag/nav) | 5 → 10 → 25 penulis paralel; 2–5 menit | `SQLITE_BUSY`, latensi tulis, antrean lock, data tersimpan benar |
| 4 | **Mixed 80/20** (baca/tulis sesuai pola pemakaian) | target RPS; 10 menit | kestabilan gabungan, error, latensi |
| 5 | **Session concurrency** | 1 sesi dengan 5 request paralel + 50 sesi berbeda | pengaruh session lock, waktu respons per sesi |
| 6 | **Login/logout storm** | 10–25 login paralel berulang | lockout, pertumbuhan file sesi, error 5xx |
| 7 | **Upload paralel** (media kecil–sedang; panorama bila aman) | 5 → 10 unggahan bersamaan | I/O disk, kuota, file orphan, waktu unggah |
| 8 | **Reports berat** (preview/generate/PDF simpan; email ke SMTP sink lokal) | 3–5 permintaan bersamaan | memori, waktu, antrean, file tersimpan benar |
| 9 | **PI lambat/gagal** (mock timeout/error) | 50 viewer paralel | lonjakan retry, coalescing, status stale, error console |
| 10 | **Soak 24/7** | target RPS pada Tier B; 1–2 jam | memori, file descriptor, WAL/disk, sesi, file orphan |
| 11 | **Pemulihan** | restart server saat/after beban; backup saat beban | integritas DB (`PRAGMA integrity_check`), restore, data hilang/tidak |

Aturan keamanan uji: hanya pada instance + DB terisolasi; jangan pernah mengarah ke
port 8000 atau DB asli; jangan mengirim email nyata; hentikan uji jika disk <20%
atau mesin mulai swap; bersihkan data uji setelah selesai.

### C. Alat dan metode (tanpa dependensi baru)

- Gunakan **Node.js bawaan** (`http`/`https`) atau **PHP CLI + curl_multi**/bash+curl
  untuk load generator. Periksa dulu apakah `ab`, `wrk`, atau `hey` sudah terpasang;
  jangan menginstal alat baru.
- Simulasikan **virtual user** dengan think time, bukan hanya loop tanpa jeda.
  Gunakan cookie jar/sesi berbeda per virtual user; untuk uji tulis siapkan token
  CSRF per sesi.
- Jalankan browser/CDP di samping load generator untuk mengukur **navigasi UI saat
  server dibebani** (aktivasi tab, long task, error console), bukan hanya endpoint.
- Kumpulkan metrik: p50/p95/p99, throughput, kode error, CPU/RAM/disk/network,
  log Apache/PHP, jumlah `SQLITE_BUSY`, query lambat, dan statistik opcache.
- Ulangi setiap langkah minimal 2–3 kali atau laporkan variansinya; sebutkan
  spesifikasi mesin dan konfigurasi server.

### D. Kriteria lulus uji beban

- 0 respons 5xx pada beban target; 0 `SQLITE_BUSY` yang terlihat user; error rate
  <0,5% di luar 4xx yang memang disengaja (uji negatif).
- Throughput memenuhi target Little's Law + headroom; p95 baca/tulis sesuai target.
- UI tetap responsif saat beban target: tidak freeze, aktivasi tab wajar, konsol bersih.
- Soak 1–2 jam: pertumbuhan memori <10%, tidak ada kebocoran file descriptor,
  pertumbuhan WAL/disk/log terkendali, tidak ada file orphan atau sesi menumpuk.
- Pemulihan: `PRAGMA integrity_check` OK, backup dapat direstore, tidak ada data hilang.
- Semua fitur pada matriks fungsional tetap lulus saat beban sedang/menengah.

### E. Analisis bottleneck dan solusi (wajib)

Setiap bottleneck yang muncul harus dianalisis sampai akar masalah, lalu diberi
solusi. Sajikan tabel:

`Gejala | Bukti | Akar masalah | Solusi | Perkiraan dampak | Usaha/risiko | Status`

Contoh arah solusi yang boleh dipertimbangkan (pilih berdasarkan bukti, bukan asumsi):

- **Baca lambat / CPU tinggi**: indeks yang tepat, kurangi payload/kolom, pagination
  atau virtual scroll, cache dengan invalidasi, kompresi/ETag, hindari render ulang.
- **Tulis lambat / `SQLITE_BUSY`**: transaksi sesingkat mungkin, batch update,
  file I/O di luar transaksi, retry dengan backoff + jitter, antrean penulis tunggal,
  dan hindari menulis baris "hot" yang sama dari banyak request.
- **Session lock**: pastikan GET memanggil `session_write_close()`, uji request
  paralel dalam satu sesi, dan catat bila perlu session storage terpusat (Redis/DB)
  sebagai keputusan user.
- **Server satu worker / worker habis**: Apache/php-fpm dengan jumlah worker sesuai
  CPU, opcache aktif, keep-alive, dan batas request per worker.
- **Batas SQLite**: ukur RPS tulis aman; bila target produksi melampauinya, tulis
  rekomendasi migrasi ke database client-server sebagai keputusan user (jangan
  migrasi diam-diam).
- **PI Web API**: cache nilai dengan TTL pendek + coalescing request, backoff saat
  gagal, jitter polling, dan tetap tampilkan status stale.
- **Reports/PDF/email berat**: batasi konkurensi, antrekan, timeout, dan batas memori;
  email hanya ke SMTP sink saat uji.
- **Upload/disk**: streaming, kuota, pembersihan orphan, monitoring disk, dan opsi
  object storage sebagai keputusan arsitektur.
- **Pertumbuhan 24/7**: rotasi log, retensi laporan, `VACUUM`/checkpoint terjadwal,
  pembersihan sesi/tmp, backup rutin, monitoring + alert, dan process supervisor.

Bedakan jelas: **quick win yang dikerjakan ronde ini** vs **perubahan arsitektur yang
butuh persetujuan user**. Jangan menambah dependensi/arsitektur baru tanpa keputusan.

### F. Keluaran wajib Fase 4

1. Tabel hasil uji beban per skenario (throughput, p50/p95/p99, error, bottleneck).
2. **Kesimpulan kapasitas**: RPS aman, perkiraan jumlah user aktif yang didukung,
   headroom, dan hardware/konfigurasi yang dipakai.
3. **Peringkat bottleneck** dan solusinya (sudah dikerjakan vs keputusan user).
4. **Checklist kesiapan 24/7**: backup/restore, rotasi log, retensi, pemantauan,
   supervisor proses, health check, dan prosedur pemulihan.
5. Perbandingan beban **sebelum vs sesudah** optimasi pada skenario yang sama.

---

## FORMAT LAPORAN AKHIR

1. Ringkasan perubahan per lapisan (Database, Backend, Frontend, Aset).
2. Tabel catatan Fase 1: temuan P1/P2/P3, apa yang dikerjakan, apa yang sengaja
   dilewati + alasan.
3. Tabel metrik Sebelum vs Sesudah (load, tiap tab, klik ulang, long task, frame
   drop, endpoint, memori) plus **ringkasan per V**: apa yang membaik pada Volume,
   Velocity, Variety, Veracity, dan Value, serta V mana yang sengaja dijaga.
4. Hasil pengujian fungsional per fitur/subfitur (lulus/gagal + catatan).
5. Hasil suite otomatis (jumlah lulus/gagal) dan lint PHP/JS.
6. **Hasil Fase 4 — uji beban dan skala**:
   - Tabel per skenario: nama, konfigurasi beban (virtual user/RPS/think time),
     durasi, p50/p95/p99, throughput, error rate/5xx, `SQLITE_BUSY`, CPU/RAM/disk.
   - Kesimpulan kapasitas: jumlah user aktif dan ukuran data (tier) yang terbukti
     aman 24/7, plus batas aman dengan headroom.
   - Perbandingan beban sebelum vs sesudah optimasi pada skenario yang sama.
   - Peringkat bottleneck + solusi: tandai jelas mana **quick win** (bisa langsung
     dikerjakan) dan mana **keputusan arsitektur** (perlu persetujuan user, misalnya
     worker server, database eksternal, atau object storage).
   - **Checklist kesiapan 24/7**: backup/restore, rotasi log, retensi data, pemantauan,
     supervisor proses, health check, prosedur pemulihan, dan hasil soak.
   - Jika target beban tidak tercapai, tulis kapasitas nyata + titik putus (di RPS
     berapa mulai error/lambat) dan mitigasi bertahap, jangan menutupinya dengan
     angka rata-rata.
7. Risiko/keterbatasan yang tersisa dan rekomendasi lanjutan.
8. Konfirmasi kebersihan: port 8000 utuh, DB asli utuh, file user utuh, artefak uji
   dihapus, `git status` bersih dari file uji.
9. Jangan commit kecuali diminta.

---

## PEMBERSIHAN

1. Hentikan hanya server uji, load generator, dan browser uji yang Anda buat,
   berdasarkan PID. Jangan `taskkill /IM php.exe` atau mematikan semua node/chrome.
2. Hapus folder/DB/log/seed sementara buatan Anda, termasuk **skrip load test,
   skrip seed tier besar, berkas log generator, hasil mentah (CSV/JSON) uji beban,
   serta DB sementara tier B/C**. Simpan hanya angka ringkasan di laporan/README.
3. Pastikan file media hasil seed besar tidak menumpuk di `uploads/` asli; seed
   wajib memakai folder/DB terisolasi dan boleh memakai ulang berkas panorama
   yang sudah ada (hardlink/salin ke workspace uji), bukan membuat salinan besar
   permanen di repo.
4. Pastikan `uploads/`, `data/reports/`, `database/bak/`, `docs/`, dan database asli
   tidak berubah.
5. Pastikan aplikasi live di port 8000 tetap berjalan dan tidak tersentuh.
6. Tampilkan `git status` dan pastikan tidak ada file uji yang tertinggal di repo.

---

## TAMBAHAN YANG DISARANKAN

- **Ukur dengan disiplin**: mesin sama, 3 run, median, cache dibersihkan untuk cold
  run, tanpa debugger/ekstensi, dan catat versi browser/PHP.
- **Bedakan cold vs warm**: optimasi cache hanya terlihat pada warm run; jangan
  mencampur keduanya dalam satu angka.
- **Utamakan menghapus pekerjaan**, lalu mengurangi ukuran data, lalu cache, lalu
  paralelisasi, baru mikro-optimasi.
- **Hati-hati dengan cache**: TTL harus punya invalidasi pada setiap mutasi; data
  per user/role tidak boleh memakai cache global.
- **Hati-hati dengan render**: virtual scroll harus mempertahankan fokus input,
  posisi scroll, dan tinggi baris saat font/zoom berubah.
- **Hati-hati dengan lazy load**: jangan menunda apa pun yang terlihat di layar
  pertama atau yang dibutuhkan untuk interaksi pertama.
- **Uji race**: ganti scene/tab cepat berkali-kali; pastikan tidak ada marker,
  hotspot, atau data scene lama yang menimpa scene baru.
- **Satu batch, satu alasan**: jika satu perubahan tidak bisa dijelaskan manfaat dan
  cara verifikasinya, jangan dikerjakan.
- **Dokumentasikan keputusan**: setiap item yang ditolak/ ditunda dicatat agar tidak
  dipertanyakan ulang di ronde berikutnya.
- **Hitung beban dengan Little's Law**: `RPS ≈ user aktif ÷ think time`. Ribuan
  pengguna tidak berarti ribuan request per detik; hitung dulu RPS realistis,
  kalikan 2–3 untuk puncak, baru uji. Laporkan asumsi think time yang dipakai.
- **Bedakan lingkungan uji**: `php -S` di PHP 8 adalah single-worker, jadi RPS di
  dev server tidak mewakili produksi. Uji beban harus di stack mirip produksi
  (Apache/php-fpm + opcache); bila tidak tersedia, beri label jelas "batas dev
  server" dan jangan menyimpulkan kapasitas produksi dari angka itu.
- **Ukur beban pada data Tier B**, bukan hanya Tier A. Optimasi yang terlihat baik
  di 10 ribu baris sering gagal di 100 ribu baris; sertakan tier besar pada uji
  beban minimum, dan Tier C hanya bila waktu/disk memungkinkan.
- **Tulis arti angka**: p95 jauh lebih penting daripada rata-rata untuk pengalaman
  pengguna; laporkan juga error rate dan `SQLITE_BUSY`, bukan hanya latency.
- **Perlakukan 24/7 sebagai syarat**: soak test wajib untuk klaim ketahanan; tanpa
  soak, cukup tulis "belum diverifikasi" alih-alih menyimpulkan stabil.

---

## DEFINISI SELESAI

- [ ] Baseline ronde 2 terukur dan tersimpan.
- [ ] Seluruh kode diaudit; tabel temuan lengkap dengan prioritas dan alasan.
- [ ] Item P1/P2 yang disetujui diimplementasikan dan diverifikasi satu per satu.
- [ ] Tidak ada regresi: `bash tests/run.sh`, `php -l`, `node --check` bersih.
- [ ] Suite UI fungsional lulus; konsol bersih; tidak ada 4xx/5xx tak terduga.
- [ ] Metrik load/navigasi membaik atau setidaknya tidak lebih lambat.
- [ ] Setiap temuan Fase 1 punya label V; prioritas dapat dijelaskan lewat Value,
      dan tidak ada perubahan yang menurunkan Veracity.
- [ ] Veracity terbukti (jumlah cocok DB, cache invalidasi tepat, hasil berulang
      konsisten) dan Value terbukti pada alur kerja nyata.
- [ ] **Uji beban Fase 4 dijalankan pada data Tier B** dengan skenario baca, tulis,
      campuran, sesi, upload, Reports, dan PI yang relevan; angka p50/p95/p99,
      throughput, error rate, dan `SQLITE_BUSY` tercatat.
- [ ] Pada beban target: **0 respons 5xx** dan **0 `SQLITE_BUSY`** yang tidak
      tertangani, error rate di luar 4xx yang disengaja < 0,5%, serta p95 baca
      ≤ 500 ms dan tulis ≤ 1.000 ms pada stack uji yang dinyatakan.
- [ ] **Soak test minimal 1 jam** selesai tanpa pertumbuhan memori tak wajar
      (< 10%), tanpa kebocoran file descriptor/koneksi, tanpa proses yatim, dan
      `PRAGMA integrity_check` = `ok`.
- [ ] Kapasitas aman dinyatakan eksplisit: berapa user aktif dan ukuran data yang
      terbukti, dengan headroom minimal 50%. Bila target tidak tercapai, batas nyata
      dan mitigasinya ditulis.
- [ ] **Checklist kesiapan 24/7 terisi**: backup + uji restore, rotasi log, retensi
      data, pemantauan, supervisor proses, health check, dan prosedur pemulihan.
- [ ] Setiap bottleneck utama punya solusi yang diklasifikasikan quick win vs
      keputusan arsitektur, beserta perkiraan dampak dan risikonya.
- [ ] README diperbarui dengan hasil final (termasuk ringkasan kapasitas/uji beban).
- [ ] Artefak uji dihapus (termasuk load generator dan DB seed besar); live/DB/file
      user utuh; tidak ada commit.

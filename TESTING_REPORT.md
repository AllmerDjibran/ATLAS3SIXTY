# HASIL PENGUJIAN ATLAS 3SIXTY

| Item | Keterangan |
| --- | --- |
| Tanggal pengujian | 31 Oktober 2026; pengujian ulang 1 November 2026 |
| Versi kode | 14.3.1 (laporan awal) → 14.4.0 (setelah P0–P3) → 14.4.1 (uji ulang menyeluruh) |
| Lingkup | Seluruh endpoint JSON, guard sesi/role/CSRF, validasi unggahan, cascade delete, logika JS murni yang dapat diuji tanpa browser, smoke test UI di instance terisolasi |
| Status | **Lulus dengan 3 bug baru pada pengelolaan file panorama** (semua sudah direproduksi dan didokumentasikan di bawah; lihat bagian 11 untuk putaran uji ulang 314 pemeriksaan) |
| Tindak lanjut | **P0 diperbaiki di 14.3.2 (21/21 lulus); P1–P3 diselesaikan di 14.4.0; uji ulang menyeluruh 14.4.1 lulus 17 unit JS + 314 API + smoke test UI** |

---

## 1. Ringkasan angka

| Kelompok uji | Jumlah | Sesuai harapan | Catatan |
| --- | ---: | ---: | --- |
| Uji API utama | 61 | 58 | 3 "gagal" karena ekspektasi skrip uji, bukan aplikasi |
| Uji edge case | 18 | 17 | 1 "gagal" karena ekspektasi skrip uji (escaping slash) |
| Unit test `utils.js` | 11 | 11 | escapeHtml, atlasSafeUrl, atlasCsvCell, atlasParseDate, atlasIsDirty |
| Unit test dial kompas | 6 | 6 | arah pointer ke derajat, normalisasi 0–359, render needle |
| Syntax check | 50 file | 50 | 30 file PHP + 20 file JS, tanpa error |
| Warning/error PHP saat uji | 0 | — | Log server uji bersih |

Empat pemeriksaan berlabel FAIL adalah kesalahan harness, bukan bug aplikasi:

1. Pesan guard `"Hanya admin\/contributor..."` berisi slash ter-escape oleh `json_encode`; skrip membandingkan teks mentah tanpa slash.
2. Unggah media observation memakai `curl -F` bercampur `--data-urlencode`; setelah diulang dengan multipart murni, berhasil.
3. `getAccounts.php` memang membalas potongan HTML untuk tabel Users, bukan JSON; skrip mengharapkan JSON.
4. Sama dengan nomor 1 pada validasi posisi tag.

---

## 2. Metode dan isolasi

- Database asli **tidak disentuh**. Salinan dibuat dengan `VACUUM INTO` ke folder sementara, lalu server uji dijalankan dengan `ATLAS_DB_PATH` menunjuk salinan tersebut.
- Server uji: PHP built-in server pada `127.0.0.1:8011` dengan `router.php`. Aplikasi milik pengguna di port 8000 tidak diganggu.
- Login tiga peran (admin, contributor, visitor) memakai password sementara yang hanya di-set pada DB salinan.
- Setiap request memakai cookie jar sendiri dan header `X-CSRF-Token` dari sesi yang sesuai.
- Verifikasi dilakukan pada tiga lapis: status HTTP + isi JSON, keadaan baris database, dan keadaan folder `uploads/`.
- Fungsi murni `utils.js` dan matematika dial kompas diuji di Node VM dengan salinan fungsi dari file asli.
- Uji UI browser tidak dapat dijalankan: MCP browser-use hang setelah timeout sebelumnya, dan otomasi Chrome CDP diblokir oleh permission classifier. Lihat bagian 6.

---

## 3. Matriks hasil per modul

Keterangan: **Lulus** = perilaku sesuai; **Lulus (sebagian)** = fungsi inti benar tetapi ada temuan; **Tidak diuji** = memerlukan browser/SMTP.

| Area | Yang diuji | Hasil | Catatan |
| --- | --- | --- | --- |
| Router/keamanan path | Akses langsung `database/database.db`, `README.md`, file terlarang | Lulus | 403, path absolut tidak bocor |
| Auth | Login admin/contributor/visitor, `session_check`, cookie asing | Lulus | Sesi dan role sesuai DB |
| CSRF | POST/DELETE tanpa token | Lulus | Ditolak |
| Guard baca/tulis | Visitor baca vs tulis (scene, tag, nav link, observation) | Lulus | Tulis 403 dengan pesan JSON |
| Guard admin | Contributor tidak boleh daftar/kelola akun, tidak boleh simpan PI | Lulus | 403 |
| Config scene | Daftar, tambah, update, validasi latitude wajib | Lulus | `id` scene baru dikembalikan |
| Config scene | Validasi isi file gambar (bukan gambar) | Lulus | Ditolak |
| Config scene | Update ID tidak ada tanpa file | Lulus | Ditolak (400) |
| Config scene | Update ID tidak ada **dengan file** | **Gagal** | Balas success, file jadi orphan. Bug #3 |
| Config scene | Ganti panorama scene | **Lulus (sebagian)** | Tersimpan, tetapi file lama tertinggal. Bug #2 |
| Config scene | Validasi gagal setelah upload | **Lulus (sebagian)** | 400 benar, tetapi file baru tertinggal. Bug #1 |
| Config scene | Hapus scene + nav link/tag/observation terkait | Lulus | Transaksi; file dihapus setelah commit; ID tidak ada → 404 |
| Config scene | Dial north offset | Lulus (unit) | 6/6 pemeriksaan matematika dan render |
| Config scene | EXIF panorama | Tidak diuji | Sepenuhnya di browser |
| Tag | Tambah, update, URL berbahaya ditolak, posisi wajib, bulk update | Lulus | `javascript:`/`data:` ditolak |
| Nav link | Tambah/update/bulk, desimal pitch/yaw, simbol invalid, scene tujuan sama/tidak ada | Lulus | Pitch/yaw desimal tersimpan utuh |
| Observation | Tambah, ubah status, riwayat, validasi judul/pitch/status/scene | Lulus | — |
| Observation | Unggah + tautkan media, hapus observation + file media | Lulus | File media ikut terhapus |
| PI Historian | Baca/simpan pengaturan, password tidak dikirim balik | Lulus | Nilai password tidak bocor |
| PI Historian | Uji koneksi tanpa server PI | Lulus | Error ditangani, bukan fatal |
| Dashboard | KPI untuk visitor | Lulus | — |
| Procedures | Daftar, simpan/hapus skenario, guard, simpan hasil simulasi | Lulus | Contributor dilarang menyimpan skenario |
| Reports | Snippets, templates, groups, log, docs, share token asing, email_config guard | Lulus | Token share asing ditolak |
| Reports | Generate PDF, pratinjau, unduh, kirim email | Tidak diuji | Perlu browser + kredensial SMTP |
| Users | Daftar, tambah, update, reset password, hapus, larangan hapus diri sendiri, username duplikat, password lemah | Lulus | Daftar akun memang HTML, bukan JSON |
| Data Manager | Endpoint gabungan nav link/tag/observation | Lulus | Perilaku staging diuji lewat API, bukan UI |
| Viewer | Pannellum, tag, minimap, pencarian, lightbox, FOV | Tidak diuji | Perlu browser |

---

## 4. Bug yang ditemukan pada pengujian ini

### Bug #1 — Upload panorama ditinggalkan sebagai file orphan saat validasi gagal

**Tingkat:** sedang (kebocoran disk yang berulang)

**Lokasi:** `configFormController.php`
- Baris 31–67: file langsung dipindahkan ke `uploads/panos/`.
- Baris 103–110: validasi `sceneId`, `latitude`, `longitude` baru dilakukan **setelah** file dipindahkan.
- Baris 180–197: blok `catch` mengembalikan 400/500 tanpa menghapus file yang sudah dipindahkan.

**Reproduksi:**
1. Login admin, lalu POST `configFormController.php` dengan `panoramaUpload` (JPEG valid) tetapi `latitude`/`longitude` kosong.
2. Respons: HTTP 400 `{"status":"error","message":"Latitude dan Longitude wajib diisi."}`.
3. Folder `uploads/panos/` bertambah satu file baru yang tidak direferensikan database.

**Bukti:** file `pano_6ae61bbe5faa89.85980098.jpg` (611.131 byte) muncul setelah respons 400. Pola yang sama terjadi bila query database gagal setelah file dipindahkan.

**Dampak:** setiap percobaan simpan yang gagal meninggalkan panorama hingga 50 MB. Tidak ada mekanisme pembersihan, sehingga penyimpanan server lama-lama penuh dan tidak ada cara mengetahui file mana yang sah.

---

### Bug #2 — Panorama lama tidak dihapus saat scene mengganti gambar

**Tingkat:** sedang–tinggi (kebocoran disk pada setiap penggantian gambar)

**Lokasi:** `configFormController.php` baris 113–145. Jalur UPDATE menulis `panorama` baru ke DB, tetapi path lama tidak pernah di-`unlink`. Path lama hanya dibaca pada baris 71–81 ketika tidak ada file baru.

**Reproduksi:**
1. Buat scene `ZZ-REPLACE` dengan panorama A → tersimpan `uploads/panos/pano_6ae61bce03b851.96113067.jpg`.
2. Edit scene yang sama dengan panorama B → DB menunjuk `pano_6ae61bcf58dd13...` (berhasil).
3. File A masih ada di disk.
4. Hapus scene → file B terhapus, file A tetap tertinggal.

**Bukti:** setelah update, pemeriksaan folder menunjukkan "pano lama ada: ya". Setelah scene dihapus, hanya pano lama yang tersisa.

**Dampak:** setiap kali operator memperbarui foto panorama, file lama (bisa puluhan MB) menumpuk permanen tanpa referensi.

---

### Bug #3 — Update scene yang sudah tidak ada dibalas "success" dan meninggalkan file orphan

**Tingkat:** rendah–sedang (umpan balik menyesatkan + kebocoran disk)

**Lokasi:** `configFormController.php` baris 113–145. Tidak ada pemeriksaan keberadaan `id` maupun `rowCount()` pada UPDATE. Jika file diunggah, jalur "tidak ada file" (baris 71–81) yang melakukan pengecekan tidak dilewati.

**Reproduksi:**
1. POST `configFormController.php` dengan `id=99999` (tidak ada), `sceneId=ZZ-GHOST`, koordinat valid, dan `panoramaUpload`.
2. Respons: HTTP 200 `{"status":"success","message":"Scene berhasil diperbarui.","scene_id":"ZZ-GHOST","id":99999}`.
3. File baru `pano_6ae61c5cd22dc8.53663488.jpg` tertinggal di `uploads/panos/`.

**Dampak:** pengguna yang membuka tab lama setelah scene dihapus melihat pesan berhasil padahal tidak ada data tersimpan, dan server mendapat file orphan tambahan.

**Catatan:** kasus tanpa file sudah benar (ditolak, diuji PASS), karena jalur tersebut membaca baris lama lebih dulu.

---

## 5. Temuan tambahan dari audit kode

Temuan berikut belum tentu bug yang terpicu dalam pengujian, tetapi berpotensi menimbulkan masalah:

1. **Media observation bisa orphan saat form dibatalkan.** `observationController.php` menangani unggah dua tahap: `upload_media` langsung menyimpan file (baris 396–402), lalu `save` menautkan path (baris 404+). Jika pengguna mengunggah lalu menutup form tanpa menyimpan, file tetap ada di `uploads/observations/` tanpa baris `observation_attachments`.
2. **Status HTTP belum semantik.** Sebagian besar `Exception` di `configFormController.php` dipetakan ke 400, termasuk "data tidak ditemukan" yang seharusnya 404. Ini menyulitkan klien membedakan input salah, akses ditolak, dan data hilang.
3. **Index database minim.** Hanya ada `ux_users_username`. Kolom FK (`nav_links.scene_id`, `nav_links.target_scene_id`, `tags.scene_id`, `observations.scene_id`, `observation_attachments.observation_id`, `observation_status_history.observation_id`) dan `login_attempts` belum diindeks. SQLite tidak membuat index otomatis untuk kolom anak FK.
4. **Tidak ada alat audit file yatim.** Tidak ada cara aman untuk membandingkan isi `uploads/panos` dan `uploads/observations` dengan referensi database sebelum menghapus file.
5. **Uji regresi belum tersimpan di repo.** Suite API dan unit test yang dipakai pengujian ini berada di folder sementara, sehingga perbaikan berikutnya tidak otomatis diverifikasi.

---

## 6. Keterbatasan pengujian

Yang **belum** diverifikasi secara otomatis dan masih memerlukan uji manual di browser:

- Pannellum: render panorama, hot spot tag, minimap + sektor FOV, pencarian tag, lightbox foto/video.
- Config: dial kompas dengan drag/klik, tombol "Atur dari Viewer" untuk scene baru/ lama/gambar baru, pembacaan EXIF, pratinjau gambar.
- Data Manager: staging perubahan, Save All, Discard, ekspor CSV, perilaku read-only untuk visitor.
- Reports: pratinjau, Print / Save PDF, PDF ke Library, unduh PDF, kirim email SMTP, tautan share.
- Procedures: editor skenario, evaluasi urutan langkah, tampilan hasil simulasi.
- Users, Dashboard, navbar responsif, tema terang/gelap, tampilan ponsel/tablet.

Penyebab: MCP browser-use hang (semua perintah timeout) dan otomasi Chrome CDP diblokir. Pengujian API tetap valid untuk backend, tetapi tidak menggantikan uji visual.

---

## 7. Prompt siap pakai untuk perbaikan dan peningkatan

Prompt di bawah dirancang agar bisa ditempel langsung ke agen coding. Urutan P0 → P3 adalah prioritas.

### P0-1 — Cegah panorama orphan dan balasan sukses palsu

```text
Perbaiki configFormController.php agar tidak pernah meninggalkan file panorama orphan dan tidak membalas sukses untuk scene yang tidak ada.

Kondisi saat ini:
- File dipindahkan ke uploads/panos/ pada baris 31-67, SEBELUM validasi sceneId/latitude/longitude di baris 103-110.
- Blok catch (baris 180-197) tidak menghapus file yang sudah dipindahkan.
- UPDATE dengan id yang tidak ada tetap membalas {"status":"success"} dan menyisakan file baru.

Yang harus dilakukan:
1. Pindahkan seluruh validasi non-file (sceneId, latitude, longitude, field numerik) ke SEBELUM file dipindahkan. Validasi file (ekstensi, getimagesize, ukuran) tetap lebih dulu, tetapi jangan simpan ke folder final sebelum validasi non-file lulus.
2. Gunakan pola try/finally: catat path file baru; jika terjadi Exception/PDOException setelah file dipindahkan, hapus file baru tersebut sebelum mengembalikan error.
3. Pada mode update dengan id > 0, cek keberadaan baris dengan SELECT sebelum UPDATE. Jika tidak ada, balas HTTP 404 dengan pesan "Scene tidak ditemukan." dan jangan simpan file.
4. Setelah UPDATE, periksa rowCount(); jika 0 karena alasan lain, perlakukan sebagai kegagalan dan bersihkan file baru.
5. Jangan mengubah format sukses yang sudah dipakai frontend: status, message, scene_id, id.

Kriteria selesai:
- POST tanpa latitude + upload -> HTTP 400 dan jumlah file di uploads/panos/ tidak bertambah.
- POST id tidak ada + upload -> HTTP 404 dan tidak ada file baru.
- Simulasi gagal DB setelah file dipindahkan -> file baru ikut dihapus.
- Update scene yang valid tetap berhasil dan mengembalikan id yang benar.

Uji dengan curl memakai DB salinan (ATLAS_DB_PATH), lalu bandingkan isi folder sebelum/sesudah setiap kasus.
```

### P0-2 — Hapus panorama lama saat scene mengganti gambar

```text
Perbaiki configFormController.php agar file panorama lama dihapus saat scene berhasil diganti gambarnya.

Kondisi saat ini:
- Jalur UPDATE (baris 113-145) hanya menulis path baru ke kolom panorama.
- Path lama hanya dibaca pada mode edit tanpa file baru (baris 71-81), tidak pernah dihapus.

Yang harus dilakukan:
1. Sebelum UPDATE, simpan path panorama lama ke variabel.
2. Lakukan UPDATE di dalam transaksi; commit hanya jika berhasil.
3. Setelah commit berhasil DAN path baru berbeda dari path lama, hapus file lama dengan helper path-aman: realpath folder uploads/panos + pastikan target berada di dalamnya, baru unlink. Catat kegagalan unlink ke error_log, tetapi jangan menggagalkan respons sukses.
4. Jangan menghapus file jika path lama kosong, sama dengan path baru, atau berada di luar uploads/panos.

Kriteria selesai:
- Ganti panorama scene -> DB menunjuk file baru, file lama hilang, file baru ada.
- Hapus scene setelah penggantian -> tidak ada sisa file dari scene tersebut.
- Update tanpa file baru -> file lama tetap ada dan tetap dipakai.
- Path aneh di DB tidak bisa menyebabkan penghapusan file di luar uploads/panos.

Uji dengan membuat scene sementara di DB salinan, ganti panorama dua kali, lalu hapus scene dan periksa isi uploads/panos.
```

### P1-1 — Samakan status HTTP dan format error di semua controller

```text
Rapikan pemetaan error pada seluruh *Controller.php (configFormController, navLinkController, observationController, tag terkait, report, procedures, dashboard, userManagement, getAccounts, deleteScene).

Target:
- 401 untuk belum login / sesi tidak valid.
- 403 untuk role/status tidak berhak.
- 404 untuk entitas yang diminta tidak ada.
- 409 untuk konflik (mis. scene tujuan nav link sama, username duplikat).
- 422 untuk validasi input (field wajib, format, rentang).
- 500 hanya untuk kegagalan tak terduga, tanpa detail internal.

Yang harus dilakukan:
1. Buat satu helper respons error bersama (mis. di sessionBootstrap.php atau file baru httpResponse.php): fungsi jsonError(int $code, string $message) dan jsonOk(array $data).
2. Ganti setiap jalur error agar memakai helper tersebut dan status yang tepat. Pertahankan kunci JSON status/message yang sudah dibaca frontend.
3. Pastikan pesan tetap berbahasa Indonesia dan tidak membocorkan path/SQL.
4. Perbarui atlasToast di frontend hanya jika diperlukan; jangan mengubah kontrak sukses.

Kriteria selesai:
- Daftar endpoint x skenario error menghasilkan status yang sesuai tabel di atas.
- Tidak ada controller yang mengembalikan 200 untuk status "error".
- Seluruh file lolos php -l dan uji API lama tetap lulus.

Sertakan tabel hasil uji status per endpoint di ringkasan perubahan.
```

### P1-2 — Bersihkan media observation yang tidak pernah ditautkan

```text
Tangani file media observation yang menjadi orphan ketika pengguna mengunggah lalu membatalkan form.

Kondisi saat ini:
- observationController.php action=upload_media langsung menyimpan file ke uploads/observations/.
- save hanya menautkan path yang dikirim; file yang tidak pernah dikirim tetap ada.

Pilihan implementasi (pilih yang paling sederhana dan aman):
A. Simpan unggahan sementara di uploads/observations/_pending/ dengan penanda waktu, lalu pindahkan ke folder final saat save. Hapus isi _pending yang lebih tua dari 24 jam melalui skrip maintenance.
B. Tetap simpan di folder final, tetapi tambahkan skrip audit yang menghapus file tanpa referensi lebih tua dari 24 jam (lihat prompt P1-3).

Yang harus dilakukan:
1. Terapkan salah satu opsi di atas tanpa mengubah kontrak endpoint upload_media/save yang dipakai frontend.
2. Pastikan semua penghapusan memakai realpath dan hanya menyentuh uploads/observations.
3. Jangan menghapus file yang masih direferensikan observation_attachments.

Kriteria selesai:
- Unggah media lalu batalkan form -> file dibersihkan setelah masa tenggang.
- Simpan observation dengan media -> file tidak ikut terhapus.
- Hapus observation -> file medianya tetap terhapus seperti sekarang.
```

### P1-3 — Tambahkan alat audit file yatim (dry-run default)

```text
Buat alat audit untuk mendeteksi dan (opsional) menghapus file yatim di uploads/panos dan uploads/observations.

Persyaratan:
1. Berupa skrip CLI (mis. tools/audit_uploads.php) yang bisa dijalankan dengan php tools/audit_uploads.php, memakai koneksi database yang sama (ATLAS_DB_PATH).
2. Default HANYA melaporkan: daftar file di disk yang tidak direferensikan kolom scenes.panorama maupun observation_attachments.file_path, beserta ukuran total.
3. Penghapusan hanya berjalan dengan flag --delete dan menampilkan ringkasan sebelum/sesudah. Wajib memakai realpath, hanya folder uploads/panos dan uploads/observations, dan menolak folder di luar web root.
4. Jangan pernah menghapus file yang direferensikan, meskipun namanya aneh.
5. Tambahkan opsi --older-than=24h agar aman dipakai terjadwal.

Kriteria selesai:
- Pada DB bersih, skrip melaporkan 0 file yatim.
- Setelah membuat file dummy di uploads/panos, skrip melaporkannya tanpa menghapus.
- Dengan --delete, hanya file dummy yang hilang, file sah tetap utuh.
```

### P2-1 — Tambahkan index database untuk kolom FK dan login attempts

```text
Tambahkan index yang hilang pada databaseConnection.php (blok pembuatan skema, idempoten dengan CREATE INDEX IF NOT EXISTS).

Index yang dibutuhkan:
- nav_links(scene_id)
- nav_links(target_scene_id)
- tags(scene_id)
- observations(scene_id)
- observation_attachments(observation_id)
- observation_status_history(observation_id)
- login_attempts(username, ip) atau sesuai kolom yang dipakai query pembatasan login
- reports/log terkait jika query daftar memfilter user atau tanggal

Yang harus dilakukan:
1. Inspeksi query nyata di controller untuk memastikan kolom dan urutan index sesuai pola WHERE/ORDER BY.
2. Tambahkan index tanpa mengubah data lama; skema harus aman dijalankan pada DB yang sudah ada.
3. Ukur sebelum/sesudah dengan EXPLAIN QUERY PLAN pada query daftar observation, tag, nav link, dan login attempt.
4. Laporkan tabel hasil EXPLAIN di ringkasan perubahan.

Kriteria selesai:
- DB lama terbuka tanpa error dan data utuh.
- EXPLAIN menunjukkan penggunaan index pada query yang ditargetkan.
- Tidak ada index duplikat dengan ux_users_username.
```

### P2-2 — Jadikan suite pengujian bagian dari repo

```text
Pindahkan pengujian yang dipakai pada 31 Oktober 2026 ke dalam repo agar bisa dijalankan ulang.

Yang harus dilakukan:
1. Buat folder tests/ dengan:
   - tests/api.sh: suite curl untuk auth, CSRF, guard role, scene, tag, nav link, observation, PI, dashboard, procedures, reports (read-only), users, cascade delete, dan edge case.
   - tests/js/utils.test.js: unit test escapeHtml, atlasSafeUrl, atlasCsvCell, atlasParseDate, atlasIsDirty, serta matematika dial north offset.
   - tests/README.md: cara membuat DB salinan (VACUUM INTO), menjalankan server uji di port terpisah, mengisi password sementara, dan menjalankan suite.
2. Semua pengujian WAJIB memakai salinan DB dan folder uploads sementara; jangan pernah menunjuk database/database.db asli.
3. Buat skrip tests/run.sh yang menjalankan php -l untuk semua file PHP, node --check untuk semua JS, lalu kedua suite.
4. Gunakan exit code non-zero bila ada kegagalan nyata; bedakan kegagalan harness dari kegagalan aplikasi.

Kriteria selesai:
- Satu perintah menjalankan seluruh pengujian dan memberi ringkasan PASS/FAIL.
- Menjalankan suite dua kali berturut-turut tetap bersih (idempoten).
- Tidak ada file uji yang tertinggal di uploads/ setelah suite selesai.
```

### P2-3 — Uji UI browser dan perbaiki temuan visual

```text
Lakukan uji UI menyeluruh di browser memakai checklist TESTING_REPORT.md bagian 8, lalu perbaiki setiap temuan.

Fokus:
1. Config: buat scene baru, "Atur dari Viewer" (scene baru, scene lama, setelah ganti gambar), batal kembali ke Config, dial kompas (drag, klik, keyboard), EXIF.
2. Viewer: panorama tampil tanpa perlu fullscreen, tag, pencarian, minimap + sektor FOV, lightbox foto/video.
3. Data Manager: staging, Save All, Discard, CSV, tampilan read-only visitor.
4. Reports: pratinjau, Print/Save PDF, PDF ke Library, unduh PDF, email (jika kredensial tersedia), tautan share.
5. Procedures: editor skenario, evaluasi urutan, hasil simulasi.
6. Users dan Dashboard: CRUD akun, KPI, zona waktu.
7. Responsif: ponsel, tablet, laptop, layar lebar; tema terang/gelap; navbar menggulung ke tab aktif.

Untuk setiap temuan, catat langkah reproduksi, hasil yang diharapkan, hasil aktual, dan tangkapan layar. Perbaiki lalu ulangi langkah tersebut.

Kriteria selesai:
- Semua langkah checklist lulus di Chromium/Edge versi terbaru.
- Tidak ada error di console browser dan tidak ada warning PHP di log server.
- Perubahan dilaporkan per file beserta alasan.
```

### P3-1 — Perkuat keamanan dan operasional unggahan

```text
Perkuat penanganan unggahan dan operasional file.

Yang harus dilakukan:
1. Batasi total kuota penyimpanan uploads/ (mis. konfigurasi via environment) dan tolak unggahan baru dengan pesan jelas bila kuota terlampaui.
2. Verifikasi MIME dengan finfo selain getimagesize untuk panorama, dan pastikan ekstensi final ditentukan dari isi file, bukan nama kiriman.
3. Untuk video, verifikasi header container (MP4/WEBM) dan batas durasi/bitrate bila memungkinkan tanpa menambah dependensi berat.
4. Tambahkan pembersihan file sementara PHP (upload tmp) dan pastikan folder uploads tidak dapat dieksekusi (aturan .htaccess/router.php sudah ada; lengkapi untuk Apache produksi).
5. Tambahkan pencatatan audit sederhana untuk unggah/hapus file (waktu, user, path, ukuran) tanpa menyimpan data sensitif.

Kriteria selesai:
- Unggahan valid tetap berhasil; file berkedok gambar/video ditolak.
- Kuota terlampaui menghasilkan error yang dapat dipahami pengguna.
- Folder uploads tidak dapat mengeksekusi skrip pada konfigurasi Apache dan PHP built-in server.
```

### P3-2 — Rapikan dokumentasi dan rilis setelah perbaikan

```text
Setelah seluruh perbaikan selesai, perbarui dokumentasi dan rilis.

Yang harus dilakukan:
1. Tambahkan entri versi baru di README.md (naikkan patch, mis. 14.3.2) yang merangkum:
   - perbaikan file panorama orphan (validasi sebelum simpan, pembersihan file lama, 404 untuk id tidak ada),
   - pemetaan status HTTP yang konsisten,
   - index database baru,
   - alat audit uploads.
2. Perbarui bagian Keamanan jika ada aturan unggahan baru.
3. Perbarui struktur folder bila menambah tests/ atau tools/.
4. Pastikan TESTING_REPORT.md tetap menjadi lampiran hasil uji dan tidak bertentangan dengan README.
5. Jalankan tests/run.sh dan lampirkan ringkasannya.

Kriteria selesai:
- README konsisten dengan perilaku aplikasi terbaru.
- Tidak ada fitur yang didokumentasikan tetapi tidak ada di kode, atau sebaliknya.
```

---

## 8. Checklist uji manual UI

| No | Langkah | Hasil yang diharapkan |
| ---: | --- | --- |
| 1 | Config: klik "Scene Baru", isi form, unggah panorama, klik "Atur dari Viewer" | Viewer menampilkan gambar scene baru, bukan scene sebelumnya; UI pilih scene tersembunyi |
| 2 | Config: dari viewer, atur pitch/yaw, klik simpan/terapkan | Kembali ke Config, nilai pitch/yaw terisi, posisi scroll tidak melompat ke atas |
| 3 | Config: ganti gambar scene lama, klik "Atur dari Viewer" sebelum menyimpan scene | Viewer menampilkan gambar **baru** yang belum disimpan |
| 4 | Config: klik batal di viewer | Kembali ke halaman Config, bukan tetap di viewer |
| 5 | Config: putar dial kompas dengan drag, klik, dan tombol arah | Nilai north offset berubah 0–359 dan needle mengikuti |
| 6 | Config: unggah pano ber-EXIF, buka modal EXIF | Koordinat/tanggal EXIF tampil dan bisa diterapkan tanpa mengisi otomatis |
| 7 | Config: simpan scene baru | Scene baru langsung terpilih dan tidak kembali ke scene teratas |
| 8 | Viewer: buka scene, putar panorama, klik tag | Popup detail tag/observation tampil, media tampil di lightbox |
| 9 | Viewer: cari tag realtime | Hasil muncul saat mengetik dan dapat melompat ke posisi tag |
| 10 | Viewer: periksa minimap | Sektor FOV mengikuti arah pandang |
| 11 | Nav Links: ubah pin/arrival, simpan massal | Nilai desimal tersimpan tanpa terpotong |
| 12 | Data Manager: ubah beberapa baris lalu Discard | Semua perubahan kembali ke nilai awal |
| 13 | Data Manager: Save All | Hanya baris dirty yang tersimpan; pesan "(N baris)" |
| 14 | Data Manager: login visitor | Sel tabel read-only, tidak ada input aktif |
| 15 | Reports: pratinjau, Print, PDF ke Library, unduh PDF | Isi ketiga jalur identik; file PDF dapat dibuka |
| 16 | Reports: kirim email tanpa/ dengan lampiran | Badan email benar; lampiran dan tombol unduh sesuai pilihan |
| 17 | Procedures: buat skenario, jalankan urutan salah dan benar | Evaluasi urutan dan skor sesuai |
| 18 | Users: reset password, tambah/ubah/hapus akun | Modal atlasPrompt bekerja, pesan sukses/error jelas |
| 19 | Dashboard: bandingkan waktu | Waktu tampil dalam zona lokal, bukan UTC mentah |
| 20 | Responsif: uji 360 px, 768 px, 1280 px, 1920 px | Tabel menjadi kartu di layar sempit, navbar dapat digulung |

---

## 9. Catatan pembersihan

Seluruh artefak pengujian berada di luar database asli dan sudah dihapus setelah laporan ini dibuat:

- Server uji port 8011 dihentikan.
- Database salinan dan skrip uji sementara dihapus.
- Panorama orphan hasil reproduksi dihapus:
  - `pano_6ae61af84bf000.92907978.jpg` (suite validasi)
  - `pano_6ae61bbe5faa89.85980098.jpg` (Bug #1)
  - `pano_6ae61bce03b851.96113067.jpg` (Bug #2)
  - `pano_6ae61c5cd22dc8.53663488.jpg` (Bug #3)

File milik pengguna di `uploads/` tidak disentuh. Aplikasi yang berjalan di port 8000 dan `database/database.db` asli juga tidak disentuh selama pengujian.

---

## 10. Tindak lanjut P1–P3 (1 November 2026)

Seluruh prompt P1-1 sampai P3-2 di bagian 7 dieksekusi pada versi 14.4.0:

| Prioritas | Hasil |
| --- | --- |
| P1-1 status HTTP | Semua controller memakai `httpResponse.php`; error 401/403/404/409/422/405/413/502/500, bukan HTTP 200 |
| P1-2/P1-3 orphan uploads | `uploadMaintenance.php` + `tools/audit_uploads.php` (dry-run, `--delete`, `--older-than=24h`); pembersihan otomatis 24 jam; file yang masih dirujuk aman |
| P2-1 index database | 11 index idempoten; `EXPLAIN QUERY PLAN` berubah dari `SCAN` ke `SEARCH ... USING INDEX` |
| P2-2 suite di repo | `tests/run.sh`: 17 unit test JS + 125 pemeriksaan API terisolasi |
| P2-3 uji UI browser | Otomasi browser diblokir pengaman sesi; diganti audit kontrak statis: semua endpoint JS ada, 104 ID elemen valid (5 sisanya dibuat dinamis), dan semua modul menangani JSON status 4xx |
| P3-1 keamanan upload | Kuota `ATLAS_UPLOAD_QUOTA_MB`, verifikasi `finfo`, tabel `upload_events`, blokir skrip di `uploads/` (router + `.htaccess`) |
| P3-2 dokumentasi | README 14.4.0 diperbarui (struktur, tes, keamanan, variabel lingkungan, riwayat versi) |

Bug baru yang ditemukan suite: menyimpan skenario Procedures dengan `steps` kosong memicu `NOT NULL` dan HTTP 500; sudah diperbaiki (`steps` minimal `[]`).

Verifikasi akhir: `bash tests/run.sh` lulus 17/17 + 125/125, `php -l` bersih, dan jumlah file `uploads/panos` (13) serta `uploads/observations` (1) tetap sama sebelum dan sesudah pengujian.

---

## 11. Uji ulang menyeluruh (1 November 2026, versi 14.4.1)

Seluruh fitur diuji ulang lewat suite otomatis yang diperluas dan smoke test UI browser
pada instance terisolasi (port 8098, database + uploads sendiri).

### 11.1 Hasil otomatis

| Kelompok | Jumlah | Hasil |
| --- | ---: | --- |
| Unit test JS (`tests/js/utils.test.js`) | 17 | 17 lulus |
| Integrasi API (`tests/api.sh`) | 314 | 314 lulus |
| Syntax check PHP (`php -l`) dan JS (`node --check`) | seluruh file berubah | bersih |

Cakupan baru dibanding putaran 14.4.0:

- Autentikasi: registrasi duplikat/lemah/tidak sama, lockout setelah 5 kegagalan,
  logout wajib CSRF, `session_check`/`session_activity`, dan penolakan JSON untuk
  sesi yang dikalahkan login perangkat lain.
- Scene/tag/nav link: metode HTTP salah (405), koordinat/pitch/yaw/HFOV/tanggal
  tidak valid (422), normalisasi yaw 370° → 10°, dan bulk update yang ditolak
  tanpa mengubah data.
- Observation: batas pitch ±90, tipe/status/due date, path traversal media,
  maksimal 5 media, bulk update dengan rollback, riwayat status, dan cascade
  hapus scene (tag, nav link, observation, lampiran, riwayat, file fisik).
- User management: login akun baru, reset password mencabut sesi, login ulang
  dengan password baru, larangan menurunkan role sendiri, penghapusan akun
  mencabut sesi, pencarian dan paginasi `getAccounts?ajax=1`.
- Reports: CRUD snippet/template/group, log (penerima hanya terlihat admin),
  validasi email config, tolak penerima tidak valid/>50, unggah dokumen
  (ekstensi/isi), unduh anti traversal, PDF laporan + token share tanpa login.
- Procedures: skor 0–100, `outOfOrder` negatif, skenario tidak ada (404),
  run milik user lain tidak bisa ditimpa/dihapus, dan `delete_run`.
- Router: 403 untuk `README.md`, `database/database.db`, `.git/config`,
  `data/reports/*`, `router.php`, dan skrip di `uploads/`; kategori audit
  `upload_events` mencakup `panorama` dan `observation_media`.

### 11.2 Smoke test UI (browser)

Instance terisolasi di `127.0.0.1:8098` dengan database dan uploads sendiri:

- Login admin, landing Dashboard dengan KPI yang benar (2 scene, 1 tag, 1 observation).
- Config: daftar scene, pilih scene mengisi form, mode "Scene Baru" mengosongkan
  form dan mewajibkan panorama.
- Nav Links, Tag Editor, Observations (termasuk galeri media 1 file), dan tombol
  "Lihat di viewer" yang membuka kartu detail observation.
- Reports: Snippets/Templates/Groups/Documents/History termuat.
- Procedures: daftar skenario tampil; skenario tanpa langkah menampilkan toast
  peringatan yang benar (bukan error).
- Users: pencarian real-time, guard "tidak ada perubahan", form tambah akun,
  dan tema terang/gelap.
- Viewer: pemilihan scene berfungsi (render panorama terbatas karena browser uji
  tanpa WebGL/aset uji 1×1 px).
- Logout mengembalikan ke halaman login.
- Tidak ada error JavaScript aplikasi. Ditemukan dan diperbaiki satu kebocoran
  kecil: halaman login/akun pending masih memanggil `getScenes.php` dan
  pengaturan PI sehingga console menampilkan 401; ketiga initializer kini
  berhenti saat navbar tidak ada.

### 11.3 Bug yang diperbaiki pada putaran ini

- Validasi input yang belum lengkap (koordinat, pitch/yaw, HFOV, tanggal,
  skor, SMTP, penerima email) kini menolak dengan 422 dan rollback untuk bulk.
- Endpoint POST-only membalas 405 untuk metode lain.
- Sesi ganda dan reset password/hapus akun langsung mencabut sesi terkait.
- `piController` batch memvalidasi body/`paths`/batas 100 tag sebelum jaringan.
- `getAccounts.php` menerima `ajax=1` dan `ajax=true`.
- Frontend tidak lagi memanggil endpoint ber-sesi dari halaman publik.

Verifikasi akhir: `bash tests/run.sh` lulus 17/17 unit JS + 314/314 API; smoke
test UI tanpa error aplikasi; database dan `uploads/` asli tidak disentuh
(`uploads/panos` tetap 13 file, `uploads/observations` tetap 1 file); seluruh
folder/port uji sudah dibersihkan.

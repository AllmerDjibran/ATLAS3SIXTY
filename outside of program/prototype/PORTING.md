# Catatan porting prototipe ke aplikasi PHP

Dokumen ini untuk developer yang memindahkan tampilan prototipe ke aplikasi ATLAS 3SIXTY (PHP + SQLite).
Isinya: apa yang diganti, apa yang dibuang, dan setiap tempat kontrak prototipe berbeda dari PHP.

> **Status audit:** seluruh kontrak di bawah sudah dicocokkan dengan PHP **14.8.0** pada 2026-11-12
> (Fase 0). Server palsu masih meniru 14.4.0 di beberapa tempat; selisih yang tersisa, keputusan, dan
> pekerjaan PHP yang benar-benar tersisa ada di bagian "Hasil audit Fase 0". Bila dokumen ini berbeda
> dari kode, kode 14.8.0 yang berlaku.

## Cara kerja prototipe

- Semua layar memanggil `atlasApi(url, { method, params, form, json, files })` (`js/fake-server/router.js`).
  Bentuk balasan sama dengan controller PHP: `{ status: 'success' | 'error', message, ... }`.
- Porting utamanya: ganti `atlasApi` dengan `fetch()` ke controller asli (lewat wrapper `fetch` di
  `utils.js` aplikasi yang sudah mengirim `X-CSRF-Token`). Formulir dikirim sebagai `FormData`, JSON sebagai
  body JSON, persis seperti yang dikirim prototipe sekarang.
- File frontend di `js/frontend/` mengikuti aturan aplikasi: bukan ES module, `escapeHtml`, `atlasToast`,
  `atlasConfirm`/`atlasPrompt`, `atlasSnapshot`/`atlasIsDirty`, `atlasSafeUrl`, pesan berbahasa Indonesia.

## Dibuang saat porting

| Bagian prototipe | Alasan |
| --- | --- |
| `js/fake-server/*` (store, seed, router, semua controller palsu) | Diganti controller PHP. |
| `AtlasClock` | Hanya untuk mematok waktu di uji. Ganti dengan `new Date()`. |
| `atlasFileUrl`: cabang `idb:` dan `prototype/...` | Berkas disimpan di IndexedDB (`idb:<uuid>`), berkas bawaan prototipe memakai awalan `prototype/`. Di aplikasi cukup kembalikan path apa adanya. |
| Parameter `?demo-login=admin` (`shell.js`) | Jalan pintas untuk pemeriksa tampilan. |
| Tombol "Kembalikan ke data contoh" | Khusus data contoh. |
| Kata sandi tersimpan polos di tabel `users` palsu | PHP memakai `password_hash`/`password_verify`. |
| Tab Laporan → "Kotak keluar (simulasi)" dan tabel `rp_outbox` | Email sungguhan dikirim lewat SMTP. |
| Penanda uji `window.__atlasFailNextBlobPut`, `__atlasFailNextFlush`, `__atlasLastPutBlob`, `__atlasToastSeq` | Hanya untuk uji. |
| Label "Simulasi" di Pengaturan PI dan di Uji koneksi | Di aplikasi, uji koneksi memanggil `/system/versions` sungguhan. |

## Perbedaan kontrak per controller

### `auth.php`

- **Login dan daftar:** PHP memakai form POST → session flash (`login_error`, `reg_message`) → redirect
  ke `index.php`. **Keputusan:** layar masuk/daftar baru memakai form POST biasa dengan field `csrf`
  (token sudah tersedia di `<meta name="csrf-token">`); tidak perlu mode JSON di `auth.php`.
- **Setelah "Minta akses":** prototipe langsung masuk sebagai akun baru supaya layar "Akun menunggu" bisa
  diperlihatkan. PHP hanya menampilkan pesan. Fitur masuk-langsung ini dibuang saat porting.
- `session_check` PHP hanya `{ valid, reason? }`. Prototipe memakai `remainingSeconds`/`idleMinutes`
  untuk peringatan idle; aplikasi tidak lagi punya idle timeout (sejak 2026-11-04), jadi UI idle dan
  `set_idle_minutes` dibuang, bukan ditambahkan ke PHP.
- **Logout:** PHP hanya menerima GET `auth.php?logout=true&csrf=...`. Shell baru memakai tautan itu
  (token dibaca dari meta), jadi tidak perlu handler POST logout.

### `getAccounts.php` dan `userManagement.php`

- `getAccounts.php?format=json` **sudah ada** di PHP dan mengembalikan `{ status, data: [{ id, username,
  role, status, created_at, updated_at, last_seen }] }` tanpa hash password. Filter `?status=` tidak
  dipakai layar (layar mengambil semua lalu mengelompokkan sendiri), jadi tidak perlu ditambahkan.
- PHP juga menolak admin mengubah role/status akunnya sendiri (409), bukan hanya menghapus diri.
- Kata sandi hasil reset ditampilkan sekali di halaman (bisa disalin), lalu dilupakan. Reset password
  user lain mencabut sesinya; reset password sendiri mempertahankan sesi yang sedang dipakai.

### `getScenes.php`, `configFormController.php`, `deleteScene.php`

- **Field `title`:** sudah ada di PHP (`configFormController.php:69-71`; kosong = `sceneId`) dan balasan
  simpan sudah membawa `id` (`:283`). Tidak ada pekerjaan server yang tersisa.
- Form baru boleh mewajibkan GPS, tetapi PHP tetap membolehkan latitude/longitude kosong agar scene lama
  tanpa GPS tidak rusak.
- Update meniru PHP persis: field yang tidak dikirim menjadi `null`. Karena itu setiap update (pandangan
  awal, arah utara) mengirim formulir lengkap.
- **`deleteScene.php`** di prototipe ikut menghapus temuan, lampiran, dan berkas datasheet scene itu.
  Pastikan PHP melakukan hal yang sama, atau putuskan perilakunya.
- Panorama diperkecil di browser (`atlasPreparePanorama`) ke `MAX_TEXTURE_SIZE` kartu grafis sebelum
  diunggah. Itu tetap berguna di aplikasi untuk foto klien yang sangat besar.
- **Baca GPS & tanggal** mengikuti `image-preview.js`: tombol "Baca GPS & tanggal (EXIF)", pesan yang sama
  (tanpa em dash), dan dialog pembanding dua peta bila formulir sudah berisi. Bedanya: prototipe juga
  membaca EXIF otomatis saat file dipilih. Koordinat diisi 6 desimal seperti aplikasi.
- **Peta pemilih koordinat** (`#sfMap`) setara `map-picker.js`. Pusat awal = rata-rata koordinat scene yang
  ada (aplikasi memakai titik di Malang).

### `tagController.php`

- `action=upload_datasheet` **sudah ada** di PHP: PDF dicek dari tanda `%PDF-`, maks 20 MB, kuota lewat
  `uploadMaintenance.php`, disimpan di `uploads/datasheets/`, balasan `{ status, message, path }`.
- `DELETE` juga sudah membaca `id` dari body (`parse_str(php://input)`).
- Satu-satunya selisih: `tagSafeUrl` PHP menolak skema `idb:` (khusus prototipe). Frontend membuang
  cabang `idb:` saat porting.
- Formulir tag kini memuat semua field 14.8.0: ikon, tautan, nama variabel PI, `pi_stale_minutes`
  (validasi dan pesan sama dengan `tagStaleMinutes()`), dan URL datasheet di samping unggahan PDF.
- Ikon bawaan `📌` tampil sebagai titik pelat di hotspot (tampilan hi-fi); ikon lain yang dipilih pengguna
  menggantikan titik itu lewat `attr(data-icon)`.

### `navLinkController.php`

- Kontrak GET (`scene_id`, `all=1`), POST form, bulk JSON, dan DELETE body sama dengan PHP.
- PHP lebih ketat: pitch -90..90, yaw dinormalisasi 0..360, `target_scene_id` harus ada dan berbeda dari
  scene asal, update mensyaratkan `scene_id` cocok, dan satu baris tidak valid membatalkan seluruh batch
  (fake melompati baris itu). **Keputusan:** ikuti PHP; frontend memvalidasi sebelum mengirim.
- Balasan bulk PHP tidak memuat `saved`; layar hanya memakai `message`/`data`, jadi tidak perlu ditambah.

### `observationController.php`

- Lampiran mengikuti PHP: foto JPG/PNG/WEBP maks 8 MB, video MP4/WEBM/MOV/M4V maks 25 MB, maks 5 media,
  simpan dengan `has_media_field` + `media_paths[]`.
- **Pekerjaan PHP Fase 2:** setiap baris daftar harus membawa `media` (daftar path). PHP baru
  menyediakannya di detail (`observationController.php:446`); fake menambahkannya di semua baris karena
  layar Scene memakainya untuk mengedit lampiran tanpa membuka detail.
- **Unggah media:** PHP membaca `$_FILES['file']`, fake memakai `media`. Frontend baru memakai nama
  `file`; tidak perlu alias di PHP.
- **Bulk update:** PHP membatalkan seluruh batch bila satu baris tidak valid (fake melompatinya), dan
  `type` kosong disimpan `NULL` (fake memakai `Other`). Frontend memvalidasi baris dan selalu mengirim
  `type` (default `Other`).
- Waktu dicatat UTC di PHP (`gmdate`); prototipe memakai jam lokal. Lihat "Audit stempel waktu".

### `piController.php`

- `batch`, `settings`, dan `test` mengikuti 14.8.0: `POST ?action=batch` dengan JSON `{ paths: [...] }`
  (maks 100, kosong → `data: []`, PI belum dikonfigurasi → baris `Not Configured`). Viewer membaca
  `pollInterval` dan `staleMinutes` dari `action=settings`.
- Viewer menampilkan badge nilai di hotspot tag dan penanda basi (`atlasPiIsStale`: ambang per tag, lalu
  bawaan Pengaturan, lalu 5 menit). Penanda basi dihitung ulang tiap detik.
- Simulasi saja (dibuang): angka dasar per titik `SIM_BASE` dan titik beku `FROZEN` (`UTL.PI3102.PV`,
  timestamp tetap) di `fake-server/pi.js`. Kolom `pi_var_name` data contoh dikosongkan karena di aplikasi
  itu nama variabel. Uji koneksi palsu tidak menghubungi server.
- Nilai PI simulasi tidak punya batas bawah/atas atau status alarm.

### `dashboardController.php`

- Kontrak sama dengan 14.8.0: `{ status, canViewUsers, generatedAt, stats: { kpis, obsByStatus,
  simRunsPerScenario, savedDocsFolders, tagsPerScene, usersByRole, activity } }`. Statistik pengguna hanya
  untuk admin.
- Perbedaan:
  - Dokumen dihitung dari berkas `data/reports/` (fake dari tabel `rp_docs`); hasilnya sama dengan
    pustaka dokumen, jadi PHP tidak diubah.
  - `usersByRole` dan teks aktivitas memakai bahasa Indonesia; `obsByStatus` tetap memakai kunci status
    mentah (`Open`, `In Progress`, `Closed`) karena layar sudah punya `atlasStatusLabel`. Pekerjaan PHP
    Fase 2 (lihat "Pekerjaan PHP final").
  - `generatedAt`, `last_seen`, dan cap waktu aktivitas UTC. Layar mengonversi ke jam lokal.
- Ringkasan menampilkan semua kartu dashboard asli dalam gaya baru, ditambah antrean "Perlu ditindak"
  (keputusan pemilik 2026-11-07).

### `proceduresController.php`

- Kontrak sama dengan 14.8.0 (`?what=scenarios|runs|users`, `save_scenario`, `save_run`,
  `delete_scenario`, `delete_run`). Penilaian `psScore` adalah port baris demi baris dari `procedure-sim.js`.
- PHP memvalidasi skor 0..100, `outOfOrder >= 0`, keberadaan skenario, dan pemilik run. Frontend harus
  memvalidasi hal yang sama agar pesan galat muncul sebelum request.
- Run yang belum selesai tidak disimpan. Pindah layar di tengah simulasi meminta konfirmasi.
- Editor dan simulator memakai field `procedure-sim.js`:
  - `timing.checkpointMinutes`, `enrolled`.
  - Per langkah: `title`, `waitDelay`, `waitMessage`.
  - Konfirmasi saat langkah dikerjakan di luar urutan.
  - Filter peserta di evaluasi dan PDF hasil run (teks jsPDF).

### `reportController.php`

- GET memakai `?what=` dan unggahan memakai field `file`, sama dengan PHP.
- **Dokumen pustaka (`rp_docs`):** PHP memindai `data/reports/` dan membalas
  `{ name, display_name, folder, size, mtime, path }`; `path` sudah berupa URL
  `reportController.php?action=download&name=&folder=` yang bisa dipakai langsung oleh tautan unduh.
  Tidak ada `created_by` (filesystem tidak menyimpannya); layar menampilkan `-` atau menghapus kolom itu.
- **Tambahan:** `?what=outbox` hanya ada di prototipe (lihat "Dibuang"). Tab "Kotak keluar" dibuang.
- `save_report_pdf` PHP mengembalikan `download_url` dan `expires` sungguhan (token `rp_share` berlaku
  30 hari); prototipe mengosongkannya. Layar boleh memakai `download_url` bila ada.
- **Cakupan grup:** prototipe membatasi baris data laporan (temuan, scene, tag) ke scene di grup. Aplikasi
  lama hanya menyaring snippet yang punya `filterScene`, sehingga snippet tanpa filter tetap memuat semua
  area.
- **Grup tanpa scene terpilih (`sceneIds: []`) berarti semua scene**, termasuk scene yang ditambahkan
  nanti. Grup contoh "Semua area" memakai arti ini.
- "Simpan ke pustaka" memakai `upload_doc` (admin saja, seperti PHP). Kontributor mengirim email dan
  mengunduh PDF; pengunjung mengunduh PDF dan mencetak.
- Riwayat mencatat unduh PDF dan cetak dengan `action: 'print'` (sama dengan aplikasi).
- **Bagian laporan** (snippet) diedit di kolom kiri tab Susun. PHP masih memakai label "Snippet"; ganti
  `rpEntityLabel('rp_snippets')` menjadi "Bagian laporan". Menghapus bagian juga harus mengeluarkan id dari
  `snippetIds` setiap template dalam satu transaksi (sekarang dilakukan di layar; aplikasi lama
  meninggalkan id yatim).
- **Unggah dokumen bebas** (admin) lewat `upload_doc`, satu berkas per permintaan, dengan folder dan
  pencarian di tab Pustaka. Balasan PHP tidak membawa `path`; layar memuat ulang daftar setelah unggah.
- Satu sumber isi dokumen (`atlasBuildReportBody`) dipakai untuk pratinjau, cetak, PDF, dan badan email,
  sama seperti `rpBuildReportDoc` aplikasi.

## Sudah berubah di 14.8.0

- Fase 0 (2026-11-12) selesai: seluruh controller di bagian atas sudah dicocokkan dengan kode 14.8.0.
  Tidak ada lagi kontrak yang "belum diaudit"; ringkasan selisih ada di bawah.

## Hasil audit Fase 0 (2026-11-12)

Perbandingan setiap handler `js/fake-server/*` dengan controller PHP 14.8.0. Kolom Fase kosong berarti
tidak ada perubahan yang diperlukan.

| Controller | Selisih yang ditemukan | Keputusan | Fase |
| --- | --- | --- | --- |
| `getScenes.php` | Tidak ada. GET hanya untuk akun approved, `SELECT * FROM scenes ORDER BY id DESC`; layar mengurutkan sendiri. | Tidak diubah. | - |
| `configFormController.php` | Klaim lama sudah tidak berlaku: `title` terpisah (`:69-71`, kosong = `sceneId`) dan balasan memuat `id` (`:283`). PHP membolehkan lat/long kosong; fake mewajibkan GPS. | Ikuti PHP (GPS opsional); form baru boleh mewajibkan GPS. | 3 |
| `deleteScene.php` | PHP menghapus nav link (asal & tujuan), tag, observation, panorama, dan berkas lampiran observation. Berkas datasheet tag di `uploads/datasheets/` tidak ikut terhapus. | Hapus berkas datasheet lokal milik tag scene (hanya path `uploads/datasheets/`, URL `http(s)` dilewati) dan catat `upload_events`; baris `upload_events` tidak dihapus. | 2 |
| `tagController.php` | `upload_datasheet`, `DELETE` body id, bulk `{saved,data}`, dan `pi_stale_minutes` sudah ada. Hanya `tagSafeUrl` menolak `idb:`. | Server tidak diubah; buang cabang `idb:` di frontend. | 3 |
| `navLinkController.php` | PHP memvalidasi pitch -90..90 dan yaw 0..360, membatalkan seluruh batch bila satu baris invalid, update mensyaratkan `scene_id` cocok. Balasan bulk PHP tanpa `saved`; fake longgar dan melompati baris invalid. | Ikuti PHP (lebih aman); frontend memvalidasi sebelum kirim dan tidak memakai `saved`. | 3 |
| `observationController.php` | Daftar tidak membawa `media` (detail membawa objek `{path,name,type}`). PHP membaca `$_FILES['file']`, fake `media`. Bulk PHP membatalkan seluruh batch; `type` kosong disimpan `NULL` (fake `Other`). | Tambah `media` per baris daftar (array path, bukan objek). Frontend memakai field `file`, selalu mengirim `type` (default `Other`), dan memvalidasi baris. | 2 (media), 3 (frontend) |
| `proceduresController.php` | Kontrak sama. PHP menambah validasi skor 0..100, `out_of_order >= 0`, skenario harus ada, dan menolak menimpa run milik user lain. Default `start_time` gmdate tanpa zona, tetapi klien selalu mengirim ISO Z. | Ikuti PHP; frontend mengirim `startTime`/`endTime` ISO. | - |
| `reportController.php` | `rpEntityLabel('rp_snippets')` = "Snippet"; `delete_snippet` tidak membersihkan `snippetIds` di template. `?what=docs` tanpa `created_by`, `path` sudah URL unduh. `download_url` nyata (token 30 hari); tidak ada `outbox`. | Ubah label + bersihkan `snippetIds` semua template dalam satu transaksi. UI: buang tab kotak keluar, tampilkan `-`/hapus kolom `created_by`, pakai `path`/`download_url` apa adanya. | 2 (PHP), 3 (UI) |
| `dashboardController.php` | Dokumen dari berkas `data/reports/` (fake dari `rp_docs`) tetapi hasilnya ekuivalen. `usersByRole` dan teks aktivitas masih Inggris/status mentah. `generatedAt` dan `last_seen` UTC. | Ubah `usersByRole` dan teks aktivitas ke bahasa Indonesia; `obsByStatus` tetap kunci status mentah; sesuaikan peta label dashboard yang sekarang. | 2 |
| `piController.php` | Sama. Fake menambah `simulated` dan uji koneksi palsu. | Tidak diubah; `simulated` dan label simulasi dibuang. | - |
| `auth.php` | `session_check` hanya `{valid, reason?}`; tidak ada `set_idle_minutes`; logout hanya GET `?logout=true&csrf=`; login/register form POST + flash (fake JSON); `session_activity` cocok. | Layar masuk memakai form POST + `csrf`; UI idle dan pengaturan idle dibuang; logout memakai URL GET; tidak perlu mode JSON. | 3 |
| `getAccounts.php` | `?format=json` **sudah ada** dan mengembalikan `{id, username, role, status, created_at, updated_at, last_seen}`. Tidak ada filter `status`; urutan `created_at ASC` lalu status CASE. | Tidak diubah; layar mengambil semua lalu mengelompokkan sendiri, filter status tidak dipakai. | - |
| `userManagement.php` | Pesan dan validasi sama; PHP lebih ketat untuk akun sendiri. `delete_user` tidak menghapus baris `user_presence` (fake menghapus), sehingga akun terhapus bisa terhitung "aktif" sampai 15 menit. | Tambah hapus `user_presence` saat `delete_user`. | 2 |

### Audit stempel waktu

UTC berarti PHP menulis waktu UTC tanpa zona (`gmdate`, `CURRENT_TIMESTAMP`, `datetime('now')`) atau ISO
ber-zona (`gmdate('c')`). Tampilan harus mengonversi ke jam lokal. Tanggal murni tidak dikonversi.

| Kolom | Sumber | Isi |
| --- | --- | --- |
| `users.created_at`, `users.updated_at` | `CURRENT_TIMESTAMP`, `DATETIME('now')` | UTC |
| `user_presence.last_seen` | `datetime('now')` | UTC |
| `observations.created_at`, `updated_at`, `status_change_date` | `gmdate`, `CURRENT_TIMESTAMP` | UTC |
| `observation_attachments.created_at` | `gmdate` saat sync, `CURRENT_TIMESTAMP` | UTC |
| `observation_status_history.changed_at` | `gmdate`, `CURRENT_TIMESTAMP` | UTC |
| `tags.created_at`, `tags.updated_at` | `CURRENT_TIMESTAMP`, `gmdate` | UTC |
| `procedures.created_at`, `procedure_runs.created_at` | `CURRENT_TIMESTAMP` | UTC |
| `procedure_runs.start_time`, `end_time` | ISO Z dari klien | UTC |
| `rp_report_log.timestamp` | `gmdate('c')` | UTC ber-zona |
| `rp_snippets/rp_templates/rp_groups.updated_at` | `CURRENT_TIMESTAMP` | UTC |
| `upload_events.created_at` | `CURRENT_TIMESTAMP` | UTC |
| `rp_share.created_at`, `expires_at` | `gmdate('c')` | UTC ber-zona |
| `dashboardController.generatedAt` | `gmdate` | UTC |
| `login_attempts.attempted_at` | epoch detik | UTC |
| `data/reports` `mtime` | `filemtime` | epoch detik (UTC) |
| `observations.due_date` | input `Y-m-d` | tanggal murni |
| `tags.install_date` | input tanggal | tanggal murni |
| `scenes.capture_date` | `configFormController.php:89-98`, disimpan apa adanya | jam dinding lokal tanpa zona (`Y-m-d\TH:i[:s]` atau `Y-m-d`) |

Aturan porting:

- Bungkus kolom UTC dengan `atlasUtcLocal` (sudah ada di `js/atlas/bridge.js`) sebelum `atlasFmt`.
- Jangan mengonversi `due_date`, `install_date`, dan `capture_date`.
- Prototipe menulis jam lokal (`fsNow()`), jadi saat porting `AtlasClock` dibuang dan hanya kolom UTC yang
  dikonversi. Tanpa ini, waktu tampil bergeser 7 jam (WIB).

### Pekerjaan PHP final untuk Fase 2

1. `observationController.php`: tambah `media` (array path) pada `OBS_SELECT` dan `OBS_SELECT_COMPACT`.
   Hindari N+1: agregasikan sekali per baris di SQL (mis. `GROUP_CONCAT(file_path, char(31))` lalu dipecah
   di `obsDecorate`). Detail tetap memakai objek `{path, name, type}`.
2. `dashboardController.php`: `usersByRole` → `Admin`/`Kontributor`/`Pengunjung`/`Menunggu`; teks aktivitas
   → `Temuan baru:`, `Tag baru:`, `X → Terbuka/Dikerjakan/Selesai`, `Laporan dikirim/dicetak/disimpan:`.
   `obsByStatus` tetap `Open`/`In Progress`/`Closed`. Sesuaikan kunci `ROLE_COLOR`/`ROLE_LABEL` di
   `js/atlas/dashboard-page.js` pada commit yang sama.
3. `reportController.php`: `rpEntityLabel('rp_snippets')` → "Bagian laporan"; `delete_snippet` menghapus id
   dari `snippetIds` setiap `rp_templates.data` dalam transaksi yang sama.
4. `deleteScene.php`: hapus berkas `uploads/datasheets/...` milik tag scene sebelum baris tag dihapus, lalu
   catat `upload_events` setelah commit. Hanya path lokal; URL datasheet eksternal tidak disentuh.
5. `userManagement.php`: `delete_user` juga menghapus baris `user_presence` dengan username akun tersebut.

Tambahkan uji `tests/api.sh` untuk kelima butir. Dicabut dari rencana Fase 2 lama karena sudah ada di
14.8.0: `configFormController.php` (title/id), `tagController.php` (upload datasheet + DELETE), dan
`getAccounts.php` (`format=json`). Tidak ada perubahan `auth.php` yang diperlukan.

## Peta

- Leaflet dari `lib/` dengan tile OpenStreetMap (`https://{s}.tile.openstreetmap.org/...`, butuh
  internet). Bila tile gagal, peta menampilkan catatan dan penanda scene tetap tampil.
- Dipakai di minimap Viewer (semua scene, scene aktif, kompas dengan sektor pandang), pemilih koordinat
  Scene, dan dialog pembanding EXIF.
- `window.__atlasTileUrl` hanya untuk uji (tile lokal), dibuang saat porting.
- Animasi zoom Leaflet dimatikan karena peta sering dibuang saat layar dirender ulang.

## Tag, temuan, dan tautan di layar Scene

- Layar Scene punya seksi "Tag di scene ini", "Temuan di scene ini", dan "Tautan dari scene ini" di bawah
  formulir scene. Ini setara seksi Tag, `obsConfigSection`, dan `navLinksSection` di
  `partials/configPage.php` lama. Viewer tetap bisa menambah dan mengubah ketiganya.
- Field, data yang dikirim, unggahan datasheet/lampiran, dan hapus ada di `js/frontend/entity-forms.js`
  (`AtlasEntityForms`), dipakai Viewer dan Scene. Saat porting cukup satu set partial formulir.
- Posisi dipilih lewat `AtlasViewerEdit.requestPick(sceneId, teks, 'scene')`: pindah ke Viewer, klik titik,
  kembali ke `#scene` dengan isian formulir dipulihkan. Pandangan saat tiba tautan dipilih dengan cara yang
  sama di scene tujuan. Tidak ada kontrak controller baru; yang dipakai sama dengan Viewer.

## Pengguna

- Prototipe mencari dan membagi halaman "Akun aktif" di browser (10 per halaman). PHP `getAccounts.php`
  membagi halaman di server dengan `$limit = 10` dan `search_username`; pilih salah satu saat porting.

## Lain-lain

- Tag peralatan disembunyikan dari pengunjung (sesuai CLAUDE.md: Tag Editor hanya admin/kontributor).
- Toast ada di kanan atas dan tidak menangkap klik, kecuali tombol tutupnya.
- Warna tema gelap memakai token di kedua blok gelap (`prefers-color-scheme` dan `data-theme="dark"`).
  Jangan menulis warna komponen hanya untuk `[data-theme="dark"]`.
- `atlasAvatarHtml(username)` ada di `utils.js` dan dipakai bersama oleh shell dan layar Pengguna.

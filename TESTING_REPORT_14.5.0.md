# Laporan Pengujian Fitur — ATLAS 3SIXTY 14.5.0

- **Tanggal pengujian:** 2 November 2026
- **Versi aplikasi:** 14.5.0 (deteksi PI stale/frozen)
- **Lingkungan:** PHP 8.2.12 (CLI), SQLite/PDO, Node.js v24.19.0
- **Metode:** suite otomatis (`tests/run.sh`) + pengujian UI manual pada instance terisolasi
- **Instance UI:** `http://127.0.0.1:8098` dengan salinan aplikasi, database, dan uploads terpisah
- **Data asli:** aplikasi live di port 8000 dan `database/database.db` **tidak disentuh**

---

## 1. Ringkasan hasil

| Jenis pengujian | Hasil |
|---|---|
| Unit test JavaScript | **17 lulus / 0 gagal** |
| Integrasi API (`tests/api.sh`) | **324 lulus / 0 gagal** |
| Pemeriksaan sintaks PHP | **35 / 35 file valid** |
| Pemeriksaan sintaks JavaScript | **20 / 20 file valid** |
| Pengujian UI per modul | **9 modul inti diuji, semua alur utama PASS** |
| Error console browser | **0 error** (hanya 1 log informatif minimap) |
| Request jaringan gagal | **0** (54 request tercatat, semuanya HTTP 200) |

**Kesimpulan:** seluruh alur utama dan sub-fitur berfungsi, termasuk fitur baru deteksi PI stale. Ditemukan **2 bug fungsional tingkat sedang** pada modul Procedures dan **2 temuan minor** (Reports dan Users), plus 2 catatan kebersihan kode/UI. Tidak ada temuan kritis yang memblokir penggunaan.

---

## 2. Cakupan dan cara pengujian

1. **Otomatis**
   - `bash tests/run.sh` menjalankan 17 unit test JavaScript dan 324 assertion integrasi API pada server + database sementara di port 8099.
   - `php -l` untuk seluruh file PHP aplikasi dan helper.
   - `node --check` untuk seluruh file `js/frontend/*.js`.

2. **UI manual terisolasi**
   - Salinan aplikasi + database + uploads dibuat di direktori sementara; dua panorama nyata dipakai agar Viewer dan Procedures dapat diuji.
   - Login dilakukan bergantian sebagai **admin**, **contributor**, dan **visitor**.
   - Setiap perubahan diverifikasi silang ke database SQLite instance uji dan ke respons API.
   - Tombol cetak/print sengaja tidak diklik agar dialog print tidak memblokir sesi browser; preview PDF diverifikasi lewat konten iframe dan file PDF di disk.

---

## 3. Hasil per modul

### 3.1 Autentikasi, sesi, dan hak akses — PASS

| Pengujian | Hasil |
|---|---|
| Login admin / contributor / visitor | PASS |
| Logout dan kembali ke form login | PASS |
| Visitor: tab Config, Nav Links, Tag Editor, Users tersembunyi | PASS |
| Visitor: Data Manager read-only (`data-can-edit="0"`, 0 input/select aktif, tombol tambah tersembunyi) | PASS |
| Contributor: Users tersembunyi; Config/Nav Links/Tag Editor/Observations tersedia | PASS |
| Contributor: Data Manager dapat mengedit (`data-can-edit="1"`), tetapi bukan admin (`data-admin="0"`) | PASS |
| Contributor: tombol Pengaturan PI, tambah snippet/template/group, dan konfigurasi email tersembunyi | PASS |
| Admin: seluruh tab dan tombol admin tersedia | PASS |
| Proteksi hapus akun sendiri | PASS — server menolak dengan pesan "Anda tidak dapat menghapus akun Anda sendiri." |
| `auth.php?action=session_check` | PASS — HTTP 200 |

### 3.2 Viewer 360° — PASS

- Pergantian scene, zoom, pencarian tag, dan minimap Leaflet berfungsi.
- Popup tag menampilkan deskripsi, equipment details, nilai PI, dan link.
- Kartu detail observation dari viewer tampil lengkap: status, PIC, due date, media, serta **riwayat status 2 entri** (Open → In Progress).
- Tautan "Lihat di viewer" dari Data Manager berpindah ke tab Viewer, memilih scene yang benar, dan membuka kartu observation.

### 3.3 Config & manajemen scene — PASS

- Daftar scene, tambah scene, edit, hapus, serta unggah panorama berfungsi.
- Panorama tersimpan sebagai `uploads/panos/<file>` dan tampil di viewer.
- Penghapusan scene turut membersihkan file panorama terkait.
- Form nav link, tag, observation, dan pengaturan PI dapat dibuka dan disimpan.
- Guard "tidak ada perubahan" menghasilkan toast **"Tidak ada perubahan untuk disimpan"**.

### 3.4 Nav Links / Tag Editor / Observations (Data Manager) — PASS

| Pengujian | Hasil |
|---|---|
| Inline edit + indikator baris dirty + Save All | PASS |
| Modal tambah nav link / tag / observation | PASS |
| Filter status observation (Closed → 0 baris, In Progress → 1 baris) | PASS |
| Pencarian observation (`zzz` → kosong, `Kebocoran` → 1 baris) | PASS |
| Ubah status inline Open → In Progress | PASS — tersimpan ke DB + baris baru di `observation_status_history` |
| Edit observation lewat form | PASS — PIC berubah menjadi "Tim Maintenance QA" dan tersimpan |
| Tambah observation baru (termasuk pin posisi dari viewer) | PASS |
| Hapus observation | PASS — jumlah baris 2 → 1 |
| Lihat media gallery (2 foto/video) | PASS |
| Ekspor CSV dari Data Manager | PASS — blob `text/csv` 460 byte untuk 2 baris Tag Editor |
| Kolom dan validasi `pi_stale_minutes` | PASS — nilai disimpan, divalidasi 1..10080 menit |

### 3.5 Reports — PASS

| Pengujian | Hasil |
|---|---|
| Tambah snippet (Text Note) | PASS |
| Edit snippet | PASS — teks baru tersimpan dan dirender ulang |
| Hapus snippet | PASS |
| Tambah template berisi snippet | PASS |
| Edit template | PASS |
| Preview template dari kartu "Generate Report" | PASS — iframe `srcdoc` berisi judul template dan teks snippet |
| Preview dari toolbar Snippets (tanpa template) | PASS — seluruh snippet ikut |
| Simpan PDF ke Library | PASS — file 35.600 byte, header `%PDF-1.3`, baris log `save` tercatat |
| Tab Documents menampilkan PDF tersimpan | PASS — ukuran 35 KB, tombol Download/Hapus |
| Hapus dokumen | PASS — file PDF terhapus (lihat temuan F-03 soal folder kosong) |
| Tambah/edit/hapus Group (scene + email) | PASS |
| Konfigurasi SMTP | PASS — tersimpan sebagai `rp_smtp_host`, `rp_smtp_port`, `rp_smtp_user`, `rp_smtp_password`, `rp_smtp_from`, `rp_use_tls`, `rp_public_base` |
| History laporan | PASS — entri `save` tampil lengkap |
| Kirim email sungguhan | Tidak diuji — tidak ada server SMTP; hanya penyimpanan konfigurasi yang diuji |

Catatan: iframe preview memakai sandbox sehingga `contentDocument` tidak dapat dibaca dari halaman induk. Ini perilaku keamanan yang wajar; konten diverifikasi dari atribut `srcdoc`.

### 3.6 Procedures — PASS (dengan 2 temuan)

| Pengujian | Hasil |
|---|---|
| Buat skenario 2 langkah | PASS |
| Editor langkah: judul, instruksi, scene, pitch/yaw, task | PASS |
| Edit langkah dan simpan | PASS |
| Mulai simulasi, tampilkan HUD + checklist | PASS (setelah workaround tinggi kanvas, lihat F-02) |
| Klik task salah | PASS — feedback "Incorrect. Try a different action." |
| Klik task benar | PASS — progres 1/2 lalu 2/2, checklist menandai langkah selesai |
| Finish simulasi | PASS — modal hasil "Procedure Passed! 95%" dengan rincian deduksi |
| Riwayat di tab Evaluation | PASS — 95% PASSED, durasi dan detail langkah benar |
| Filter Evaluation berdasarkan skenario dan user | PASS |
| Detail run + tabel langkah | PASS |
| Hapus run dan hapus skenario | PASS — DB kembali 0 procedure / 0 run |

**Temuan F-01 (sedang):** nilai baris task hilang saat menekan **+ Add Task** sebelum menyimpan langkah. Reproduksi: isi label task pertama → klik + Add Task → isi task kedua → Save Step. Hasilnya hanya task terakhir yang tersimpan. Penyebab: `psAddTaskRow()` me-render ulang daftar dari model `_psEditingStep.tasks`, sedangkan input DOM baru dibaca pada `psSaveStepEditor()` (`js/frontend/procedure-sim.js:1229-1235` dan `:1252-1258`). Dampak: operator kehilangan task yang sudah diketik dan skenario bisa tidak dapat diselesaikan bila task benar ikut hilang.

**Temuan F-02 (sedang, responsif):** pada lebar viewport ±831 px, kanvas simulasi memiliki tinggi **0 px** sehingga panorama dan hotspot tidak terlihat/terklik. Terukur: `#psPanoWrap` tinggi 258–260 px, tetapi `#psPanoDiv` (`.pnlm-container`) computed height `0px` dan canvas `0px`. Memberi tinggi eksplisit 260 px membuat kanvas langsung berukuran 778×260 px dan hotspot muncul. Area terkait: `css/responsive.css:185-186` (`#psSimulator { height:auto }`, `#psPanoWrap { height:48vh; min-height:260px }`) dan `css/procedures.css:89-96` (`#psPanoDiv { height:100% }`). Perlu tinggi definitif pada kontainer Pannellum di breakpoint ini (mis. `position:absolute; inset:0` atau tinggi eksplisit).

### 3.7 Dashboard — PASS

- KPI sesuai database: 2 pano scene, 2 info tag, 1 observation, 4 user.
- Distribusi observation per status, tag per scene, user per role, simulation performance, dan saved documents tampil.
- Tombol Refresh memperbarui timestamp ("Diperbarui …") dan data.
- Activity feed menampilkan kejadian terbaru (simpan report, perubahan status observation, tag baru).

### 3.8 User Management — PASS

| Pengujian | Hasil |
|---|---|
| Pencarian user (`admin` → 1 baris, `zzz` → "Tidak ada data ditemukan") | PASS |
| Ubah session idle timeout menjadi 20 menit | PASS — tersimpan di `settings` |
| Tambah akun `uitester` (visitor) | PASS — akun langsung approved |
| Ubah role menjadi contributor + status approved | PASS |
| Reset password | PASS — toast sukses (lihat F-04 soal tipe input) |
| Guard tanpa perubahan | PASS — "Tidak ada perubahan untuk disimpan" |
| Proteksi hapus akun sendiri | PASS |
| Hapus akun uitester | PASS — baris dan data terhapus |

### 3.9 Keamanan dan kebersihan data — PASS

- Visitor tidak dapat mengubah data; contributor dibatasi dari fungsi admin.
- Hapus akun sendiri ditolak server.
- Upload dibatasi tipe/ukuran; audit uploads (`tools/audit_uploads.php`) termasuk dalam suite otomatis.
- Tidak ada request jaringan gagal selama pengujian UI.
- Data asli tetap utuh: `database/database.db` tidak ditulis oleh pengujian; 4 panorama, video observation, dan folder report milik user masih ada.

---

## 4. Daftar temuan

| ID | Tingkat | Modul | Ringkasan | Bukti / lokasi |
|---|---|---|---|---|
| F-01 | Sedang | Procedures | Nilai task yang sudah diketik hilang saat klik "+ Add Task"; hanya task terakhir tersimpan | `js/frontend/procedure-sim.js:1229-1235`, `:1252-1258`; DB skenario hanya menyimpan "Tutup katup" |
| F-02 | Sedang | Procedures (responsif ≤860 px) | Kanvas simulasi 0 px sehingga panorama/hotspot tidak terlihat dan tidak dapat diklik | `css/responsive.css:185-186`, `css/procedures.css:89-96`; pengukuran 258/260 px vs 0 px |
| F-03 | Rendah | Reports — Documents | Hapus PDF hanya menghapus file, folder `data/reports/<Judul>` tetap kosong | `reportController.php:589-597`; folder "Uji Template" tersisa |
| F-04 | Rendah | Users | Input password baru pada prompt reset ber-type `text`, sehingga password terlihat saat diketik | `js/frontend/user-management.js:149-155`; atribut `type="text"` pada modal |
| F-05 | Info | Kode | `partials/observationsPage.php` tidak di-include mana pun (observations dikelola lewat `dataManagerPage.php`) | `index.php` dan hasil grep hanya menemukan referensi di file itu sendiri |
| F-06 | Info | Procedures | Kelas peringatan hotspot langkah berikutnya tidak diperbarui setelah langkah sebelumnya selesai, baru berubah saat panorama dimuat ulang | `ps-sim-hs-1` masih memiliki `ps-hs-warn` setelah progres 1/2 |

Seluruh temuan di atas **sudah diperbaiki pada versi 14.5.1**; rincian dan hasil verifikasinya ada di bagian 7.

---

## 5. Batasan pengujian

- Pengiriman email sungguhan tidak diuji (tidak ada kredensial SMTP); yang diuji hanya penyimpanan konfigurasi.
- Tombol Print / Save PDF tidak diklik agar dialog print tidak memblokir otomasi browser; integritas PDF diverifikasi dari file hasil "Save to Library".
- Session idle timeout tidak diuji dengan menunggu 20 menit; hanya penyimpanan nilainya yang diverifikasi.
- Unggah dokumen Reports lewat UI tidak diulang karena sudah dicakup suite API; alur daftar, unduh, dan hapus dokumen diuji lewat PDF hasil generate.
- Pengujian UI dilakukan pada viewport 831×785 px (mode responsif), sehingga temuan F-02 muncul. Setelah perbaikan, F-02 diverifikasi ulang pada viewport yang sama dan F-01/F-04/F-06 diuji pada instance terisolasi baru.

---

## 6. Artefak dan pembersihan

- Server uji port 8098 dihentikan.
- Direktori aplikasi/database uji sementara dan file fixture unggahan dihapus.
- Tidak ada perubahan pada database live, uploads pengguna, atau folder report pengguna.
- Perubahan repo yang tersisa: pekerjaan fitur PI stale 14.5.0 sebelumnya (11 file kode/dokumen), `database/database.db` yang berubah karena pemakaian aplikasi live (bukan oleh pengujian), dan laporan ini. **Tidak ada commit** yang dibuat.

---

## 7. Perbaikan temuan pada 14.5.1

| ID | Perbaikan | Verifikasi |
|---|---|---|
| F-01 | `_psSyncTasksEditor()` menyalin label/correct/feedback dari DOM ke `_psEditingStep.tasks` sebelum render ulang, dipanggil di `psAddTaskRow()` dan handler hapus baris | Viewport 831×785: isi 2 baris ("A-edited"/"B-edited") bertahan setelah "+ Add Task" (3 baris) dan setelah hapus baris ke-2 (tersisa "A-edited"/"C-edited"); tersimpan ke API sebagai 2 task |
| F-02 | `#psPanoWrap` memakai `flex: none` pada media ≤900 px sehingga `height` berlaku dan `#psPanoDiv` 100% punya acuan pasti | Pada viewport 831×785: `#psPanoWrap` 377 px, `#psPanoDiv` 375 px, canvas 778×375, 2 hotspot ter-render dan dapat diklik (sebelumnya 0 px) |
| F-03 | Setelah `unlink` sukses, `rmdir(dirname(file))` dipanggil; folder dasar `data/reports` dikecualikan dan `rmdir` otomatis gagal bila folder masih berisi file lain | Assertion baru di `tests/api.sh` ("Folder laporan kosong ikut dihapus") lulus; suite API 325/325 |
| F-04 | Prompt reset password memakai `inputType: 'password'` (opsi ini sudah didukung `atlasPrompt`) | Modal "Reset password" diperiksa: `input.type === "password"`, modal terlihat |
| F-05 | `partials/observationsPage.php` dihapus karena tidak pernah di-include; observations tetap lewat `dataManagerPage.php` | `grep` tidak menemukan referensi lain; suite API tetap lulus |
| F-06 | `_psRefreshHotspotStates()` menghitung ulang `ps-hs-done`/`ps-hs-warn` untuk seluruh hotspot scene aktif dan dipanggil setiap langkah selesai | Langkah 1 selesai: hotspot 1 berkelas `ps-hs-done`, hotspot 2 kehilangan `ps-hs-warn` tanpa reload panorama |

**Verifikasi akhir 14.5.1:** `bash tests/run.sh` → 17/17 unit JS, **325/325** API; `php -l` 41/41 file valid; `node --check` 20/20 file valid; UI terisolasi hanya mencatat satu error console dari upaya iframe yang sengaja diblokir CSP aplikasi, tanpa error dari kode aplikasi. Server dan direktori uji sudah dihentikan/dihapus; database live, uploads pengguna, dan folder report pengguna tidak disentuh. **Tidak ada commit** yang dibuat.

---

## 8. Tambahan 14.5.2 — data scene terhapus di Data Manager

**Masalah:** setelah scene dihapus lewat Config, halaman Nav Links, Tag Editor, dan Observations masih menampilkan baris milik scene tersebut karena cache `DM_MODES` dan `scenesData` global hanya dimuat sekali.

**Perbaikan:**
- `dmOnSceneDeleted(sceneId)` di `data-manager.js` menyaring baris ketiga mode berdasarkan `scene_id` (nav link juga `target_scene_id`), membersihkan staging untuk baris yang hilang, mereset filter scene/area yang tidak lagi ada, dan menandai mode perlu dimuat ulang bila tidak ada staging lain.
- `refreshScenesAfterDelete()` di `scene-management.js` dipanggil setelah hapus scene sukses: menyegarkan `scenesData`/dropdown viewer lewat `fetchScenesFromDB()`, memilih scene pertama yang tersisa di Config, dan memindahkan viewer ke scene tersisa bila panorama yang tampil ikut terhapus.
- `populateSceneDropdown()` memilih opsi berdasarkan `viewerSceneId` agar index tidak menunjuk scene yang salah setelah daftar bergeser.

**Verifikasi UI terisolasi (dua scene, masing-masing punya nav link, tag, dan observation):**
1. Cache ketiga mode dimuat lebih dulu → Nav Links 2 baris, Tag Editor 2 baris, Observations 2 baris.
2. Scene 1 dihapus lewat Config (dengan viewer sedang menampilkan scene 1).
3. Hasil: Nav Links 0 baris (termasuk link dari scene 2 yang menuju scene 1), Tag Editor 1 baris (SCN-2), Observations 1 baris (SCN-2), filter scene hanya "SCN-2", `scenesData` hanya berisi scene 2, dropdown viewer menunjuk "Scene Two", dan `viewerSceneId` berpindah ke scene 2. Tidak ada error console; `bash tests/run.sh` tetap 17/17 unit JS + 325/325 API.

Server dan direktori uji dihentikan/dihapus; database live dan uploads pengguna tidak disentuh. **Tidak ada commit** yang dibuat.

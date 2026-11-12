# Tes ATLAS 3SIXTY

Suite ini menguji logika frontend murni dan endpoint PHP tanpa menyentuh data
produksi.

## Menjalankan

Prasyarat: PHP 8.x dengan ekstensi `pdo_sqlite`, Node.js 18+, `curl`, dan Bash
(Git Bash di Windows).

```bash
bash tests/run.sh
```

Tes terpisah:

```bash
node tests/js/utils.test.js      # unit test fungsi di js/atlas/utils.js + bridge.js
bash tests/api.sh                # integrasi HTTP seluruh controller
ATLAS_TEST_PORT=8123 bash tests/api.sh   # ganti port (default 8099)
node --test tests/e2e/smoke.test.mjs     # uji browser e2e (butuh Chrome/Edge)
node --test tests/e2e/auth.test.mjs      # layar Masuk, akun ditinjau, menu per peran
```

Uji e2e memakai `tests/e2e/lib/server.mjs`: aplikasi disalin ke folder
sementara dengan database contoh dari `tests/fixtures/demo-data.json` (hasil
`node tests/fixtures/export-demo.mjs`), lalu login dilakukan lewat form Masuk
sungguhan. Port dipilih otomatis dan folder sementara dihapus setelah tes.
Screenshot rute: `node tests/e2e/lib/shot.mjs <folder> <as|-> <rute,...> [tema]`.

## Isolasi data

`tests/api.sh` menyalin file aplikasi ke folder sementara, membuat database
SQLite baru di folder itu, dan memakai `uploads/` kosong di dalam salinan.
Server uji berjalan di `127.0.0.1` pada port terpisah dari aplikasi live, lalu
seluruh folder sementara dihapus saat tes selesai (termasuk bila gagal).

Konsekuensinya:

- `database/database.db` dan `uploads/` milik aplikasi asli tidak pernah dibaca
  atau diubah.
- Tidak ada koneksi ke instans aplikasi yang sedang berjalan di port lain.
- Akun uji (`admin`, `contributor`, `visitor`, `pending`) hanya dibuat di
  database sementara dengan password `TestPass#2026`.

## Cakupan

- Autentikasi: status HTTP 401/403, penolakan CSRF, registrasi (duplikat/lemah/
  tidak sama), lockout 5 percobaan gagal, logout ber-CSRF, dan pencabutan sesi
  setelah reset password atau akun dihapus.
- Scene: tambah/edit/hapus, validasi file dan koordinat/tanggal/pitch/HFOV, serta
  siklus hidup panorama (termasuk pembersihan file saat validasi gagal atau
  scene hilang).
- Tag, nav link, observation (termasuk media), validasi bulk update, batas 5
  media, dan cascade saat scene dihapus (tag, nav link, observation, lampiran,
  riwayat status, serta file fisik).
- User management: tambah, update, hapus, duplikat, password lemah, reset
  password, dan larangan mengubah/menghapus akun sendiri.
- PI settings/batch (termasuk batas 100 path), dashboard, Reports (CRUD
  snippet/template/group, log, email config, dokumen, tautan share PDF), dan
  Procedures (batas skor, kepemilikan run, `delete_run`).
- Kuota unggahan (HTTP 413 tanpa meninggalkan file), log `upload_events`, dan
  penolakan eksekusi skrip di folder `uploads/` serta file sensitif
  (`README.md`, `database/`, `.git`, `data/`) oleh `router.php`.
- `tools/audit_uploads.php`: dry-run, filter umur, penghapusan orphan, dan
  perlindungan file yang masih direferensikan database.
- Utilitas frontend: escape HTML, keamanan CSV/URL, parsing tanggal UTC,
  deteksi perubahan form, serta penyisipan token CSRF pada `fetch`.

## Catatan

- Tes API membutuhkan port yang bebas. Jika `8099` dipakai proses lain,
  jalankan dengan `ATLAS_TEST_PORT` lain.
- Kegagalan server ditampilkan bersama log PHP dari folder sementara.
- Suite ini tidak menguji tampilan browser; untuk itu gunakan checklist manual
  di `TESTING_REPORT.md`.
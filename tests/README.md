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
node tests/js/utils.test.js      # unit test fungsi di js/frontend/utils.js
bash tests/api.sh                # integrasi HTTP seluruh controller
ATLAS_TEST_PORT=8123 bash tests/api.sh   # ganti port (default 8099)
```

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

- Autentikasi, status HTTP 401/403, dan penolakan CSRF.
- Scene: tambah/edit/hapus, validasi file, dan siklus hidup panorama
  (termasuk pembersihan file saat validasi gagal atau scene hilang).
- Tag, nav link, observation (termasuk media), dan cascade saat scene dihapus.
- User management: tambah, update, hapus, duplikat, password lemah, dan
  larangan menghapus akun sendiri.
- PI settings/batch, dashboard, reports, dan procedures.
- Kuota unggahan (HTTP 413 tanpa meninggalkan file), log `upload_events`, dan
  penolakan eksekusi skrip di folder `uploads/` oleh `router.php`.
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
# Tes ATLAS 3SIXTY

Suite ini menguji logika frontend murni dan endpoint PHP tanpa menyentuh data
produksi.

## Menjalankan

Prasyarat: PHP 8.x dengan ekstensi `pdo_mysql`, MySQL/MariaDB aktif, Node.js 18+
(Node.js 22+ untuk e2e), `curl`, dan Bash (Git Bash di Windows). Akun database
harus dapat membuat/menghapus skema `atlas_test_*` serta tabel dan trigger di dalamnya.
Koneksi memakai `ATLAS_DB_HOST` (default `127.0.0.1`), `ATLAS_DB_PORT` (`3306`),
`ATLAS_DB_USER` (`root`), dan `ATLAS_DB_PASSWORD` (kosong). `ATLAS_DB_NAME` warisan
selalu diganti nama acak milik harness; MySQL tidak tersedia berarti tes gagal.

Jalankan dari akar repo. Semua path di bawah ini relatif terhadap akar repo.

```bash
bash "outside of program/tests/run.sh"
```

Tes terpisah:

```bash
node "outside of program/tests/js/utils.test.js"      # unit test fungsi di js/atlas/utils.js + bridge.js
bash "outside of program/tests/api.sh"                # integrasi HTTP seluruh controller
ATLAS_TEST_PORT=8123 bash "outside of program/tests/api.sh"   # ganti port (default 8099)
node --test "outside of program/tests/e2e/smoke.test.mjs"     # uji browser e2e (butuh Chrome/Edge)
node --test "outside of program/tests/e2e/auth.test.mjs"      # layar Masuk, akun ditinjau, menu per peran
```

Uji e2e memakai `outside of program/tests/e2e/lib/server.mjs`: aplikasi disalin ke folder
sementara dengan database contoh dari `outside of program/tests/fixtures/demo-data.json` (hasil
`node "outside of program/tests/fixtures/export-demo.mjs"`), lalu login dilakukan lewat form Masuk
sungguhan. Port dipilih otomatis dan folder sementara dihapus setelah tes.
Screenshot rute: `node "outside of program/tests/e2e/lib/shot.mjs" <folder> <as|-> <rute,...> [tema]`.

## Isolasi data

`tests/api.sh` dan server e2e menyalin aplikasi ke folder sementara, membuat
skema baru `atlas_test_<32 digit hex>` dari `database/schema_mysql.sql`, dan
memakai `uploads/` terpisah. Reset e2e mengosongkan tabel, menghapus trigger uji,
dan mengulang seed (termasuk ID awal). Helper menolak nama di luar pola itu dan
hanya menghapus skema dengan receipt kepemilikan dari proses pembuatan harness.
Server uji berjalan di `127.0.0.1` pada port terpisah dari aplikasi live; skema
serta folder sementara dihapus saat tes selesai (termasuk bila gagal). Jika
penghapusan database gagal, receipt dan folder dipertahankan untuk pemulihan.

Konsekuensinya:

- Skema live `atlas_3sixty`, `database/database.db`, dan `uploads/` milik aplikasi
  asli tidak pernah dibaca atau diubah.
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
  (`README.md`, `database/`, `.git`, `data/`, `outside of program/`, `app/`,
  `config/`, `routes/`, `views/`, `.env`) oleh `router.php`.
- `outside of program/tools/audit_uploads.php`: dry-run, filter umur, penghapusan orphan, dan
  perlindungan file yang masih direferensikan database.
- Utilitas frontend: escape HTML, keamanan CSV/URL, parsing tanggal UTC,
  deteksi perubahan form, serta penyisipan token CSRF pada `fetch`.

## Catatan

- Tes API membutuhkan port yang bebas. Jika `8099` dipakai proses lain,
  jalankan dengan `ATLAS_TEST_PORT` lain.
- Kegagalan server ditampilkan bersama log PHP dari folder sementara.
- Tes API tidak menguji tampilan browser; suite `outside of program/tests/e2e/` membuka Chrome/Edge
  sungguhan untuk memeriksa alur dan tata letak aplikasi.
- Regresi MySQL mencakup native prepared statements, waktu UTC, UPDATE tanpa
  perubahan, sudut tujuan pecahan, agregasi lampiran panjang, ID case-sensitive,
  hitungan prosedur di atas 127, dan metadata nama dokumen panjang. Tiga kasus
  terakhir memerlukan skema terbaru atau migrasi kompatibilitas pada database uji.
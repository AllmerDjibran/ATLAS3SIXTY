# outside of program

Folder ini berisi file yang **tidak dibutuhkan aplikasi saat berjalan**. Jangan
salin folder ini ke server produksi; `router.php` dan `.htaccess` juga memblokir
akses HTTP ke path `outside of program`.

Isi folder:

- `tests/` — unit test JavaScript, integrasi API, uji browser e2e, dan fixtures.
  Jalankan dari akar repo: `bash "outside of program/tests/run.sh"`.
- `tools/` — skrip CLI: `audit_uploads.php`, `backup_database.php`,
  `detect_mysql_port.php`, `migrate_procedures.php`. Contoh:
  `php "outside of program/tools/detect_mysql_port.php"`.
- `docs/` — sumber manual (`MANUAL_BOOK.md`, `MANUAL_*.md`), laporan audit dan
  optimasi, serta `docs/tools/build_manual_books.py` untuk membangun ulang tiga
  DOCX di `docs/` milik aplikasi:
  `py -3 "outside of program/docs/tools/build_manual_books.py"`.
- `prototype/` — salinan prototipe lama (`.proto-review`), dipakai fixtures
  untuk data contoh dan tile peta uji.
- `database-backups/` — arsip backup database lama (bukan data aktif).
- `skills-lock.json` — metadata tooling pengembangan.

Semua perintah dijalankan dari akar repo. File runtime tetap di root atau folder
runtime-nya: `index.php`, `router.php`, `.htaccess`, `.env.example`, `app/`
(`Controllers/`, `Core/`), `config/`, `routes/`, `views/`, `js/`, `css/`, `lib/`,
`assets/`, `uploads/`, `database/`, `data/`, dan tiga DOCX di `docs/`.

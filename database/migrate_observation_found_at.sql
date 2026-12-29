-- Kolom waktu temuan observation (found_at, UTC) untuk versi 17.4.0.
-- Cadangkan database terlebih dahulu; ALTER TABLE melakukan commit otomatis.
-- Jalankan SEBELUM memasang kode 17.4.0: menyimpan observation memakai kolom ini.
-- Lewati langkah 2-4 bila langkah 1 sudah menampilkan found_at.

-- 1) Periksa apakah kolom sudah ada. Hasil kosong berarti perlu ditambahkan.
SELECT `COLUMN_NAME`
FROM INFORMATION_SCHEMA.COLUMNS
WHERE `TABLE_SCHEMA` = DATABASE()
  AND `TABLE_NAME` = 'observations'
  AND `COLUMN_NAME` = 'found_at';

-- 2) Tambah kolom (boleh kosong dulu supaya baris lama bisa diisi).
ALTER TABLE `observations`
  ADD COLUMN `found_at` DATETIME NULL AFTER `created_at`;

-- 3) Temuan lama: waktu temuan = waktu input.
UPDATE `observations` SET `found_at` = `created_at` WHERE `found_at` IS NULL;

-- 4) Wajib diisi, bawaan waktu sekarang (sama dengan schema_mysql.sql).
ALTER TABLE `observations`
  MODIFY `found_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

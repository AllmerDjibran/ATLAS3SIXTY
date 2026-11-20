-- Riwayat draf template laporan (penyimpanan versi sebelumnya saat template diperbarui).
-- Cadangkan database terlebih dahulu; ALTER TABLE melakukan commit otomatis.
-- Lewati bila kolom previous_data sudah ada di tabel rp_templates.

ALTER TABLE `rp_templates`
  ADD COLUMN `previous_data` MEDIUMTEXT NULL AFTER `data`,
  ADD COLUMN `version` INT NOT NULL DEFAULT 1 AFTER `previous_data`;

-- Percepat allow-list titik PI non-admin dan daftar tag PI.
-- Cadangkan database terlebih dahulu; ALTER TABLE melakukan commit otomatis.
-- Lewati langkah 2 bila langkah 1 sudah menampilkan idx_tags_pi_tag.

-- 1) Periksa apakah index sudah ada. Hasil kosong berarti perlu dibuat.
SELECT `INDEX_NAME`
FROM INFORMATION_SCHEMA.STATISTICS
WHERE `TABLE_SCHEMA` = DATABASE()
  AND `TABLE_NAME` = 'tags'
  AND `INDEX_NAME` = 'idx_tags_pi_tag';

-- 2) Index awalan untuk kolom TEXT pi_tag.
ALTER TABLE `tags`
  ADD KEY `idx_tags_pi_tag` (`pi_tag`(191));

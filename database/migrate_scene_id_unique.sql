-- Jadikan scenes.scene_id unik tanpa membedakan huruf besar/kecil.
-- Cadangkan database terlebih dahulu; ALTER TABLE melakukan commit otomatis.
-- Kolom memakai utf8mb4_unicode_ci, jadi "P-1" dan "p-1" dianggap sama.

-- 1) Periksa duplikat. Hasil kosong berarti aman untuk langkah 2.
SELECT `scene_id`, COUNT(*) AS `jumlah`
FROM `scenes`
GROUP BY `scene_id`
HAVING `jumlah` > 1;

-- 2) Terapkan index unik (jalankan hanya bila langkah 1 kosong).
ALTER TABLE `scenes`
  ADD UNIQUE KEY `ux_scenes_scene_id` (`scene_id`);

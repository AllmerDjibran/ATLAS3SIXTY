-- Cadangkan database terpilih terlebih dahulu karena ALTER TABLE melakukan commit otomatis.
ALTER TABLE `nav_links`
  MODIFY `target_pitch` DOUBLE NULL,
  MODIFY `target_yaw` DOUBLE NULL;

ALTER TABLE `settings`
  MODIFY `key` VARCHAR(768) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

ALTER TABLE `procedures`
  MODIFY `id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

ALTER TABLE `procedure_runs`
  MODIFY `id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  MODIFY `scenario_id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  MODIFY `out_of_order` INT NULL;

ALTER TABLE `rp_groups`
  MODIFY `id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

ALTER TABLE `rp_snippets`
  MODIFY `id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

ALTER TABLE `rp_templates`
  MODIFY `id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

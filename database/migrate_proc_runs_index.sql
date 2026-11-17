-- Percepat riwayat simulasi prosedur (daftar run ORDER BY created_at DESC).
-- Cadangkan database terlebih dahulu; ALTER TABLE melakukan commit otomatis.
-- Lewati bila index dengan nama yang sama sudah ada (INFORMATION_SCHEMA).

-- 1) Index untuk admin (semua user) dan untuk riwayat per user.
ALTER TABLE `procedure_runs`
  ADD KEY `idx_proc_runs_created` (`created_at`),
  ADD KEY `idx_proc_runs_user_created` (`user_id`, `created_at`);

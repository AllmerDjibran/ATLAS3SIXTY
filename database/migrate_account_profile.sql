-- Profil akun mandiri + permintaan reset kata sandi.
-- Jalankan sekali pada database yang sudah berjalan:
--   mysql -u <user> -p <database> < database/migrate_account_profile.sql
ALTER TABLE `users` ADD COLUMN `avatar` VARCHAR(255) NULL AFTER `session_token`;

CREATE TABLE IF NOT EXISTS `password_reset_requests` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requested_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `handled_at` DATETIME NULL,
  `handled_by` VARCHAR(191) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_prr_user` (`user_id`),
  KEY `idx_prr_open` (`handled_at`, `requested_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `scenes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `scene_id` VARCHAR(191) NOT NULL,
  `title` TEXT NOT NULL,
  `area` TEXT NULL,
  `latitude` DOUBLE NULL,
  `longitude` DOUBLE NULL,
  `panorama` TEXT NOT NULL,
  `default_yaw` DOUBLE NULL,
  `default_pitch` DOUBLE NULL,
  `h_fov` DOUBLE NULL,
  `north_offset` DOUBLE NULL,
  `capture_date` VARCHAR(32) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_scenes_scene_id` (`scene_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` TEXT NOT NULL,
  `role` VARCHAR(16) NOT NULL DEFAULT 'visitor',
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `session_token` VARCHAR(64) NULL,
  `avatar` VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_users_username` (`username`),
  CONSTRAINT `chk_users_role` CHECK (`role` IN ('admin', 'contributor', 'visitor')),
  CONSTRAINT `chk_users_status` CHECK (`status` IN ('pending', 'approved', 'rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `tags` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `scene_id` INT NOT NULL,
  `icon` VARCHAR(16) NULL DEFAULT '📌',
  `label` TEXT NOT NULL,
  `description` TEXT NULL,
  `link` TEXT NULL,
  `pitch` DOUBLE NULL,
  `yaw` DOUBLE NULL,
  `equipment_id` TEXT NULL,
  `manufacturer` TEXT NULL,
  `model` TEXT NULL,
  `spec` TEXT NULL,
  `location` TEXT NULL,
  `install_date` VARCHAR(32) NULL,
  `datasheet_url` TEXT NULL,
  `pi_tag` TEXT NULL,
  `pi_unit` TEXT NULL,
  `pi_var_name` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `pi_stale_minutes` INT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_tags_scene` (`scene_id`),
  KEY `idx_tags_pi_tag` (`pi_tag`(191)),
  CONSTRAINT `fk_tags_scene` FOREIGN KEY (`scene_id`) REFERENCES `scenes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `nav_links` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `scene_id` INT NOT NULL,
  `target_scene_id` INT NOT NULL,
  `label` TEXT NULL,
  `symbol` VARCHAR(16) NULL DEFAULT 'up',
  `pitch` DOUBLE NULL,
  `yaw` DOUBLE NULL,
  `target_pitch` DOUBLE NULL,
  `target_yaw` DOUBLE NULL,
  PRIMARY KEY (`id`),
  KEY `idx_nav_links_scene` (`scene_id`),
  KEY `idx_nav_links_target` (`target_scene_id`),
  CONSTRAINT `chk_nav_links_symbol` CHECK (`symbol` IN ('up', 'down', 'right', 'left', 'up-right', 'up-left', 'down-right', 'down-left')),
  CONSTRAINT `fk_nav_links_scene` FOREIGN KEY (`scene_id`) REFERENCES `scenes` (`id`),
  CONSTRAINT `fk_nav_links_target` FOREIGN KEY (`target_scene_id`) REFERENCES `scenes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `observations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `observation_id` VARCHAR(191) NOT NULL,
  `scene_id` INT NOT NULL,
  `type` VARCHAR(64) NULL DEFAULT 'Other',
  `status` VARCHAR(32) NOT NULL DEFAULT 'Open',
  `status_change_date` DATETIME NOT NULL,
  `title` TEXT NOT NULL,
  `person_in_charge` TEXT NULL,
  `due_date` VARCHAR(32) NULL,
  `detailed_description` TEXT NULL,
  `pitch` DOUBLE NOT NULL,
  `yaw` DOUBLE NOT NULL,
  `created_by` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `found_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `title_or_description` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_observations_observation_id` (`observation_id`),
  KEY `idx_obs_scene` (`scene_id`),
  KEY `idx_obs_status` (`status`),
  KEY `idx_obs_due` (`due_date`),
  CONSTRAINT `chk_observations_type` CHECK (`type` IN ('Asset Integrity Issue', 'Scaffolding', 'Access Control', 'Safety Hazard', 'Environmental', 'Corrosion', 'Leak / Spill', 'Equipment Damage', 'Housekeeping', 'Work Permit', 'Other')),
  CONSTRAINT `chk_observations_status` CHECK (`status` IN ('Open', 'In Progress', 'Closed')),
  CONSTRAINT `fk_obs_scene` FOREIGN KEY (`scene_id`) REFERENCES `scenes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `observation_attachments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `observation_id` VARCHAR(191) NOT NULL,
  `file_path` TEXT NOT NULL,
  `file_size` BIGINT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_obs_attach` (`observation_id`),
  KEY `idx_obs_attach_latest` (`observation_id`, `id`),
  CONSTRAINT `fk_obs_attach_observation` FOREIGN KEY (`observation_id`) REFERENCES `observations` (`observation_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `observation_status_history` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `observation_id` VARCHAR(191) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `changed_by` TEXT NULL,
  `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_obs_history` (`observation_id`),
  CONSTRAINT `chk_obs_history_status` CHECK (`status` IN ('Open', 'In Progress', 'Closed')),
  CONSTRAINT `fk_obs_history_observation` FOREIGN KEY (`observation_id`) REFERENCES `observations` (`observation_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `login_attempts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ip` VARCHAR(64) NOT NULL,
  `attempted_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_login_ip` (`ip`, `attempted_at`),
  KEY `idx_login_time` (`attempted_at`),
  KEY `idx_login_user` (`username`, `attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `activity_log` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `category` VARCHAR(64) NOT NULL,
  `action` VARCHAR(128) NOT NULL,
  `severity` VARCHAR(16) NOT NULL DEFAULT 'info',
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NULL,
  `user_id` INT NULL,
  `role` VARCHAR(16) NULL,
  `ip` TEXT NULL,
  `user_agent` TEXT NULL,
  `entity` TEXT NULL,
  `entity_id` TEXT NULL,
  `summary` TEXT NOT NULL,
  `detail` TEXT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_activity_action` (`action`),
  KEY `idx_activity_category` (`category`),
  KEY `idx_activity_time` (`created_at`),
  KEY `idx_activity_user` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `upload_events` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `action` TEXT NOT NULL,
  `category` TEXT NULL,
  `path` TEXT NOT NULL,
  `bytes` BIGINT NULL,
  `username` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_upload_events_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `settings` (
  `key` VARCHAR(768) COLLATE utf8mb4_bin NOT NULL,
  `value` TEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_presence` (
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `last_seen` DATETIME NOT NULL,
  PRIMARY KEY (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `pi_webids` (
  `path` VARCHAR(512) NOT NULL,
  `webid` TEXT NOT NULL,
  PRIMARY KEY (`path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `procedures` (
  `id` VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  `title` TEXT NOT NULL,
  `description` TEXT NULL,
  `steps` MEDIUMTEXT NOT NULL,
  `grading` MEDIUMTEXT NULL,
  `timing` MEDIUMTEXT NULL,
  `enrolled` MEDIUMTEXT NULL,
  `created_by` TEXT NULL,
  `created_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_id` INT NULL,
  `enrolled_ids` MEDIUMTEXT NULL,
  `enrollment_scope` VARCHAR(32) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `procedure_runs` (
  `id` VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  `scenario_id` VARCHAR(64) COLLATE utf8mb4_bin NULL,
  `username` VARCHAR(191) COLLATE utf8mb4_unicode_ci NULL,
  `start_time` VARCHAR(40) NULL,
  `end_time` VARCHAR(40) NULL,
  `step_results` MEDIUMTEXT NULL,
  `score` INT NULL,
  `passed` TINYINT(1) NULL,
  `timed_out` TINYINT(1) NULL,
  `out_of_order` INT NULL,
  `created_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  `user_id` INT NULL,
  `scenario_snapshot` MEDIUMTEXT NULL,
  `run_state` VARCHAR(16) NOT NULL DEFAULT 'legacy',
  `wait_until` DOUBLE NULL,
  `action_log` MEDIUMTEXT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_proc_runs_scene` (`scenario_id`),
  KEY `idx_proc_runs_user` (`username`),
  KEY `idx_proc_runs_user_id` (`user_id`, `run_state`),
  KEY `idx_proc_runs_created` (`created_at`),
  KEY `idx_proc_runs_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rp_groups` (
  `id` VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  `data` MEDIUMTEXT NOT NULL,
  `updated_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rp_snippets` (
  `id` VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  `data` MEDIUMTEXT NOT NULL,
  `updated_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rp_templates` (
  `id` VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  `data` MEDIUMTEXT NOT NULL,
  `previous_data` MEDIUMTEXT NULL,
  `version` INT NOT NULL DEFAULT 1,
  `updated_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rp_report_log` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `action` TEXT NULL,
  `report_title` TEXT NULL,
  `recipients` TEXT NULL,
  `file_name` TEXT NULL,
  `user` TEXT NULL,
  `timestamp` VARCHAR(40) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rp_share` (
  `token` VARCHAR(64) NOT NULL,
  `file_name` TEXT NOT NULL,
  `folder` VARCHAR(512) NOT NULL DEFAULT '',
  `created_by` TEXT NULL,
  `created_at` VARCHAR(40) NULL,
  `expires_at` VARCHAR(40) NULL,
  PRIMARY KEY (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `password_reset_requests` (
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

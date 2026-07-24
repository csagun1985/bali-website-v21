CREATE TABLE IF NOT EXISTS `trip_memories` (
  `id` text PRIMARY KEY NOT NULL,
  `object_key` text NOT NULL,
  `caption` text NOT NULL DEFAULT '',
  `uploader` text NOT NULL,
  `created_at` text NOT NULL
);

CREATE TABLE IF NOT EXISTS `trip_memory_likes` (
  `memory_id` text NOT NULL,
  `user_email` text NOT NULL,
  `created_at` text NOT NULL,
  PRIMARY KEY (`memory_id`, `user_email`)
);

CREATE TABLE IF NOT EXISTS `trip_memory_owners` (
  `memory_id` text PRIMARY KEY NOT NULL,
  `delete_token` text NOT NULL
);

CREATE INDEX IF NOT EXISTS `trip_team_messages_group_created_idx`
  ON `trip_team_messages` (`group_id`, `created_at`);

CREATE INDEX IF NOT EXISTS `trip_memories_created_idx`
  ON `trip_memories` (`created_at`);

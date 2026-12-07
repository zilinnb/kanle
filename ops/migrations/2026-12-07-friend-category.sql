-- 友链分类字段（MySQL）
-- 在已有库执行一次；如果字段已存在会报 Duplicate column，可忽略。
ALTER TABLE friend_links
  ADD COLUMN category VARCHAR(50) NOT NULL DEFAULT '' AFTER avatar;

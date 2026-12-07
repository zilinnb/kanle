-- 头像服务选择：auto / weavatar / cravatar
ALTER TABLE site_settings
  ADD COLUMN avatarProvider VARCHAR(20) NOT NULL DEFAULT 'auto';

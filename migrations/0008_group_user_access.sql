ALTER TABLE portal_groups ADD COLUMN access_enabled INTEGER NOT NULL DEFAULT 1 CHECK (access_enabled IN (0, 1));
ALTER TABLE portal_users ADD COLUMN access_enabled INTEGER NOT NULL DEFAULT 1 CHECK (access_enabled IN (0, 1));

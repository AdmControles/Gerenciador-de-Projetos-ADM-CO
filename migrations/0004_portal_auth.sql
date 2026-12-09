CREATE TABLE IF NOT EXISTS portal_groups (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL COLLATE NOCASE UNIQUE, description TEXT, created_at_iso TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS portal_users (id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE, name TEXT NOT NULL, group_id TEXT NOT NULL, access_level TEXT NOT NULL CHECK (access_level IN ('chefe','apoio_master','padrao')), master_view INTEGER NOT NULL DEFAULT 0, manager_id TEXT, requires_password_setup INTEGER NOT NULL DEFAULT 1, uses_default_initial_password INTEGER NOT NULL DEFAULT 1, password_salt TEXT, password_hash TEXT, encrypted_password TEXT, created_at_iso TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_portal_users_group ON portal_users(group_id);
CREATE INDEX IF NOT EXISTS idx_portal_users_manager ON portal_users(manager_id);
CREATE TABLE IF NOT EXISTS portal_role_passwords (area TEXT PRIMARY KEY NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS portal_sessions (token_hash TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('ponto_focal','desenvolvedor','admin')), email TEXT, expires_at_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_portal_sessions_expiry ON portal_sessions(expires_at_ms);
CREATE TABLE IF NOT EXISTS portal_auth_attempts (ip TEXT NOT NULL, attempted_at_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_portal_auth_attempts_ip_time ON portal_auth_attempts(ip, attempted_at_ms);
INSERT OR IGNORE INTO portal_groups (id, name, description, created_at_iso) VALUES ('grupo-cintia', 'Grupo Cintia Ferreira', 'Equipe e pontos focais sob gestão de Cintia Ferreira', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO portal_users (id, email, name, group_id, access_level, master_view, requires_password_setup, uses_default_initial_password, created_at_iso) VALUES ('usr-cintia-ferreira', 'cintia.ferreira@mbrf.com', 'Cintia Ferreira', 'grupo-cintia', 'chefe', 1, 1, 1, CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO portal_users (id, email, name, group_id, access_level, master_view, manager_id, requires_password_setup, uses_default_initial_password, created_at_iso) VALUES
('usr-ana-bau','ana.bau@mbrf.com','Ana Bau','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-andreia-santos','andreia.santos@mbrf.com','Andreia Santos','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-everton-canuto','everton.canuto@mbrf.com','Everton Canuto','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-leandro-dill','leandro.dill@mbrf.com','Leandro Dill','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-lucas-fernandes','lucas.fernandes@mbrf.com','Lucas Fernandes','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-sofia-borba','sofia.borba@mbrf.com','Sofia Borba','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-tairine-pilonetto','tairine.pilonetto@mbrf.com','Tairine Pilonetto','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-yasmin-francelino','yasmin.francelino@mbrf.com','Yasmin Francelino','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP),
('usr-yuri-cacheski','yuri.cacheski@mbrf.com','Yuri Cacheski','grupo-cintia','padrao',0,'usr-cintia-ferreira',1,1,CURRENT_TIMESTAMP);

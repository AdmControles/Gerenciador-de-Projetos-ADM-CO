CREATE TABLE IF NOT EXISTS monitoramento_de_linhas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  secao TEXT NOT NULL,
  tabela_origem TEXT NOT NULL,
  quantidade_linhas INTEGER NOT NULL CHECK (quantidade_linhas >= 0),
  registrado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  origem TEXT NOT NULL CHECK (origem IN ('baseline', 'insercao', 'exclusao'))
);

CREATE INDEX IF NOT EXISTS idx_monitoramento_de_linhas_tabela_data
  ON monitoramento_de_linhas (tabela_origem, registrado_em);

CREATE TABLE IF NOT EXISTS monitoramento_de_user (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id TEXT NOT NULL,
  usuario_email TEXT NOT NULL,
  usuario_nome TEXT,
  evento TEXT NOT NULL CHECK (evento IN ('monitoramento_iniciado', 'usuario_cadastrado', 'usuario_atualizado', 'senha_definida', 'senha_alterada', 'senha_redefinida', 'usuario_removido')),
  senha_anterior_configurada INTEGER NOT NULL DEFAULT 0 CHECK (senha_anterior_configurada IN (0, 1)),
  senha_atual_configurada INTEGER NOT NULL DEFAULT 0 CHECK (senha_atual_configurada IN (0, 1)),
  registrado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  origem TEXT NOT NULL DEFAULT 'trigger_db'
);

CREATE INDEX IF NOT EXISTS idx_monitoramento_de_user_usuario_data
  ON monitoramento_de_user (usuario_id, registrado_em);
CREATE INDEX IF NOT EXISTS idx_monitoramento_de_user_evento_data
  ON monitoramento_de_user (evento, registrado_em);

INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
SELECT 'Demandas e histórico', 'demand_logs', (SELECT COUNT(*) FROM demand_logs), 'baseline'
WHERE NOT EXISTS (SELECT 1 FROM monitoramento_de_linhas WHERE tabela_origem = 'demand_logs');
INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
SELECT 'Usuários', 'portal_users', (SELECT COUNT(*) FROM portal_users), 'baseline'
WHERE NOT EXISTS (SELECT 1 FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_users');
INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
SELECT 'Grupos', 'portal_groups', (SELECT COUNT(*) FROM portal_groups), 'baseline'
WHERE NOT EXISTS (SELECT 1 FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_groups');
INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
SELECT 'Perfis de acesso', 'portal_role_passwords', (SELECT COUNT(*) FROM portal_role_passwords), 'baseline'
WHERE NOT EXISTS (SELECT 1 FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_role_passwords');

INSERT INTO monitoramento_de_user (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
SELECT id, email, name, 'monitoramento_iniciado',
  CASE WHEN password_hash IS NOT NULL OR uses_default_initial_password = 1 THEN 1 ELSE 0 END,
  CASE WHEN password_hash IS NOT NULL OR uses_default_initial_password = 1 THEN 1 ELSE 0 END
FROM portal_users
WHERE NOT EXISTS (SELECT 1 FROM monitoramento_de_user WHERE usuario_id = portal_users.id);

CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_demand_insert
AFTER INSERT ON demand_logs
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Demandas e histórico', 'demand_logs', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'demand_logs' ORDER BY id DESC LIMIT 1), 0) + 1, 'insercao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_demand_delete
AFTER DELETE ON demand_logs
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Demandas e histórico', 'demand_logs', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'demand_logs' ORDER BY id DESC LIMIT 1), 0) - 1, 'exclusao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_users_insert
AFTER INSERT ON portal_users
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Usuários', 'portal_users', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_users' ORDER BY id DESC LIMIT 1), 0) + 1, 'insercao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_users_delete
AFTER DELETE ON portal_users
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Usuários', 'portal_users', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_users' ORDER BY id DESC LIMIT 1), 0) - 1, 'exclusao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_groups_insert
AFTER INSERT ON portal_groups
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Grupos', 'portal_groups', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_groups' ORDER BY id DESC LIMIT 1), 0) + 1, 'insercao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_groups_delete
AFTER DELETE ON portal_groups
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Grupos', 'portal_groups', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_groups' ORDER BY id DESC LIMIT 1), 0) - 1, 'exclusao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_role_passwords_insert
AFTER INSERT ON portal_role_passwords
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Perfis de acesso', 'portal_role_passwords', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_role_passwords' ORDER BY id DESC LIMIT 1), 0) + 1, 'insercao';
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_linhas_role_passwords_delete
AFTER DELETE ON portal_role_passwords
BEGIN
  INSERT INTO monitoramento_de_linhas (secao, tabela_origem, quantidade_linhas, origem)
  SELECT 'Perfis de acesso', 'portal_role_passwords', COALESCE((SELECT quantidade_linhas FROM monitoramento_de_linhas WHERE tabela_origem = 'portal_role_passwords' ORDER BY id DESC LIMIT 1), 0) - 1, 'exclusao';
END;

CREATE TRIGGER IF NOT EXISTS trg_monitoramento_user_insert
AFTER INSERT ON portal_users
BEGIN
  INSERT INTO monitoramento_de_user (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
  VALUES (NEW.id, NEW.email, NEW.name, 'usuario_cadastrado', 0,
    CASE WHEN NEW.password_hash IS NOT NULL OR NEW.uses_default_initial_password = 1 THEN 1 ELSE 0 END);
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_user_update
AFTER UPDATE ON portal_users
WHEN OLD.email IS NOT NEW.email
  OR OLD.name IS NOT NEW.name
  OR OLD.group_id IS NOT NEW.group_id
  OR OLD.access_level IS NOT NEW.access_level
  OR OLD.master_view IS NOT NEW.master_view
  OR OLD.manager_id IS NOT NEW.manager_id
  OR OLD.requires_password_setup IS NOT NEW.requires_password_setup
  OR OLD.uses_default_initial_password IS NOT NEW.uses_default_initial_password
  OR OLD.password_salt IS NOT NEW.password_salt
  OR OLD.password_hash IS NOT NEW.password_hash
  OR OLD.encrypted_password IS NOT NEW.encrypted_password
BEGIN
  INSERT INTO monitoramento_de_user (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
  VALUES (NEW.id, NEW.email, NEW.name,
    CASE
      WHEN OLD.password_salt IS NOT NEW.password_salt
        OR OLD.password_hash IS NOT NEW.password_hash
        OR OLD.encrypted_password IS NOT NEW.encrypted_password
        OR OLD.uses_default_initial_password IS NOT NEW.uses_default_initial_password
        OR OLD.requires_password_setup IS NOT NEW.requires_password_setup
      THEN CASE
        WHEN OLD.requires_password_setup = 1 AND NEW.requires_password_setup = 0 THEN 'senha_definida'
        WHEN NEW.requires_password_setup = 1 AND NEW.uses_default_initial_password = 1 THEN 'senha_redefinida'
        ELSE 'senha_alterada'
      END
      ELSE 'usuario_atualizado'
    END,
    CASE WHEN OLD.password_hash IS NOT NULL OR OLD.uses_default_initial_password = 1 THEN 1 ELSE 0 END,
    CASE WHEN NEW.password_hash IS NOT NULL OR NEW.uses_default_initial_password = 1 THEN 1 ELSE 0 END);
END;
CREATE TRIGGER IF NOT EXISTS trg_monitoramento_user_delete
AFTER DELETE ON portal_users
BEGIN
  INSERT INTO monitoramento_de_user (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
  VALUES (OLD.id, OLD.email, OLD.name, 'usuario_removido',
    CASE WHEN OLD.password_hash IS NOT NULL OR OLD.uses_default_initial_password = 1 THEN 1 ELSE 0 END, 0);
END;

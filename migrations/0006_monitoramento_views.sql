DROP TRIGGER IF EXISTS trg_monitoramento_linhas_demand_insert;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_demand_delete;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_users_insert;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_users_delete;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_groups_insert;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_groups_delete;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_role_passwords_insert;
DROP TRIGGER IF EXISTS trg_monitoramento_linhas_role_passwords_delete;
DROP TRIGGER IF EXISTS trg_monitoramento_user_insert;
DROP TRIGGER IF EXISTS trg_monitoramento_user_update;
DROP TRIGGER IF EXISTS trg_monitoramento_user_delete;

CREATE TABLE IF NOT EXISTS portal_user_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id TEXT NOT NULL,
  usuario_email TEXT NOT NULL,
  usuario_nome TEXT,
  evento TEXT NOT NULL CHECK (evento IN ('monitoramento_iniciado', 'usuario_cadastrado', 'usuario_atualizado', 'senha_definida', 'senha_alterada', 'senha_redefinida', 'usuario_removido')),
  senha_anterior_configurada INTEGER NOT NULL DEFAULT 0 CHECK (senha_anterior_configurada IN (0, 1)),
  senha_atual_configurada INTEGER NOT NULL DEFAULT 0 CHECK (senha_atual_configurada IN (0, 1)),
  registrado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_portal_user_audit_usuario_data ON portal_user_audit (usuario_id, registrado_em);
CREATE INDEX IF NOT EXISTS idx_portal_user_audit_evento_data ON portal_user_audit (evento, registrado_em);

INSERT INTO portal_user_audit (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada, registrado_em)
SELECT usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada, registrado_em
FROM monitoramento_de_user
WHERE NOT EXISTS (
  SELECT 1 FROM portal_user_audit AS audit
  WHERE audit.usuario_id = monitoramento_de_user.usuario_id
    AND audit.evento = monitoramento_de_user.evento
    AND audit.registrado_em = monitoramento_de_user.registrado_em
);

INSERT INTO portal_user_audit (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
SELECT users.id, users.email, users.name, 'monitoramento_iniciado',
  CASE WHEN users.password_hash IS NOT NULL OR users.uses_default_initial_password = 1 THEN 1 ELSE 0 END,
  CASE WHEN users.password_hash IS NOT NULL OR users.uses_default_initial_password = 1 THEN 1 ELSE 0 END
FROM portal_users AS users
WHERE NOT EXISTS (SELECT 1 FROM portal_user_audit AS audit WHERE audit.usuario_id = users.id);

DROP TABLE IF EXISTS monitoramento_de_linhas;
DROP TABLE IF EXISTS monitoramento_de_user;

CREATE VIEW monitoramento_de_linhas AS
WITH secoes(secao, tabela_origem) AS (
  VALUES
    ('Demandas e histórico', 'demand_logs'),
    ('Usuários', 'portal_users'),
    ('Grupos', 'portal_groups'),
    ('Perfis de acesso', 'portal_role_passwords'),
    ('Sessões ativas', 'portal_sessions'),
    ('Tentativas de autenticação', 'portal_auth_attempts'),
    ('Motivos de correção', 'correction_reasons')
)
SELECT secoes.secao,
  secoes.tabela_origem,
  CASE secoes.tabela_origem
    WHEN 'demand_logs' THEN (SELECT COUNT(*) FROM demand_logs)
    WHEN 'portal_users' THEN (SELECT COUNT(*) FROM portal_users)
    WHEN 'portal_groups' THEN (SELECT COUNT(*) FROM portal_groups)
    WHEN 'portal_role_passwords' THEN (SELECT COUNT(*) FROM portal_role_passwords)
    WHEN 'portal_sessions' THEN (SELECT COUNT(*) FROM portal_sessions)
    WHEN 'portal_auth_attempts' THEN (SELECT COUNT(*) FROM portal_auth_attempts)
    WHEN 'correction_reasons' THEN (SELECT COUNT(*) FROM correction_reasons)
  END AS quantidade_linhas,
  CURRENT_TIMESTAMP AS consultado_em
FROM secoes;

CREATE TRIGGER IF NOT EXISTS trg_portal_user_audit_insert
AFTER INSERT ON portal_users
BEGIN
  INSERT INTO portal_user_audit (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
  VALUES (NEW.id, NEW.email, NEW.name, 'usuario_cadastrado', 0,
    CASE WHEN NEW.password_hash IS NOT NULL OR NEW.uses_default_initial_password = 1 THEN 1 ELSE 0 END);
END;
CREATE TRIGGER IF NOT EXISTS trg_portal_user_audit_update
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
  INSERT INTO portal_user_audit (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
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
CREATE TRIGGER IF NOT EXISTS trg_portal_user_audit_delete
AFTER DELETE ON portal_users
BEGIN
  INSERT INTO portal_user_audit (usuario_id, usuario_email, usuario_nome, evento, senha_anterior_configurada, senha_atual_configurada)
  VALUES (OLD.id, OLD.email, OLD.name, 'usuario_removido',
    CASE WHEN OLD.password_hash IS NOT NULL OR OLD.uses_default_initial_password = 1 THEN 1 ELSE 0 END, 0);
END;

CREATE VIEW monitoramento_de_user AS
SELECT audit.id AS evento_id,
  audit.usuario_id,
  audit.usuario_email,
  audit.usuario_nome,
  users.group_id AS grupo_id,
  groups.name AS grupo,
  users.access_level AS nivel_acesso_atual,
  audit.evento,
  audit.senha_anterior_configurada,
  audit.senha_atual_configurada,
  audit.registrado_em,
  CASE WHEN users.id IS NULL THEN 0 ELSE 1 END AS usuario_cadastrado_atualmente
FROM portal_user_audit AS audit
LEFT JOIN portal_users AS users ON users.id = audit.usuario_id
LEFT JOIN portal_groups AS groups ON groups.id = users.group_id;

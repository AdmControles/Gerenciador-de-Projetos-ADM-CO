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

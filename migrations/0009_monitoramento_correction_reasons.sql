DROP VIEW IF EXISTS monitoramento_de_linhas;

CREATE VIEW monitoramento_de_linhas AS
WITH secoes(secao, tabela_origem) AS (
  VALUES
    ('Demandas e histórico', 'demand_logs'),
    ('Usuários', 'portal_users'),
    ('Grupos', 'portal_groups'),
    ('Perfis de acesso', 'portal_role_passwords'),
    ('Sessões ativas', 'portal_sessions'),
    ('Tentativas de autenticação', 'portal_auth_attempts'),
    ('Motivos de correção', 'demand_logs.motivo_correcao')
)
SELECT
  secoes.secao,
  secoes.tabela_origem,
  CASE secoes.tabela_origem
    WHEN 'demand_logs' THEN (SELECT COUNT(*) FROM demand_logs)
    WHEN 'portal_users' THEN (SELECT COUNT(*) FROM portal_users)
    WHEN 'portal_groups' THEN (SELECT COUNT(*) FROM portal_groups)
    WHEN 'portal_role_passwords' THEN (SELECT COUNT(*) FROM portal_role_passwords)
    WHEN 'portal_sessions' THEN (SELECT COUNT(*) FROM portal_sessions)
    WHEN 'portal_auth_attempts' THEN (SELECT COUNT(*) FROM portal_auth_attempts)
    WHEN 'demand_logs.motivo_correcao' THEN (
      SELECT COUNT(*)
      FROM demand_logs
      WHERE NULLIF(TRIM(motivo_correcao), '') IS NOT NULL
    )
  END AS quantidade_linhas,
  CURRENT_TIMESTAMP AS consultado_em
FROM secoes;

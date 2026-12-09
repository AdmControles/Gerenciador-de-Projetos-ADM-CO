DROP VIEW IF EXISTS "Logs_completos";
DROP VIEW IF EXISTS demand_logs_export;
CREATE VIEW demand_logs_export AS
WITH log_stats AS (
  SELECT activity_id, MAX(log_id) AS max_log_id
  FROM demand_logs
  GROUP BY activity_id
),
registration_dates AS (
  SELECT
    activity_id,
    substr(
      COALESCE(json_extract(payload_json, '$.data'), ''),
      1,
      instr(COALESCE(json_extract(payload_json, '$.data'), '') || ' ', ' ') - 1
    ) AS registered_date,
    ROW_NUMBER() OVER (PARTITION BY activity_id ORDER BY log_id ASC) AS row_num
  FROM demand_logs
  WHERE json_extract(payload_json, '$.acao') = 'Cadastrar'
),
registration_logs AS (
  SELECT
    activity_id,
    CASE
      WHEN length(registered_date) = 8
        THEN substr(registered_date, 1, 6) || '20' || substr(registered_date, 7, 2) || ' 00:00:00'
      ELSE registered_date || ' 00:00:00'
    END AS registered_at,
    row_num
  FROM registration_dates
),
ranked_logs AS (
  SELECT
    activity_id,
    json_extract(payload_json, '$.status') AS current_status,
    json_extract(payload_json, '$.dataConclusao') AS current_completion,
    json_extract(payload_json, '$.data') AS current_event_data,
    json_extract(payload_json, '$.possuiForms') AS current_forms,
    ROW_NUMBER() OVER (PARTITION BY activity_id ORDER BY log_id DESC) AS row_num
  FROM demand_logs
),
latest_logs AS (
  SELECT activity_id, current_status, current_completion, current_event_data, current_forms
  FROM ranked_logs
  WHERE row_num = 1
),
completion_dates AS (
  SELECT
    activity_id,
    current_status,
    CASE
      WHEN NULLIF(current_completion, '') IS NOT NULL
        THEN substr(current_completion, 1, instr(current_completion || ' ', ' ') - 1)
      ELSE substr(COALESCE(current_event_data, ''), 1, instr(COALESCE(current_event_data, '') || ' ', ' ') - 1)
    END AS completion_date
  FROM latest_logs
),
normalized_completion AS (
  SELECT
    activity_id,
    CASE
      WHEN current_status <> 'Concluído' THEN ''
      WHEN substr(completion_date, 5, 1) = '-' THEN substr(completion_date, 1, 10)
      WHEN length(completion_date) = 8
        THEN '20' || substr(completion_date, 7, 2) || '-' || substr(completion_date, 4, 2) || '-' || substr(completion_date, 1, 2)
      ELSE substr(completion_date, 7, 4) || '-' || substr(completion_date, 4, 2) || '-' || substr(completion_date, 1, 2)
    END AS completion_iso
  FROM completion_dates
)

SELECT
  COALESCE(json_extract(log.payload_json, '$.responsavelNome'), '') AS "Responsável",
  log.activity_id AS "Activity ID",
  log.log_id AS "Log ID",
  COALESCE(json_extract(log.payload_json, '$.acao'), '') AS "Ação",
  COALESCE(json_extract(log.payload_json, '$.status'), '') AS "Status",
  COALESCE(json_extract(log.payload_json, '$.data'), '') AS "Data",
  COALESCE(json_extract(log.payload_json, '$.categoria'), '') AS "Categoria",
  COALESCE(json_extract(log.payload_json, '$.tipo'), '') AS "Tipo",
  COALESCE(json_extract(log.payload_json, '$.titulo'), '') AS "Título",
  COALESCE(json_extract(log.payload_json, '$.detalhes'), '') AS "Detalhes",
  COALESCE(json_extract(log.payload_json, '$.observacoes'), '') AS "Observações",
  COALESCE(json_extract(log.payload_json, '$.dataInicial'), '') AS "Data Inicial",
  COALESCE(json_extract(log.payload_json, '$.diasPrevistos'), 0) AS "Dias Previstos",
  COALESCE(NULLIF(json_extract(log.payload_json, '$.dataCriacao'), ''), registrations.registered_at, '') AS "Data Criação",
  COALESCE(json_extract(log.payload_json, '$.wasValid'), 1) AS "was_valid",
  COALESCE(
    NULLIF(json_extract(log.payload_json, '$.dezDias'), ''),
    CASE WHEN COALESCE(json_extract(log.payload_json, '$.diasPrevistos'), 0) >= 10 THEN 'Sim' ELSE 'Não' END
  ) AS "dez_dias",
  COALESCE(
    json_extract(log.payload_json, '$.wasBlock'),
    CASE WHEN json_extract(log.payload_json, '$.status') IN ('Bloqueado TI', 'Bloqueado ADM') THEN 1 ELSE 0 END
  ) AS "was_block",
  COALESCE(NULLIF(json_extract(log.payload_json, '$.dataRef'), ''), substr(COALESCE(json_extract(log.payload_json, '$.data'), ''), 1, instr(COALESCE(json_extract(log.payload_json, '$.data'), '') || ' ', ' ') - 1)) AS "data_ref",
  COALESCE(NULLIF(json_extract(log.payload_json, '$.activityIdTxt'), ''), CAST(log.activity_id AS TEXT)) AS "Activity ID txt",
  COALESCE(stats.max_log_id, log.log_id) AS "MaxLogID",
  COALESCE(latest.current_status, json_extract(log.payload_json, '$.statusAtual'), json_extract(log.payload_json, '$.status'), '') AS "Status Atual",
  CASE
    WHEN COALESCE(latest.current_status, json_extract(log.payload_json, '$.statusAtual'), json_extract(log.payload_json, '$.status')) = 'Não Iniciado' THEN 'Não Iniciado'
    WHEN COALESCE(latest.current_status, json_extract(log.payload_json, '$.statusAtual'), json_extract(log.payload_json, '$.status')) = 'Concluído' THEN 'Finalizadas'
    WHEN COALESCE(latest.current_status, json_extract(log.payload_json, '$.statusAtual'), json_extract(log.payload_json, '$.status')) = 'Cancelado' THEN 'Encerrado'
    ELSE 'Em Andamento'
  END AS "Status Grupo",
  COALESCE(
    json_extract(log.payload_json, '$.ordemPrioridade'),
    CAST(REPLACE(COALESCE(json_extract(log.payload_json, '$.prioridade'), ''), 'P', '') AS INTEGER),
    0
  ) AS "Ordem Prioridade",
  COALESCE(json_extract(log.payload_json, '$.prioridade'), '') AS "Prioridade",
  CASE
    WHEN date(completion.completion_iso) IS NOT NULL
      THEN CAST(julianday(date(completion.completion_iso)) - julianday('1899-12-30') AS INTEGER)
    ELSE ''
  END AS "Data Conclusão Ref",
  CASE
    WHEN date(completion.completion_iso) IS NOT NULL THEN
      (CASE strftime('%w', date(completion.completion_iso))
        WHEN '0' THEN 'domingo'
        WHEN '1' THEN 'segunda-feira'
        WHEN '2' THEN 'terça-feira'
        WHEN '3' THEN 'quarta-feira'
        WHEN '4' THEN 'quinta-feira'
        WHEN '5' THEN 'sexta-feira'
        ELSE 'sábado'
      END) || ', ' ||
      CAST(CAST(strftime('%d', date(completion.completion_iso)) AS INTEGER) AS TEXT) || ' de ' ||
      (CASE strftime('%m', date(completion.completion_iso))
        WHEN '01' THEN 'janeiro'
        WHEN '02' THEN 'fevereiro'
        WHEN '03' THEN 'março'
        WHEN '04' THEN 'abril'
        WHEN '05' THEN 'maio'
        WHEN '06' THEN 'junho'
        WHEN '07' THEN 'julho'
        WHEN '08' THEN 'agosto'
        WHEN '09' THEN 'setembro'
        WHEN '10' THEN 'outubro'
        WHEN '11' THEN 'novembro'
        ELSE 'dezembro'
      END) || ' de ' || strftime('%Y', date(completion.completion_iso))
    ELSE ''
  END AS "Data Conclusão",
  COALESCE(json_extract(log.payload_json, '$.pontoFocal'), '') AS "Ponto Focal",
  COALESCE(latest.current_forms, json_extract(log.payload_json, '$.possuiForms'), '') AS "Possui forms?"
FROM demand_logs AS log
LEFT JOIN log_stats AS stats ON stats.activity_id = log.activity_id
LEFT JOIN registration_logs AS registrations ON registrations.activity_id = log.activity_id AND registrations.row_num = 1
LEFT JOIN latest_logs AS latest ON latest.activity_id = log.activity_id
LEFT JOIN normalized_completion AS completion ON completion.activity_id = log.activity_id;

CREATE VIEW "Logs_completos" AS SELECT * FROM demand_logs_export;

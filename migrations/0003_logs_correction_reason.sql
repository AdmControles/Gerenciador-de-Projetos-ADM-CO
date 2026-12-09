ALTER TABLE demand_logs ADD COLUMN motivo_correcao TEXT;

DROP VIEW IF EXISTS "Logs_completos";
CREATE VIEW "Logs_completos" AS
SELECT
  export_rows.*,
  CASE
    WHEN json_extract(log.payload_json, '$.tipo') = 'Manutenção'
      THEN COALESCE(NULLIF(log.motivo_correcao, ''), '')
    ELSE ''
  END AS "Motivo de Correção"
FROM demand_logs_export AS export_rows
LEFT JOIN demand_logs AS log
  ON log.activity_id = export_rows."Activity ID"
 AND log.log_id = export_rows."Log ID";

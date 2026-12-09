CREATE TABLE IF NOT EXISTS portal_shared_records (
  collection TEXT NOT NULL CHECK (collection IN ('demands', 'areas', 'developers', 'priorityRequests')),
  record_id TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  updated_at_ms INTEGER NOT NULL,
  deleted_at_ms INTEGER,
  PRIMARY KEY (collection, record_id)
);
CREATE INDEX IF NOT EXISTS idx_portal_shared_records_collection_updated
  ON portal_shared_records (collection, updated_at_ms);

INSERT OR IGNORE INTO portal_shared_records (collection, record_id, payload_json, updated_at_ms) VALUES
('developers', 'miguel-marques', '{"id":"miguel-marques","name":"Miguel Marques","shortName":"Miguel","hierarchyOrder":1,"role":"Desenvolvedor BI","email":"miguel.marques@empresa.com"}', 0),
('developers', 'ramon-pacheco', '{"id":"ramon-pacheco","name":"Ramon Pacheco","shortName":"Ramon","hierarchyOrder":2,"role":"Desenvolvedor BI","email":"ramon.pacheco@empresa.com"}', 0),
('developers', 'gabriel-maciel', '{"id":"gabriel-maciel","name":"Gabriel Maciel","shortName":"Gabriel","hierarchyOrder":3,"role":"Desenvolvedor BI","email":"gabriel.maciel@empresa.com"}', 0),
('developers', 'guilherme-pardo', '{"id":"guilherme-pardo","name":"Guilherme Pardo","shortName":"Guilherme","hierarchyOrder":4,"role":"Desenvolvedor BI","email":"guilherme.pardo@empresa.com"}', 0),
('areas', 'pessoas-seguranca', '{"id":"pessoas-seguranca","name":"Pessoas e Segurança","defaultDeveloperId":"miguel-marques"}', 0),
('areas', 'real-estate', '{"id":"real-estate","name":"Real Estate","defaultDeveloperId":"miguel-marques"}', 0),
('areas', 'graos-agro', '{"id":"graos-agro","name":"Grãos e Agropecuária","defaultDeveloperId":"ramon-pacheco"}', 0),
('areas', 'gestao-estoque', '{"id":"gestao-estoque","name":"Gestão de Estoque & Almoxarifado","defaultDeveloperId":"gabriel-maciel"}', 0),
('areas', 'recebimento-expedicao', '{"id":"recebimento-expedicao","name":"Recebimento e Expedição","defaultDeveloperId":"ramon-pacheco"}', 0),
('areas', 'apontamento-producao', '{"id":"apontamento-producao","name":"Apontamento de Produção","defaultDeveloperId":"gabriel-maciel"}', 0),
('areas', 'controladoria-ativo', '{"id":"controladoria-ativo","name":"Controladoria & Ativo Imobilizado","defaultDeveloperId":"guilherme-pardo"}', 0),
('areas', 'ciex-facilities', '{"id":"ciex-facilities","name":"CIEX Facilities","defaultDeveloperId":"guilherme-pardo"}', 0),
('areas', 'adm-co', '{"id":"adm-co","name":"ADM & CO","defaultDeveloperId":"miguel-marques"}', 0);

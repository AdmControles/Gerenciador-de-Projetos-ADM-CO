const MAX_LOGS_PER_REQUEST = 100;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLogEntry(value) {
  if (!isRecord(value)) return false;

  const stringLimits = {
    id: 128, acao: 256, status: 64, data: 32, timestampIso: 64,
    categoria: 512, tipo: 100, titulo: 512, pontoFocal: 256,
    detalhes: 4000, observacoes: 4000, prioridade: 16,
    responsavelId: 64, responsavelNome: 256,
  };

  for (const [key, maxLength] of Object.entries(stringLimits)) {
    if (typeof value[key] !== 'string' || value[key].length > maxLength) {
      return false;
    }
  }

  if (value.motivoCorrecao !== undefined && (typeof value.motivoCorrecao !== 'string' || value.motivoCorrecao.length > 512)) return false; return Number.isSafeInteger(value.activityId) &&
    Number.isSafeInteger(value.logId) &&
    Number.isFinite(value.diasPrevistos) &&
    Number.isFinite(Date.parse(value.timestampIso));
}

export async function onRequestGet({request, env}) {
  const url = new URL(request.url);
  if (url.searchParams.get('format') === 'table') {
    const {results} = await env.DB.prepare(
      'SELECT * FROM Logs_completos ORDER BY "Log ID" DESC'
    ).all();
    return jsonResponse(results);
  }

  const {results} = await env.DB.prepare(
    'SELECT payload_json FROM demand_logs ORDER BY timestamp_iso DESC, log_id DESC'
  ).all();

  const logs = results.map((row) => JSON.parse(row.payload_json));
  return jsonResponse(logs);
}

export async function onRequestPost({request, env}) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({error: 'Corpo JSON inválido.'}, 400);
  }

  if (!isRecord(body) || !Array.isArray(body.logs)) {
    return jsonResponse({error: 'Envie uma lista de Logs.'}, 400);
  }
  if (body.logs.length > MAX_LOGS_PER_REQUEST) {
    return jsonResponse({error: 'Limite de 100 registros por chamada.'}, 413);
  }
  if (!body.logs.every(isLogEntry)) {
    return jsonResponse({error: 'Um ou mais registros de Log são inválidos.'}, 400);
  }
  if (body.logs.length === 0) {
    return jsonResponse({stored: 0});
  }

  const statements = body.logs.map((log) => env.DB.prepare(
    'INSERT INTO demand_logs (id, activity_id, log_id, timestamp_iso, database_inserted_at, payload_json, motivo_correcao) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?) ON CONFLICT(id) DO NOTHING'
  ).bind(
    log.id,
    log.activityId,
    log.logId,
    log.timestampIso,
    JSON.stringify(log), log.tipo === 'Manutenção' ? log.motivoCorrecao?.trim() || null : null
  ));

  await env.DB.batch(statements);
  return jsonResponse({stored: body.logs.length});
}

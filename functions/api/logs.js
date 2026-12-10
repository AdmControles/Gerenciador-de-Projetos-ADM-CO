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

async function authenticatedSession(request, env) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;

  const token = authorization.slice(7).trim();
  if (!token) return null;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  );
  const tokenHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  const session = await env.DB.prepare(
    'SELECT subject, role, expires_at_ms FROM portal_sessions WHERE token_hash = ?'
  ).bind(tokenHash).first();
  if (!session) return null;

  if (Number(session.expires_at_ms) <= Date.now()) {
    await env.DB.prepare('DELETE FROM portal_sessions WHERE token_hash = ?')
      .bind(tokenHash)
      .run();
    return null;
  }

  if (session.role === 'ponto_focal') {
    const access = await env.DB.prepare(
      'SELECT u.access_enabled, g.access_enabled AS group_access_enabled FROM portal_users u JOIN portal_groups g ON g.id = u.group_id WHERE u.id = ?'
    ).bind(session.subject).first();
    if (!access || !Number(access.access_enabled) || !Number(access.group_access_enabled)) return null;
  }

  return session;
}

async function visibleActivityIds(env, session) {
  if (session.role !== 'ponto_focal') return null;

  const user = await env.DB.prepare(
    'SELECT email, group_id, access_level, master_view FROM portal_users WHERE id = ?'
  ).bind(session.subject).first();
  if (!user) return new Set();

  let emails;
  if (user.access_level === 'chefe' || user.access_level === 'apoio_master' || Boolean(user.master_view)) {
    const {results} = await env.DB.prepare(
      'SELECT email FROM portal_users WHERE group_id = ?'
    ).bind(user.group_id).all();
    emails = new Set(results.map((row) => String(row.email).trim().toLowerCase()));
  } else {
    emails = new Set([String(user.email).trim().toLowerCase()]);
  }

  const {results} = await env.DB.prepare(
    "SELECT payload_json FROM portal_shared_records WHERE collection = 'demands' AND deleted_at_ms IS NULL"
  ).all();
  return new Set(
    results
      .map((row) => JSON.parse(row.payload_json))
      .filter((demand) => isRecord(demand) &&
        [demand.createdByEmail, demand.solicitanteEmail].some((email) =>
          typeof email === 'string' && emails.has(email.trim().toLowerCase())
        )
      )
      .map((demand) => demand.activityId)
      .filter(Number.isSafeInteger)
  );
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
  if (!env.DB) return jsonResponse({error: 'Banco de dados não configurado.'}, 503);
  const session = await authenticatedSession(request, env);
  if (!session) return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  const visibleIds = await visibleActivityIds(env, session);
  const url = new URL(request.url);
  if (url.searchParams.get('format') === 'table') {
    if (visibleIds) return jsonResponse({error: 'Acesso não autorizado.'}, 403);
    const {results} = await env.DB.prepare(
      'SELECT * FROM Logs_completos ORDER BY "Log ID" DESC'
    ).all();
    return jsonResponse(results);
  }

  const {results} = await env.DB.prepare(
    'SELECT payload_json FROM demand_logs ORDER BY timestamp_iso DESC, log_id DESC'
  ).all();

  const logs = results
    .map((row) => JSON.parse(row.payload_json))
    .filter((log) => !visibleIds || visibleIds.has(log.activityId));
  return jsonResponse(logs);
}

export async function onRequestPost({request, env}) {
  if (!env.DB) return jsonResponse({error: 'Banco de dados não configurado.'}, 503);
  const session = await authenticatedSession(request, env);
  if (!session) return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  const visibleIds = await visibleActivityIds(env, session);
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
  if (visibleIds && !body.logs.every((log) => visibleIds.has(log.activityId))) {
    return jsonResponse({error: 'Você não pode sincronizar Logs fora do seu grupo.'}, 403);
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

export async function onRequestDelete({request, env}) {
  if (!env.DB) {
    return jsonResponse({error: 'Banco de dados não configurado.'}, 503);
  }

  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) {
    return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  }

  const token = authorization.slice(7).trim();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  );
  const tokenHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  const session = await env.DB.prepare(
    'SELECT role, expires_at_ms FROM portal_sessions WHERE token_hash = ?'
  ).bind(tokenHash).first();

  if (!session || session.expires_at_ms <= Date.now()) {
    if (session) {
      await env.DB.prepare(
        'DELETE FROM portal_sessions WHERE token_hash = ?'
      ).bind(tokenHash).run();
    }
    return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  }
  if (!['desenvolvedor', 'admin'].includes(session.role)) {
    return jsonResponse(
      {error: 'A exclusão de Logs é restrita ao Dev ou KeyUser.'},
      403
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({error: 'Corpo JSON inválido.'}, 400);
  }

  if (!isRecord(body) || typeof body.id !== 'string' || !body.id.trim() || body.id.length > 128) {
    return jsonResponse({error: 'Informe um identificador de Log válido.'}, 400);
  }

  await env.DB.prepare('DELETE FROM demand_logs WHERE id = ?')
    .bind(body.id.trim())
    .run();
  return jsonResponse({deleted: true});
}

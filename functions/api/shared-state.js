const COLLECTIONS = new Set(['demands', 'areas', 'developers', 'priorityRequests']);
const MAX_RECORDS_PER_REQUEST = 25;
const MAX_RECORD_BYTES = 1_900_000;
const MAX_REQUEST_BYTES = 5_000_000;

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

async function sha256(value) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function authenticate(request, env) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;

  const tokenHash = await sha256(authorization.slice(7).trim());
  const session = await env.DB.prepare(
    'SELECT subject, role, expires_at_ms FROM portal_sessions WHERE token_hash = ?'
  ).bind(tokenHash).first();
  if (!session || Number(session.expires_at_ms) <= Date.now()) return null;
  if (session.role === 'ponto_focal') {
    const access = await env.DB.prepare('SELECT u.access_enabled, g.access_enabled AS group_access_enabled FROM portal_users u JOIN portal_groups g ON g.id = u.group_id WHERE u.id = ?').bind(session.subject).first();
    if (!access || !Number(access.access_enabled) || !Number(access.group_access_enabled)) return null;
  }
  return session;
}

async function visibleEmails(env, session) {
  if (session.role !== 'ponto_focal') return null;
  const user = await env.DB.prepare(
    'SELECT email, group_id, access_level, master_view FROM portal_users WHERE id = ?'
  ).bind(session.subject).first();
  if (!user) return new Set();

  if (user.access_level === 'chefe' || user.access_level === 'apoio_master' || Boolean(user.master_view)) {
    const {results} = await env.DB.prepare(
      'SELECT email FROM portal_users WHERE group_id = ?'
    ).bind(user.group_id).all();
    return new Set(results.map(row => String(row.email).trim().toLowerCase()));
  }
  return new Set([String(user.email).trim().toLowerCase()]);
}

function demandIsVisible(demand, emails) {
  return [demand.createdByEmail, demand.solicitanteEmail]
    .some(email => typeof email === 'string' && emails.has(email.trim().toLowerCase()));
}

function priorityRequestIsVisible(request, emails, demandIds) {
  if (typeof request.createdByEmail === 'string' && emails.has(request.createdByEmail.trim().toLowerCase())) {
    return true;
  }
  return Array.isArray(request.items) && request.items.some(item => demandIds.has(item.demandId));
}

async function readSharedState(env, session) {
  const {results} = await env.DB.prepare(
    'SELECT collection, payload_json FROM portal_shared_records WHERE deleted_at_ms IS NULL ORDER BY updated_at_ms, record_id'
  ).all();
  const state = {demands: [], areas: [], developers: [], priorityRequests: [], deletedIds: {demands: [], areas: [], developers: [], priorityRequests: []}};

  for (const row of results) {
    if (!COLLECTIONS.has(row.collection)) continue;
    const record = JSON.parse(row.payload_json);
    if (isRecord(record)) state[row.collection].push(record);
  }

  const emails = await visibleEmails(env, session);
  if (emails) {
    state.demands = state.demands.filter(demand => demandIsVisible(demand, emails));
    const demandIds = new Set(state.demands.map(demand => demand.id));
    state.priorityRequests = state.priorityRequests.filter(request =>
      priorityRequestIsVisible(request, emails, demandIds)
    );
  }
  const deletedRows = await env.DB.prepare('SELECT collection, record_id, payload_json FROM portal_shared_records WHERE deleted_at_ms IS NOT NULL').all(); const allowedDemandIds = new Set(state.demands.map(demand => demand.id)); for (const row of deletedRows.results) { if (!COLLECTIONS.has(row.collection)) continue; const record = JSON.parse(row.payload_json); if (emails && (row.collection === 'demands' ? !demandIsVisible(record, emails) : row.collection === 'priorityRequests' ? !priorityRequestIsVisible(record, emails, allowedDemandIds) : true)) continue; state.deletedIds[row.collection].push(row.record_id); } return state;
}

async function parseRequestBody(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_REQUEST_BYTES) {
    return {error: jsonResponse({error: 'A sincronização excede o tamanho permitido.'}, 413)};
  }
  try {
    return {body: JSON.parse(raw)};
  } catch {
    return {error: jsonResponse({error: 'Corpo JSON inválido.'}, 400)};
  }
}

async function canWriteFocalRecord(env, session, collection, record) {
  const emails = await visibleEmails(env, session);
  if (!emails || emails.size === 0) return false;
  if (collection === 'demands') return demandIsVisible(record, emails);
  if (collection === 'priorityRequests') {
    if (record.status !== 'Pendente') return false;
    if (typeof record.createdByEmail === 'string' && emails.has(record.createdByEmail.trim().toLowerCase())) return true;
    const itemIds = Array.isArray(record.items) ? record.items.map(item => item.demandId) : [];
    if (itemIds.length === 0) return false;
    const placeholders = itemIds.map(() => '?').join(',');
    const {results} = await env.DB.prepare(
      'SELECT record_id FROM portal_shared_records WHERE collection = ? AND deleted_at_ms IS NULL AND record_id IN (' + placeholders + ')'
    ).bind('demands', ...itemIds).all();
    return results.length === itemIds.length;
  }
  return false;
}

async function saveSharedRecords(request, env, session) {
  const parsed = await parseRequestBody(request);
  if (parsed.error) return parsed.error;
  const body = parsed.body;
  if (!isRecord(body) || !['bootstrap', 'sync'].includes(body.mode) || !COLLECTIONS.has(body.collection)) {
    return jsonResponse({error: 'Requisição de sincronização inválida.'}, 400);
  }

  const records = body.records === undefined ? [] : body.records;
  const deletedIds = body.deletedIds === undefined ? [] : body.deletedIds;
  if (!Array.isArray(records) || !Array.isArray(deletedIds) || records.length > MAX_RECORDS_PER_REQUEST || deletedIds.length > MAX_RECORDS_PER_REQUEST) {
    return jsonResponse({error: 'Envie até 25 registros por chamada.'}, 413);
  }

  const isPrivileged = session.role === 'desenvolvedor' || session.role === 'admin';
  const collection = body.collection;
  if (!isPrivileged && body.mode === 'sync' && !['demands', 'priorityRequests'].includes(collection)) {
    return jsonResponse({error: 'Seu perfil não pode alterar esta lista.'}, 403);
  }
  if (!isPrivileged && deletedIds.length > 0) {
    return jsonResponse({error: 'Seu perfil não pode excluir estes registros.'}, 403);
  }

  const statements = [];
  for (const record of records) {
    if (!isRecord(record) || typeof record.id !== 'string' || record.id.length === 0 || record.id.length > 128) {
      return jsonResponse({error: 'Um registro compartilhado possui identificador inválido.'}, 400);
    }
    const payload = JSON.stringify(record);
    if (new TextEncoder().encode(payload).byteLength > MAX_RECORD_BYTES) {
      return jsonResponse({error: 'Um registro excede o limite de tamanho do banco.'}, 413);
    }
    if (!isPrivileged && !(await canWriteFocalRecord(env, session, collection, record))) {
      if (body.mode === 'bootstrap') continue;
      return jsonResponse({error: 'Este registro não pertence ao seu grupo ou não pode ser alterado por seu perfil.'}, 403);
    }

    if (!isPrivileged && body.mode === 'sync') {
      const existing = await env.DB.prepare(
        'SELECT payload_json FROM portal_shared_records WHERE collection = ? AND record_id = ? AND deleted_at_ms IS NULL'
      ).bind(collection, record.id).first();
      if (existing) {
        return jsonResponse({error: 'Seu perfil pode cadastrar solicitações, mas não alterar registros já avaliados.'}, 403);
      }
    }

    const updatedAt = Date.now();
    if (body.mode === 'bootstrap') {
      if (isPrivileged && (collection === 'areas' || collection === 'developers')) {
        statements.push(env.DB.prepare(
          'INSERT INTO portal_shared_records (collection, record_id, payload_json, updated_at_ms) VALUES (?, ?, ?, ?) ON CONFLICT(collection, record_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at_ms = excluded.updated_at_ms WHERE portal_shared_records.updated_at_ms = 0'
        ).bind(collection, record.id, payload, updatedAt));
      } else {
        statements.push(env.DB.prepare(
          'INSERT OR IGNORE INTO portal_shared_records (collection, record_id, payload_json, updated_at_ms) VALUES (?, ?, ?, ?)'
        ).bind(collection, record.id, payload, updatedAt));
      }
    } else {
      statements.push(env.DB.prepare(
        'INSERT INTO portal_shared_records (collection, record_id, payload_json, updated_at_ms, deleted_at_ms) VALUES (?, ?, ?, ?, NULL) ON CONFLICT(collection, record_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at_ms = excluded.updated_at_ms, deleted_at_ms = NULL'
      ).bind(collection, record.id, payload, updatedAt));
    }
  }

  if (body.mode === 'sync') {
    for (const recordId of deletedIds) {
      if (typeof recordId !== 'string' || recordId.length === 0 || recordId.length > 128) {
        return jsonResponse({error: 'Identificador de exclusão inválido.'}, 400);
      }
      statements.push(env.DB.prepare(
        'UPDATE portal_shared_records SET deleted_at_ms = ?, updated_at_ms = ? WHERE collection = ? AND record_id = ? AND deleted_at_ms IS NULL'
      ).bind(Date.now(), Date.now(), collection, recordId));
    }
  }

  if (statements.length > 0) await env.DB.batch(statements);
  return jsonResponse({stored: records.length, deleted: deletedIds.length});
}

export async function onRequestGet({request, env}) {
  if (!env.DB) return jsonResponse({error: 'Banco de dados não configurado.'}, 503);
  const session = await authenticate(request, env);
  if (!session) return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  try {
    return jsonResponse(await readSharedState(env, session));
  } catch (error) {
    console.error('Failed to read shared app state:', error);
    return jsonResponse({error: 'Não foi possível carregar os dados compartilhados.'}, 500);
  }
}

export async function onRequestPost({request, env}) {
  if (!env.DB) return jsonResponse({error: 'Banco de dados não configurado.'}, 503);
  const session = await authenticate(request, env);
  if (!session) return jsonResponse({error: 'Sessão expirada ou não autenticada.'}, 401);
  try {
    return await saveSharedRecords(request, env, session);
  } catch (error) {
    console.error('Failed to save shared app state:', error);
    return jsonResponse({error: 'Não foi possível salvar os dados compartilhados no banco.'}, 500);
  }
}

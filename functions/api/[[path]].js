const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_ITERATIONS = 100000;
const DEFAULT_ROLE_HASHES = {
  'ponto-focal': '6eb6b1fcfa485092960887babb56fdb2da786df63baa94d6e83c963ddcd8e817',
  developer: 'd178adf23de46d25a9908a6d4c719e6e20ffd4c72824a830d9abec9219fea1b2',
  settings: '3d0871b63e743cd44bde81d3384728748dd238ad175069d30edac0c6a5de75c7',
};
const ROLE_ENV = {
  'ponto-focal': 'PORTAL_FOCAL_DEFAULT_PASSCODE',
  developer: 'PORTAL_DEV_PASSCODE',
  settings: 'PORTAL_KEYUSER_PASSCODE',
};
const ROLE_NAMES = {ponto_focal: 'ponto-focal', desenvolvedor: 'developer', admin: 'settings'};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
}
function fail(message, status = 400) { return json({error: message}, status); }
function isRecord(value) { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function normalizeEmail(value) { return value.trim().toLowerCase(); }
function validEmail(value) { return value.length >= 5 && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function hex(bytes) { return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join(''); }
function fromHex(value) { const out = new Uint8Array(value.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16); return out; }
async function sha256(value) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))); }
function safeEqual(a, b) { let diff = a.length ^ b.length; const size = Math.max(a.length, b.length); for (let i = 0; i < size; i++) diff |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0); return diff === 0; }
function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
async function hashPassword(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS}, key, 256);
  return {salt: hex(salt), hash: hex(bits)};
}
async function verifyPassword(password, salt, expected) { const actual = await hashPassword(password, salt); return safeEqual(actual.hash, expected); }
async function cipherKey(secret) { const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)); return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function encryptPassword(password, secret) {
  if (!secret || secret.length < 32) throw new Error('Configure no Cloudflare um segredo PORTAL_PASSWORD_KEY com pelo menos 32 caracteres.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await cipherKey(secret), new TextEncoder().encode(password));
  return hex(iv) + ':' + hex(encrypted);
}
async function decryptPassword(payload, secret) {
  if (!payload || !secret || secret.length < 32) return '';
  try { const [ivHex, dataHex] = payload.split(':'); const clear = await crypto.subtle.decrypt({name: 'AES-GCM', iv: fromHex(ivHex)}, await cipherKey(secret), fromHex(dataHex)); return new TextDecoder().decode(clear); } catch { return ''; }
}
function deriveName(email) { return (email.split('@')[0] || 'Usuário').split(/[._-]+/).filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1).toLowerCase()).join(' '); }
function slugId(prefix, text, exists) { const base = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'item'; let id = prefix + '-' + base; let suffix = 2; while (exists(id)) id = prefix + '-' + base + '-' + suffix++; return id; }
async function bodyJson(request) {
  const size = Number(request.headers.get('content-length') || 0);
  if (size > 65536) throw new Error('A requisição excede o limite permitido.');
  try { return await request.json(); } catch { throw new Error('Requisição JSON inválida.'); }
}
async function verifyRolePasscode(area, candidate, env) {
  const clean = candidate.trim(); if (!clean) return false;
  const custom = await env.DB.prepare('SELECT salt, password_hash FROM portal_role_passwords WHERE area = ?').bind(area).first();
  if (custom) return verifyPassword(clean, custom.salt, custom.password_hash);
  const envValue = env[ROLE_ENV[area]];
  if (typeof envValue === 'string' && envValue.trim()) return safeEqual(await sha256(area + ':' + clean), await sha256(area + ':' + envValue.trim()));
  return safeEqual(await sha256(area + ':' + clean), DEFAULT_ROLE_HASHES[area]);
}
async function issueSession(env, subject, role, email) {
  const token = randomToken(); const tokenHash = await sha256(token); const expiry = Date.now() + SESSION_TTL_MS;
  await env.DB.prepare('INSERT INTO portal_sessions (token_hash, subject, role, email, expires_at_ms) VALUES (?, ?, ?, ?, ?)').bind(tokenHash, subject, role, email || null, expiry).run();
  return token;
}
async function currentSession(request, env) {
  const header = request.headers.get('authorization') || ''; if (!header.startsWith('Bearer ')) return null;
  const tokenHash = await sha256(header.slice(7).trim());
  const session = await env.DB.prepare('SELECT token_hash, subject, role, email, expires_at_ms FROM portal_sessions WHERE token_hash = ?').bind(tokenHash).first();
  if (!session) return null;
  if (session.expires_at_ms <= Date.now()) { await env.DB.prepare('DELETE FROM portal_sessions WHERE token_hash = ?').bind(tokenHash).run(); return null; }
  if (session.role === 'ponto_focal') {
    const access = await env.DB.prepare('SELECT u.access_enabled, g.access_enabled AS group_access_enabled FROM portal_users u JOIN portal_groups g ON g.id = u.group_id WHERE u.id = ?').bind(session.subject).first();
    if (!access || !Number(access.access_enabled) || !Number(access.group_access_enabled)) return null;
  }
  return session;
}
async function authRequired(request, env, admin = false) {
  const session = await currentSession(request, env);
  if (!session) return {error: fail('Sessão expirada ou não autenticada.', 401)};
  if (admin && session.role !== 'admin') return {error: fail('Acesso privilegiado restrito ao KeyUser.', 403)};
  return {session};
}
async function getUserById(env, id) { return env.DB.prepare('SELECT * FROM portal_users WHERE id = ?').bind(id).first(); }
async function getManager(env, user) {
  if (user.access_level === 'chefe') return null;
  if (user.manager_id && user.manager_id !== user.id) { const explicit = await getUserById(env, user.manager_id); if (explicit) return explicit; }
  return env.DB.prepare("SELECT * FROM portal_users WHERE group_id = ? AND access_level = 'chefe' AND id <> ? LIMIT 1").bind(user.group_id, user.id).first();
}
async function userSummary(env, user) {
  const [group, manager] = await Promise.all([
    env.DB.prepare('SELECT name, access_enabled FROM portal_groups WHERE id = ?').bind(user.group_id).first(), getManager(env, user),
  ]);
  return {id: user.id, email: user.email, name: user.name, groupId: user.group_id, groupName: group?.name || 'Sem Grupo', accessLevel: user.access_level, accessEnabled: Boolean(user.access_enabled), groupAccessEnabled: Boolean(group?.access_enabled), masterView: user.access_level === 'chefe' || user.access_level === 'apoio_master' || Boolean(user.master_view), managerId: manager?.id, managerName: manager?.name, requiresPasswordSetup: Boolean(user.requires_password_setup), createdAtIso: user.created_at_iso};
}
async function adminUser(env, user) {
  const summary = await userSummary(env, user);
  const currentPasswordDisplay = user.encrypted_password ? (await decryptPassword(user.encrypted_password, env.PORTAL_PASSWORD_KEY)) || 'Senha cadastrada (protegida)' : 'Senha inicial padrão do Ponto Focal';
  return {...summary, currentPasswordDisplay, usesDefaultInitialPassword: Boolean(user.uses_default_initial_password)};
}
async function visibleEmails(env, user) {
  const summary = await userSummary(env, user);
  if (!summary.masterView) return [user.email];
  const {results} = await env.DB.prepare('SELECT email FROM portal_users WHERE group_id = ? ORDER BY email').bind(user.group_id).all();
  return results.length ? results.map(row => row.email) : [user.email];
}
async function focalSession(env, user) {
  const token = await issueSession(env, user.id, 'ponto_focal', user.email);
  return {token, role: 'ponto_focal', user: await userSummary(env, user), groupMemberEmails: await visibleEmails(env, user)};
}
async function rateLimited(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown'; const since = Date.now() - 10 * 60 * 1000;
  const result = await env.DB.prepare('SELECT COUNT(*) AS count FROM portal_auth_attempts WHERE ip = ? AND attempted_at_ms > ?').bind(ip, since).first();
  return Number(result?.count || 0) >= 10;
}
async function failedAttempt(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  await env.DB.prepare('INSERT INTO portal_auth_attempts (ip, attempted_at_ms) VALUES (?, ?)').bind(ip, Date.now()).run();
  await env.DB.prepare('DELETE FROM portal_auth_attempts WHERE attempted_at_ms < ?').bind(Date.now() - 10 * 60 * 1000).run();
}
async function clearAttempts(request, env) { await env.DB.prepare('DELETE FROM portal_auth_attempts WHERE ip = ?').bind(request.headers.get('cf-connecting-ip') || 'unknown').run(); }
async function createGroup(env, name, description) {
  const groups = await env.DB.prepare('SELECT id FROM portal_groups').all();
  const id = slugId('grupo', name, candidate => groups.results.some(group => group.id === candidate));
  const createdAtIso = new Date().toISOString();
  await env.DB.prepare('INSERT INTO portal_groups (id, name, description, access_enabled, created_at_iso) VALUES (?, ?, ?, 1, ?)').bind(id, name, description || null, createdAtIso).run();
  return {id, name, description: description || undefined, accessEnabled: true, createdAtIso};
}
async function route(request, env) {
  if (!env.DB) return fail('O banco de dados do portal não está configurado.', 503);
  const url = new URL(request.url); const parts = url.pathname.split('/').filter(Boolean); const area = parts[1];
  if (area !== 'auth' && area !== 'admin') return fail('Rota não encontrada.', 404);
  const action = parts[2] || ''; const id = parts[3] ? decodeURIComponent(parts[3]) : '';
  if (area === 'auth') {
    if (request.method === 'POST' && action === 'lookup-email') {
      const body = await bodyJson(request); const email = isRecord(body) && typeof body.email === 'string' ? normalizeEmail(body.email) : '';
      if (!validEmail(email)) return fail('Informe um e-mail corporativo válido.');
      const user = await env.DB.prepare('SELECT name, requires_password_setup FROM portal_users WHERE email = ?').bind(email).first();
      return json(user ? {registered: true, requiresPasswordSetup: Boolean(user.requires_password_setup), name: user.name} : {registered: false});
    }
    if (request.method === 'POST' && action === 'focal-login') {
      if (await rateLimited(request, env)) return fail('Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429);
      const body = await bodyJson(request); if (!isRecord(body)) return fail('Requisição inválida.');
      const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''; const password = typeof body.password === 'string' ? body.password.trim() : '';
      if (!validEmail(email) || !password) return fail('Informe e-mail e senha de acesso.');
      const user = await env.DB.prepare('SELECT * FROM portal_users WHERE email = ?').bind(email).first();
      if (!user) { await failedAttempt(request, env); return fail('E-mail não cadastrado no portal. Solicite acesso ao KeyUser.', 401); }
      const groupAccess = await env.DB.prepare('SELECT access_enabled FROM portal_groups WHERE id = ?').bind(user.group_id).first();
      if (!Number(user.access_enabled) || !Number(groupAccess?.access_enabled)) return fail('Seu acesso ao portal está desativado. Fale com o KeyUser.', 403);
      let valid = false;
      if (user.password_salt && user.password_hash) valid = await verifyPassword(password, user.password_salt, user.password_hash);
      else if (user.uses_default_initial_password) valid = await verifyRolePasscode('ponto-focal', password, env);
      if (!valid) { await failedAttempt(request, env); return fail('Senha incorreta. Verifique e tente novamente.', 401); }
      if (user.requires_password_setup) {
        const nextPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
        if (nextPassword.length < 4 || nextPassword.length > 128) return fail('Cadastre sua senha pessoal (mínimo de 4 caracteres) para concluir o primeiro acesso.');
        let encrypted;
        try { encrypted = await encryptPassword(nextPassword, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message, 503); }
        const hashed = await hashPassword(nextPassword);
        await env.DB.prepare('UPDATE portal_users SET password_salt = ?, password_hash = ?, encrypted_password = ?, uses_default_initial_password = 0, requires_password_setup = 0 WHERE id = ?').bind(hashed.salt, hashed.hash, encrypted, user.id).run();
        user.password_salt = hashed.salt; user.password_hash = hashed.hash; user.encrypted_password = encrypted; user.uses_default_initial_password = 0; user.requires_password_setup = 0;
      }
      await clearAttempts(request, env); return json(await focalSession(env, user));
    }
    if (request.method === 'POST' && (action === 'role-login' || action === 'verify-keyuser')) {
      if (await rateLimited(request, env)) return fail('Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429);
      const body = await bodyJson(request); const password = isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';
      if (!password) return fail('Informe a senha de acesso.');
      const dev = action === 'role-login' && await verifyRolePasscode('developer', password, env);
      const admin = await verifyRolePasscode('settings', password, env);
      if (dev || admin) { await clearAttempts(request, env); const role = dev ? 'desenvolvedor' : 'admin'; return json({token: await issueSession(env, dev ? 'role-dev' : 'role-keyuser', role), role}); }
      await failedAttempt(request, env);
      return fail(action === 'verify-keyuser' ? 'Acesso negado. A senha informada não tem permissão para Configurações.' : 'Senha incorreta para Dev ou KeyUser.', 401);
    }
    if (request.method === 'POST' && action === 'verify-delete') {
      const auth = await authRequired(request, env); if (auth.error) return auth.error;
      const body = await bodyJson(request); const password = isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';
      const allowed = await verifyRolePasscode('developer', password, env) || await verifyRolePasscode('settings', password, env);
      return allowed ? json({authorized: true}) : fail('Senha inválida para confirmar a exclusão.', 401);
    }
    if (request.method === 'GET' && action === 'session') {
      const auth = await authRequired(request, env); if (auth.error) return auth.error;
      if (auth.session.role === 'ponto_focal') { const user = await getUserById(env, auth.session.subject); if (!user) return fail('Usuário não encontrado no diretório.', 401); return json({role: 'ponto_focal', user: await userSummary(env, user), groupMemberEmails: await visibleEmails(env, user)}); }
      return json({role: auth.session.role});
    }
    return fail('Rota não encontrada.', 404);
  }
  const auth = await authRequired(request, env, true); if (auth.error) return auth.error;
  if (request.method === 'GET' && action === 'access-directory') {
    const [{results: groupRows}, {results: rows}, count] = await Promise.all([
      env.DB.prepare('SELECT id, name, description, access_enabled AS accessEnabled, created_at_iso AS createdAtIso FROM portal_groups ORDER BY name COLLATE NOCASE').all(),
      env.DB.prepare('SELECT * FROM portal_users').all(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM portal_role_passwords').first(),
    ]);
    const groups = groupRows.map(group => ({...group, accessEnabled: Boolean(group.accessEnabled)}));
    const rank = {chefe: 0, apoio_master: 1, padrao: 2};
    const users = await Promise.all(rows.map(row => adminUser(env, row)));
    users.sort((a, b) => a.groupName.localeCompare(b.groupName, 'pt-BR') || rank[a.accessLevel] - rank[b.accessLevel] || a.name.localeCompare(b.name, 'pt-BR'));
    return json({groups, users, hasCustomRolePasscodes: Number(count?.count || 0) > 0});
  }
  if (action === 'groups' && request.method === 'POST') {
    const body = await bodyJson(request); const name = isRecord(body) && typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const description = isRecord(body) && typeof body.description === 'string' ? body.description.trim().slice(0, 240) : '';
    if (name.length < 2) return fail('O nome do grupo deve ter pelo menos 2 caracteres.');
    try { return json(await createGroup(env, name, description), 201); } catch (error) { if (String(error).includes('UNIQUE')) return fail('Já existe um grupo com esse nome.', 409); throw error; }
  }
  if (action === 'groups' && id && request.method === 'PATCH') {
    const existing = await env.DB.prepare('SELECT * FROM portal_groups WHERE id = ?').bind(id).first(); if (!existing) return fail('Grupo não encontrado.', 404);
    const body = await bodyJson(request);
    const name = isRecord(body) && typeof body.name === 'string' ? body.name.trim().slice(0, 120) : existing.name;
    if (name.length < 2) return fail('O nome do grupo deve ter pelo menos 2 caracteres.');
    const description = isRecord(body) && typeof body.description === 'string' ? body.description.trim().slice(0, 240) : existing.description;
    const accessEnabled = isRecord(body) && typeof body.accessEnabled === 'boolean' ? body.accessEnabled : Boolean(existing.access_enabled);
    try { await env.DB.prepare('UPDATE portal_groups SET name = ?, description = ?, access_enabled = ? WHERE id = ?').bind(name, description || null, accessEnabled ? 1 : 0, id).run(); return json({id, name, description: description || undefined, accessEnabled, createdAtIso: existing.created_at_iso}); } catch (error) { if (String(error).includes('UNIQUE')) return fail('Já existe outro grupo com esse nome.', 409); throw error; }
  }
  if (action === 'groups' && id && request.method === 'DELETE') {
    const existing = await env.DB.prepare('SELECT id FROM portal_groups WHERE id = ?').bind(id).first(); if (!existing) return fail('Grupo não encontrado.', 404);
    const members = await env.DB.prepare('SELECT COUNT(*) AS count FROM portal_users WHERE group_id = ?').bind(id).first();
    if (Number(members?.count || 0)) return fail('Este grupo possui usuários. Transfira ou remova os usuários antes de excluir o grupo.', 409);
    await env.DB.prepare('DELETE FROM portal_groups WHERE id = ?').bind(id).run(); return json({deleted: true});
  }
  if (action === 'users' && request.method === 'POST') {
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Dados inválidos.');
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''; const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const groupId = typeof body.groupId === 'string' ? body.groupId.trim() : ''; const accessLevel = ['chefe','apoio_master','padrao'].includes(body.accessLevel) ? body.accessLevel : 'padrao';
    const masterView = accessLevel !== 'padrao' || Boolean(body.masterView); const managerId = accessLevel === 'chefe' ? null : (typeof body.managerId === 'string' ? body.managerId.trim() : null);
    const useDefault = Boolean(body.useDefaultInitialPassword); const requiresSetup = typeof body.requiresPasswordSetup === 'boolean' ? body.requiresPasswordSetup : true; const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (!validEmail(email)) return fail('Informe um e-mail corporativo válido.');
    if (await env.DB.prepare('SELECT id FROM portal_users WHERE email = ?').bind(email).first()) return fail('Este e-mail já está cadastrado.', 409);
    const group = await env.DB.prepare('SELECT id, access_enabled FROM portal_groups WHERE id = ?').bind(groupId).first();
    if (!group) return fail('Selecione um grupo válido.');
    const accessEnabled = typeof body.accessEnabled === 'boolean' ? body.accessEnabled : Boolean(group.access_enabled);
    if (!useDefault && (password.length < 4 || password.length > 128)) return fail('A senha deve ter entre 4 e 128 caracteres.');
    if (managerId) { const manager = await getUserById(env, managerId); if (!manager || manager.group_id !== groupId || manager.id === id) return fail('Selecione um responsável válido do grupo.'); }
    const all = await env.DB.prepare('SELECT id FROM portal_users').all(); const id = slugId('usr', email.split('@')[0], candidate => all.results.some(row => row.id === candidate));
    const now = new Date().toISOString(); let salt = null; let hash = null; let encrypted = null;
    if (!useDefault && password) { try { encrypted = await encryptPassword(password, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message, 503); } const saved = await hashPassword(password); salt = saved.salt; hash = saved.hash; }
    await env.DB.prepare('INSERT INTO portal_users (id,email,name,group_id,access_enabled,access_level,master_view,manager_id,requires_password_setup,uses_default_initial_password,password_salt,password_hash,encrypted_password,created_at_iso) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,email,name || deriveName(email),groupId,accessEnabled ? 1 : 0,accessLevel,masterView ? 1 : 0,managerId,requiresSetup ? 1 : 0,useDefault ? 1 : 0,salt,hash,encrypted,now).run();
    return json(await adminUser(env, await getUserById(env, id)), 201);
  }
  if (action === 'users' && id && request.method === 'PATCH') {
    const user = await getUserById(env, id); if (!user) return fail('Usuário não encontrado.', 404);
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Dados inválidos.');
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : user.email; if (!validEmail(email)) return fail('E-mail corporativo inválido.');
    const duplicate = await env.DB.prepare('SELECT id FROM portal_users WHERE email = ? AND id <> ?').bind(email,id).first(); if (duplicate) return fail('Outro usuário já utiliza este e-mail.',409);
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0,120) : user.name;
    const groupId = typeof body.groupId === 'string' ? body.groupId : user.group_id;
    const group = await env.DB.prepare('SELECT id, access_enabled FROM portal_groups WHERE id = ?').bind(groupId).first();
    if (!group) return fail('Grupo selecionado é inválido.');
    const accessEnabled = typeof body.accessEnabled === 'boolean' ? body.accessEnabled : groupId === user.group_id ? Boolean(user.access_enabled) : Boolean(group.access_enabled);
    const accessLevel = ['chefe','apoio_master','padrao'].includes(body.accessLevel) ? body.accessLevel : user.access_level;
    const masterView = accessLevel !== 'padrao' || (typeof body.masterView === 'boolean' ? body.masterView : Boolean(user.master_view));
    const managerId = accessLevel === 'chefe' ? null : ('managerId' in body ? (typeof body.managerId === 'string' && body.managerId !== id ? body.managerId : null) : user.manager_id);
    if (managerId) { const manager = await getUserById(env, managerId); if (!manager || manager.group_id !== groupId) return fail('Selecione um responsável válido do grupo.'); }
    let salt = user.password_salt; let hash = user.password_hash; let encrypted = user.encrypted_password; let defaultPass = Boolean(user.uses_default_initial_password); let setup = typeof body.requiresPasswordSetup === 'boolean' ? body.requiresPasswordSetup : Boolean(user.requires_password_setup);
    if (body.resetToDefaultInitial === true) { salt = null; hash = null; encrypted = null; defaultPass = true; setup = true; }
    else if (typeof body.password === 'string' && body.password.trim()) { const password = body.password.trim(); if (password.length < 4 || password.length > 128) return fail('A senha deve ter entre 4 e 128 caracteres.'); try { encrypted = await encryptPassword(password, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message,503); } const saved = await hashPassword(password); salt = saved.salt; hash = saved.hash; defaultPass = false; }
    await env.DB.prepare('UPDATE portal_users SET email=?,name=?,group_id=?,access_enabled=?,access_level=?,master_view=?,manager_id=?,requires_password_setup=?,uses_default_initial_password=?,password_salt=?,password_hash=?,encrypted_password=? WHERE id=?').bind(email,name,groupId,accessEnabled ? 1 : 0,accessLevel,masterView ? 1 : 0,managerId,setup ? 1 : 0,defaultPass ? 1 : 0,salt,hash,encrypted,id).run();
    return json(await adminUser(env, await getUserById(env,id)));
  }
  if (action === 'users' && id && request.method === 'DELETE') {
    if (!await getUserById(env,id)) return fail('Usuário não encontrado.',404);
    await env.DB.batch([
      env.DB.prepare('UPDATE portal_users SET manager_id = NULL WHERE manager_id = ?').bind(id),
      env.DB.prepare('DELETE FROM portal_sessions WHERE subject = ?').bind(id),
      env.DB.prepare('DELETE FROM portal_users WHERE id = ?').bind(id),
    ]); return json({deleted: true});
  }
  if (action === 'role-passwords' && request.method === 'POST') {
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Requisição inválida.');
    if (body.reset === true) { await env.DB.prepare('DELETE FROM portal_role_passwords').run(); return json({hasCustomRolePasscodes: false}); }
    const role = typeof body.role === 'string' ? Object.hasOwn(ROLE_NAMES, body.role) ? ROLE_NAMES[body.role] : null : null; const password = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
    if (!role) return fail('Perfil de acesso inválido.'); if (password.length < 4 || password.length > 128) return fail('A nova senha deve ter entre 4 e 128 caracteres.');
    for (const other of ['ponto-focal','developer','settings']) if (other !== role && !((role === 'developer' && other === 'ponto-focal') || (role === 'ponto-focal' && other === 'developer')) && await verifyRolePasscode(other,password,env)) return fail('Esta senha já está em uso por outro perfil. Escolha uma senha diferente.',409);
    let saved; try { saved = await hashPassword(password); } catch (error) { console.error('Role password hashing failed:', error); return fail('Não foi possível proteger a nova senha. Tente novamente.', 500); } try { await env.DB.prepare('INSERT INTO portal_role_passwords (area,salt,password_hash) VALUES (?,?,?) ON CONFLICT(area) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash').bind(role,saved.salt,saved.hash).run(); } catch (error) { console.error('Role password database save failed:', error); return fail('Não foi possível gravar a nova senha no banco de dados.', 500); }
    return json({hasCustomRolePasscodes: true});
  }
  return fail('Rota não encontrada.', 404);
}

export async function onRequest({request, env}) {
  try { return await route(request, env); }
  catch (error) { console.error('Portal API request failed:', error); return fail('Não foi possível concluir a operação. Verifique a configuração do banco e tente novamente.', 500); }
  }
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_ITERATIONS = 100000;
const DEFAULT_ROLE_HASHES = {
  'ponto-focal': '6eb6b1fcfa485092960887babb56fdb2da786df63baa94d6e83c963ddcd8e817',
  developer: 'd178adf23de46d25a9908a6d4c719e6e20ffd4c72824a830d9abec9219fea1b2',
  settings: '3d0871b63e743cd44bde81d3384728748dd238ad175069d30edac0c6a5de75c7',
};
const ROLE_ENV = {
  'ponto-focal': 'PORTAL_FOCAL_DEFAULT_PASSCODE',
  developer: 'PORTAL_DEV_PASSCODE',
  settings: 'PORTAL_KEYUSER_PASSCODE',
};
const ROLE_NAMES = {ponto_focal: 'ponto-focal', desenvolvedor: 'developer', admin: 'settings'};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
}
function fail(message, status = 400) { return json({error: message}, status); }
function isRecord(value) { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function normalizeEmail(value) { return value.trim().toLowerCase(); }
function validEmail(value) { return value.length >= 5 && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function hex(bytes) { return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join(''); }
function fromHex(value) { const out = new Uint8Array(value.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16); return out; }
async function sha256(value) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))); }
function safeEqual(a, b) { let diff = a.length ^ b.length; const size = Math.max(a.length, b.length); for (let i = 0; i < size; i++) diff |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0); return diff === 0; }
function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
async function hashPassword(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS}, key, 256);
  return {salt: hex(salt), hash: hex(bits)};
}
async function verifyPassword(password, salt, expected) { const actual = await hashPassword(password, salt); return safeEqual(actual.hash, expected); }
async function cipherKey(secret) { const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)); return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function encryptPassword(password, secret) {
  if (!secret || secret.length < 32) throw new Error('Configure no Cloudflare um segredo PORTAL_PASSWORD_KEY com pelo menos 32 caracteres.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await cipherKey(secret), new TextEncoder().encode(password));
  return hex(iv) + ':' + hex(encrypted);
}
async function decryptPassword(payload, secret) {
  if (!payload || !secret || secret.length < 32) return '';
  try { const [ivHex, dataHex] = payload.split(':'); const clear = await crypto.subtle.decrypt({name: 'AES-GCM', iv: fromHex(ivHex)}, await cipherKey(secret), fromHex(dataHex)); return new TextDecoder().decode(clear); } catch { return ''; }
}
function deriveName(email) { return (email.split('@')[0] || 'Usuário').split(/[._-]+/).filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1).toLowerCase()).join(' '); }
function slugId(prefix, text, exists) { const base = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'item'; let id = prefix + '-' + base; let suffix = 2; while (exists(id)) id = prefix + '-' + base + '-' + suffix++; return id; }
async function bodyJson(request) {
  const size = Number(request.headers.get('content-length') || 0);
  if (size > 65536) throw new Error('A requisição excede o limite permitido.');
  try { return await request.json(); } catch { throw new Error('Requisição JSON inválida.'); }
}
async function verifyRolePasscode(area, candidate, env) {
  const clean = candidate.trim(); if (!clean) return false;
  const custom = await env.DB.prepare('SELECT salt, password_hash FROM portal_role_passwords WHERE area = ?').bind(area).first();
  if (custom) return verifyPassword(clean, custom.salt, custom.password_hash);
  const envValue = env[ROLE_ENV[area]];
  if (typeof envValue === 'string' && envValue.trim()) return safeEqual(await sha256(area + ':' + clean), await sha256(area + ':' + envValue.trim()));
  return safeEqual(await sha256(area + ':' + clean), DEFAULT_ROLE_HASHES[area]);
}
async function issueSession(env, subject, role, email) {
  const token = randomToken(); const tokenHash = await sha256(token); const expiry = Date.now() + SESSION_TTL_MS;
  await env.DB.prepare('INSERT INTO portal_sessions (token_hash, subject, role, email, expires_at_ms) VALUES (?, ?, ?, ?, ?)').bind(tokenHash, subject, role, email || null, expiry).run();
  return token;
}
async function currentSession(request, env) {
  const header = request.headers.get('authorization') || ''; if (!header.startsWith('Bearer ')) return null;
  const tokenHash = await sha256(header.slice(7).trim());
  const session = await env.DB.prepare('SELECT token_hash, subject, role, email, expires_at_ms FROM portal_sessions WHERE token_hash = ?').bind(tokenHash).first();
  if (!session) return null;
  if (session.expires_at_ms <= Date.now()) { await env.DB.prepare('DELETE FROM portal_sessions WHERE token_hash = ?').bind(tokenHash).run(); return null; }
  return session;
}
async function authRequired(request, env, admin = false) {
  const session = await currentSession(request, env);
  if (!session) return {error: fail('Sessão expirada ou não autenticada.', 401)};
  if (admin && session.role !== 'admin') return {error: fail('Acesso privilegiado restrito ao KeyUser.', 403)};
  return {session};
}
async function getUserById(env, id) { return env.DB.prepare('SELECT * FROM portal_users WHERE id = ?').bind(id).first(); }
async function getManager(env, user) {
  if (user.access_level === 'chefe') return null;
  if (user.manager_id && user.manager_id !== user.id) { const explicit = await getUserById(env, user.manager_id); if (explicit) return explicit; }
  return env.DB.prepare("SELECT * FROM portal_users WHERE group_id = ? AND access_level = 'chefe' AND id <> ? LIMIT 1").bind(user.group_id, user.id).first();
}
async function userSummary(env, user) {
  const [group, manager] = await Promise.all([
    env.DB.prepare('SELECT name FROM portal_groups WHERE id = ?').bind(user.group_id).first(), getManager(env, user),
  ]);
  return {id: user.id, email: user.email, name: user.name, groupId: user.group_id, groupName: group?.name || 'Sem Grupo', accessLevel: user.access_level, masterView: user.access_level === 'chefe' || user.access_level === 'apoio_master' || Boolean(user.master_view), managerId: manager?.id, managerName: manager?.name, requiresPasswordSetup: Boolean(user.requires_password_setup), createdAtIso: user.created_at_iso};
}
async function adminUser(env, user) {
  const summary = await userSummary(env, user);
  const currentPasswordDisplay = user.encrypted_password ? (await decryptPassword(user.encrypted_password, env.PORTAL_PASSWORD_KEY)) || 'Senha cadastrada (protegida)' : 'Senha inicial padrão do Ponto Focal';
  return {...summary, currentPasswordDisplay, usesDefaultInitialPassword: Boolean(user.uses_default_initial_password)};
}
async function visibleEmails(env, user) {
  const summary = await userSummary(env, user);
  if (!summary.masterView) return [user.email];
  const {results} = await env.DB.prepare('SELECT email FROM portal_users WHERE group_id = ? ORDER BY email').bind(user.group_id).all();
  return results.length ? results.map(row => row.email) : [user.email];
}
async function focalSession(env, user) {
  const token = await issueSession(env, user.id, 'ponto_focal', user.email);
  return {token, role: 'ponto_focal', user: await userSummary(env, user), groupMemberEmails: await visibleEmails(env, user)};
}
async function rateLimited(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown'; const since = Date.now() - 10 * 60 * 1000;
  const result = await env.DB.prepare('SELECT COUNT(*) AS count FROM portal_auth_attempts WHERE ip = ? AND attempted_at_ms > ?').bind(ip, since).first();
  return Number(result?.count || 0) >= 10;
}
async function failedAttempt(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  await env.DB.prepare('INSERT INTO portal_auth_attempts (ip, attempted_at_ms) VALUES (?, ?)').bind(ip, Date.now()).run();
  await env.DB.prepare('DELETE FROM portal_auth_attempts WHERE attempted_at_ms < ?').bind(Date.now() - 10 * 60 * 1000).run();
}
async function clearAttempts(request, env) { await env.DB.prepare('DELETE FROM portal_auth_attempts WHERE ip = ?').bind(request.headers.get('cf-connecting-ip') || 'unknown').run(); }
async function createGroup(env, name, description) {
  const groups = await env.DB.prepare('SELECT id FROM portal_groups').all();
  const id = slugId('grupo', name, candidate => groups.results.some(group => group.id === candidate));
  const createdAtIso = new Date().toISOString();
  await env.DB.prepare('INSERT INTO portal_groups (id, name, description, created_at_iso) VALUES (?, ?, ?, ?)').bind(id, name, description || null, createdAtIso).run();
  return {id, name, description: description || undefined, createdAtIso};
}
async function route(request, env) {
  if (!env.DB) return fail('O banco de dados do portal não está configurado.', 503);
  const url = new URL(request.url); const parts = url.pathname.split('/').filter(Boolean); const area = parts[1];
  if (area !== 'auth' && area !== 'admin') return fail('Rota não encontrada.', 404);
  const action = parts[2] || ''; const id = parts[3] ? decodeURIComponent(parts[3]) : '';
  if (area === 'auth') {
    if (request.method === 'POST' && action === 'lookup-email') {
      const body = await bodyJson(request); const email = isRecord(body) && typeof body.email === 'string' ? normalizeEmail(body.email) : '';
      if (!validEmail(email)) return fail('Informe um e-mail corporativo válido.');
      const user = await env.DB.prepare('SELECT name, requires_password_setup FROM portal_users WHERE email = ?').bind(email).first();
      return json(user ? {registered: true, requiresPasswordSetup: Boolean(user.requires_password_setup), name: user.name} : {registered: false});
    }
    if (request.method === 'POST' && action === 'focal-login') {
      if (await rateLimited(request, env)) return fail('Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429);
      const body = await bodyJson(request); if (!isRecord(body)) return fail('Requisição inválida.');
      const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''; const password = typeof body.password === 'string' ? body.password.trim() : '';
      if (!validEmail(email) || !password) return fail('Informe e-mail e senha de acesso.');
      const user = await env.DB.prepare('SELECT * FROM portal_users WHERE email = ?').bind(email).first();
      if (!user) { await failedAttempt(request, env); return fail('E-mail não cadastrado no portal. Solicite acesso ao KeyUser.', 401); }
      let valid = false;
      if (user.password_salt && user.password_hash) valid = await verifyPassword(password, user.password_salt, user.password_hash);
      else if (user.uses_default_initial_password) valid = await verifyRolePasscode('ponto-focal', password, env);
      if (!valid) { await failedAttempt(request, env); return fail('Senha incorreta. Verifique e tente novamente.', 401); }
      if (user.requires_password_setup) {
        const nextPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
        if (nextPassword.length < 4 || nextPassword.length > 128) return fail('Cadastre sua senha pessoal (mínimo de 4 caracteres) para concluir o primeiro acesso.');
        let encrypted;
        try { encrypted = await encryptPassword(nextPassword, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message, 503); }
        const hashed = await hashPassword(nextPassword);
        await env.DB.prepare('UPDATE portal_users SET password_salt = ?, password_hash = ?, encrypted_password = ?, uses_default_initial_password = 0, requires_password_setup = 0 WHERE id = ?').bind(hashed.salt, hashed.hash, encrypted, user.id).run();
        user.password_salt = hashed.salt; user.password_hash = hashed.hash; user.encrypted_password = encrypted; user.uses_default_initial_password = 0; user.requires_password_setup = 0;
      }
      await clearAttempts(request, env); return json(await focalSession(env, user));
    }
    if (request.method === 'POST' && (action === 'role-login' || action === 'verify-keyuser')) {
      if (await rateLimited(request, env)) return fail('Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429);
      const body = await bodyJson(request); const password = isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';
      if (!password) return fail('Informe a senha de acesso.');
      const dev = action === 'role-login' && await verifyRolePasscode('developer', password, env);
      const admin = await verifyRolePasscode('settings', password, env);
      if (dev || admin) { await clearAttempts(request, env); const role = dev ? 'desenvolvedor' : 'admin'; return json({token: await issueSession(env, dev ? 'role-dev' : 'role-keyuser', role), role}); }
      await failedAttempt(request, env);
      return fail(action === 'verify-keyuser' ? 'Acesso negado. A senha informada não tem permissão para Configurações.' : 'Senha incorreta para Dev ou KeyUser.', 401);
    }
    if (request.method === 'POST' && action === 'verify-delete') {
      const auth = await authRequired(request, env); if (auth.error) return auth.error;
      const body = await bodyJson(request); const password = isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';
      const allowed = await verifyRolePasscode('developer', password, env) || await verifyRolePasscode('settings', password, env);
      return allowed ? json({authorized: true}) : fail('Senha inválida para confirmar a exclusão.', 401);
    }
    if (request.method === 'GET' && action === 'session') {
      const auth = await authRequired(request, env); if (auth.error) return auth.error;
      if (auth.session.role === 'ponto_focal') { const user = await getUserById(env, auth.session.subject); if (!user) return fail('Usuário não encontrado no diretório.', 401); return json({role: 'ponto_focal', user: await userSummary(env, user), groupMemberEmails: await visibleEmails(env, user)}); }
      return json({role: auth.session.role});
    }
    return fail('Rota não encontrada.', 404);
  }
  const auth = await authRequired(request, env, true); if (auth.error) return auth.error;
  if (request.method === 'GET' && action === 'access-directory') {
    const [{results: groups}, {results: rows}, count] = await Promise.all([
      env.DB.prepare('SELECT id, name, description, created_at_iso AS createdAtIso FROM portal_groups ORDER BY name COLLATE NOCASE').all(),
      env.DB.prepare('SELECT * FROM portal_users').all(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM portal_role_passwords').first(),
    ]);
    const rank = {chefe: 0, apoio_master: 1, padrao: 2};
    const users = await Promise.all(rows.map(row => adminUser(env, row)));
    users.sort((a, b) => a.groupName.localeCompare(b.groupName, 'pt-BR') || rank[a.accessLevel] - rank[b.accessLevel] || a.name.localeCompare(b.name, 'pt-BR'));
    return json({groups, users, hasCustomRolePasscodes: Number(count?.count || 0) > 0});
  }
  if (action === 'groups' && request.method === 'POST') {
    const body = await bodyJson(request); const name = isRecord(body) && typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const description = isRecord(body) && typeof body.description === 'string' ? body.description.trim().slice(0, 240) : '';
    if (name.length < 2) return fail('O nome do grupo deve ter pelo menos 2 caracteres.');
    try { return json(await createGroup(env, name, description), 201); } catch (error) { if (String(error).includes('UNIQUE')) return fail('Já existe um grupo com esse nome.', 409); throw error; }
  }
  if (action === 'groups' && id && request.method === 'PATCH') {
    const existing = await env.DB.prepare('SELECT * FROM portal_groups WHERE id = ?').bind(id).first(); if (!existing) return fail('Grupo não encontrado.', 404);
    const body = await bodyJson(request); const name = isRecord(body) && typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (name.length < 2) return fail('O nome do grupo deve ter pelo menos 2 caracteres.');
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 240) : existing.description;
    try { await env.DB.prepare('UPDATE portal_groups SET name = ?, description = ? WHERE id = ?').bind(name, description || null, id).run(); return json({id, name, description: description || undefined, createdAtIso: existing.created_at_iso}); } catch (error) { if (String(error).includes('UNIQUE')) return fail('Já existe outro grupo com esse nome.', 409); throw error; }
  }
  if (action === 'groups' && id && request.method === 'DELETE') {
    const existing = await env.DB.prepare('SELECT id FROM portal_groups WHERE id = ?').bind(id).first(); if (!existing) return fail('Grupo não encontrado.', 404);
    const members = await env.DB.prepare('SELECT COUNT(*) AS count FROM portal_users WHERE group_id = ?').bind(id).first();
    if (Number(members?.count || 0)) return fail('Este grupo possui usuários. Transfira ou remova os usuários antes de excluir o grupo.', 409);
    await env.DB.prepare('DELETE FROM portal_groups WHERE id = ?').bind(id).run(); return json({deleted: true});
  }
  if (action === 'users' && request.method === 'POST') {
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Dados inválidos.');
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''; const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const groupId = typeof body.groupId === 'string' ? body.groupId.trim() : ''; const accessLevel = ['chefe','apoio_master','padrao'].includes(body.accessLevel) ? body.accessLevel : 'padrao';
    const masterView = accessLevel !== 'padrao' || Boolean(body.masterView); const managerId = accessLevel === 'chefe' ? null : (typeof body.managerId === 'string' ? body.managerId.trim() : null);
    const useDefault = Boolean(body.useDefaultInitialPassword); const requiresSetup = typeof body.requiresPasswordSetup === 'boolean' ? body.requiresPasswordSetup : true; const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (!validEmail(email)) return fail('Informe um e-mail corporativo válido.');
    if (await env.DB.prepare('SELECT id FROM portal_users WHERE email = ?').bind(email).first()) return fail('Este e-mail já está cadastrado.', 409);
    if (!await env.DB.prepare('SELECT id FROM portal_groups WHERE id = ?').bind(groupId).first()) return fail('Selecione um grupo válido.');
    if (!useDefault && (password.length < 4 || password.length > 128)) return fail('A senha deve ter entre 4 e 128 caracteres.');
    if (managerId) { const manager = await getUserById(env, managerId); if (!manager || manager.group_id !== groupId || manager.id === id) return fail('Selecione um responsável válido do grupo.'); }
    const all = await env.DB.prepare('SELECT id FROM portal_users').all(); const id = slugId('usr', email.split('@')[0], candidate => all.results.some(row => row.id === candidate));
    const now = new Date().toISOString(); let salt = null; let hash = null; let encrypted = null;
    if (!useDefault && password) { try { encrypted = await encryptPassword(password, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message, 503); } const saved = await hashPassword(password); salt = saved.salt; hash = saved.hash; }
    await env.DB.prepare('INSERT INTO portal_users (id,email,name,group_id,access_level,master_view,manager_id,requires_password_setup,uses_default_initial_password,password_salt,password_hash,encrypted_password,created_at_iso) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,email,name || deriveName(email),groupId,accessLevel,masterView ? 1 : 0,managerId,requiresSetup ? 1 : 0,useDefault ? 1 : 0,salt,hash,encrypted,now).run();
    return json(await adminUser(env, await getUserById(env, id)), 201);
  }
  if (action === 'users' && id && request.method === 'PATCH') {
    const user = await getUserById(env, id); if (!user) return fail('Usuário não encontrado.', 404);
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Dados inválidos.');
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : user.email; if (!validEmail(email)) return fail('E-mail corporativo inválido.');
    const duplicate = await env.DB.prepare('SELECT id FROM portal_users WHERE email = ? AND id <> ?').bind(email,id).first(); if (duplicate) return fail('Outro usuário já utiliza este e-mail.',409);
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0,120) : user.name;
    const groupId = typeof body.groupId === 'string' ? body.groupId : user.group_id; if (!await env.DB.prepare('SELECT id FROM portal_groups WHERE id = ?').bind(groupId).first()) return fail('Grupo selecionado é inválido.');
    const accessLevel = ['chefe','apoio_master','padrao'].includes(body.accessLevel) ? body.accessLevel : user.access_level;
    const masterView = accessLevel !== 'padrao' || (typeof body.masterView === 'boolean' ? body.masterView : Boolean(user.master_view));
    const managerId = accessLevel === 'chefe' ? null : ('managerId' in body ? (typeof body.managerId === 'string' && body.managerId !== id ? body.managerId : null) : user.manager_id);
    if (managerId) { const manager = await getUserById(env, managerId); if (!manager || manager.group_id !== groupId) return fail('Selecione um responsável válido do grupo.'); }
    let salt = user.password_salt; let hash = user.password_hash; let encrypted = user.encrypted_password; let defaultPass = Boolean(user.uses_default_initial_password); let setup = typeof body.requiresPasswordSetup === 'boolean' ? body.requiresPasswordSetup : Boolean(user.requires_password_setup);
    if (body.resetToDefaultInitial === true) { salt = null; hash = null; encrypted = null; defaultPass = true; setup = true; }
    else if (typeof body.password === 'string' && body.password.trim()) { const password = body.password.trim(); if (password.length < 4 || password.length > 128) return fail('A senha deve ter entre 4 e 128 caracteres.'); try { encrypted = await encryptPassword(password, env.PORTAL_PASSWORD_KEY); } catch (error) { return fail(error.message,503); } const saved = await hashPassword(password); salt = saved.salt; hash = saved.hash; defaultPass = false; }
    await env.DB.prepare('UPDATE portal_users SET email=?,name=?,group_id=?,access_level=?,master_view=?,manager_id=?,requires_password_setup=?,uses_default_initial_password=?,password_salt=?,password_hash=?,encrypted_password=? WHERE id=?').bind(email,name,groupId,accessLevel,masterView ? 1 : 0,managerId,setup ? 1 : 0,defaultPass ? 1 : 0,salt,hash,encrypted,id).run();
    return json(await adminUser(env, await getUserById(env,id)));
  }
  if (action === 'users' && id && request.method === 'DELETE') {
    if (!await getUserById(env,id)) return fail('Usuário não encontrado.',404);
    await env.DB.batch([
      env.DB.prepare('UPDATE portal_users SET manager_id = NULL WHERE manager_id = ?').bind(id),
      env.DB.prepare('DELETE FROM portal_sessions WHERE subject = ?').bind(id),
      env.DB.prepare('DELETE FROM portal_users WHERE id = ?').bind(id),
    ]); return json({deleted: true});
  }
  if (action === 'role-passwords' && request.method === 'POST') {
    const body = await bodyJson(request); if (!isRecord(body)) return fail('Requisição inválida.');
    if (body.reset === true) { await env.DB.prepare('DELETE FROM portal_role_passwords').run(); return json({hasCustomRolePasscodes: false}); }
    const role = typeof body.role === 'string' ? Object.hasOwn(ROLE_NAMES, body.role) ? ROLE_NAMES[body.role] : null : null; const password = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
    if (!role) return fail('Perfil de acesso inválido.'); if (password.length < 4 || password.length > 128) return fail('A nova senha deve ter entre 4 e 128 caracteres.');
    for (const other of ['ponto-focal','developer','settings']) if (other !== role && !((role === 'developer' && other === 'ponto-focal') || (role === 'ponto-focal' && other === 'developer')) && await verifyRolePasscode(other,password,env)) return fail('Esta senha já está em uso por outro perfil. Escolha uma senha diferente.',409);
    let saved; try { saved = await hashPassword(password); } catch (error) { console.error('Role password hashing failed:', error); return fail('Não foi possível proteger a nova senha. Tente novamente.', 500); } try { await env.DB.prepare('INSERT INTO portal_role_passwords (area,salt,password_hash) VALUES (?,?,?) ON CONFLICT(area) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash').bind(role,saved.salt,saved.hash).run(); } catch (error) { console.error('Role password database save failed:', error); return fail('Não foi possível gravar a nova senha no banco de dados.', 500); }
    return json({hasCustomRolePasscodes: true});
  }
  return fail('Rota não encontrada.', 404);
}

export async function onRequest({request, env}) {
  try { return await route(request, env); }
  catch (error) { console.error('Portal API request failed:', error); return fail('Não foi possível concluir a operação. Verifique a configuração do banco e tente novamente.', 500); }
  }

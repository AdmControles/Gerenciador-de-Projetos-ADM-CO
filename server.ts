import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type {
  DemandLogEntry,
  PortalAccessLevel,
  PortalAdminUserRecord,
  PortalUserGroup,
  PortalUserSummary,
} from './src/types/portal.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_LOGS_PER_REQUEST = 100;

const SESSION_SECRET =
  process.env.PORTAL_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PASSWORD_CIPHER_KEY = crypto
  .createHash('sha256')
  .update(process.env.PORTAL_PASSWORD_KEY || SESSION_SECRET)
  .digest();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

type RoleArea = 'ponto-focal' | 'developer' | 'settings';
type PortalAuthRole = 'ponto_focal' | 'desenvolvedor' | 'admin';

interface SessionPayload {
  sub: string;
  role: PortalAuthRole;
  email?: string;
  exp: number;
}

interface StoredPortalUser {
  id: string;
  email: string;
  name: string;
  groupId: string;
  accessLevel: PortalAccessLevel;
  masterView: boolean;
  managerId?: string;
  requiresPasswordSetup: boolean;
  usesDefaultInitialPassword: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  encryptedPassword?: string;
  createdAtIso: string;
}

interface RolePasscodeOverride {
  salt: string;
  hash: string;
}

const DEFAULT_ROLE_SHA256_HASHES: Record<RoleArea, string> = {
  'ponto-focal': '6eb6b1fcfa485092960887babb56fdb2da786df63baa94d6e83c963ddcd8e817',
  developer: 'd178adf23de46d25a9908a6d4c719e6e20ffd4c72824a830d9abec9219fea1b2',
  settings: '3d0871b63e743cd44bde81d3384728748dd238ad175069d30edac0c6a5de75c7',
};

const ROLE_ENV_PASSCODES: Record<RoleArea, string | undefined> = {
  'ponto-focal': process.env.PORTAL_FOCAL_DEFAULT_PASSCODE,
  developer: process.env.PORTAL_DEV_PASSCODE,
  settings: process.env.PORTAL_KEYUSER_PASSCODE,
};

const rolePasscodeOverrides = new Map<RoleArea, RolePasscodeOverride>();
const logsStore = new Map<string, DemandLogEntry>();
const groupsStore = new Map<string, PortalUserGroup>();
const usersStore = new Map<string, StoredPortalUser>();

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function isValidEmail(value: string): boolean {
  return (
    value.length >= 5 &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Usuário';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function hashScrypt(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

function verifyScrypt(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeCompareText(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function encryptSecretForKeyUser(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', PASSWORD_CIPHER_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecretForKeyUser(payload?: string): string {
  if (!payload) return '';
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return '';
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      PASSWORD_CIPHER_KEY,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

function verifyRolePasscode(area: RoleArea, candidate: string): boolean {
  const clean = candidate.trim();
  if (!clean) return false;

  const override = rolePasscodeOverrides.get(area);
  if (override) {
    return verifyScrypt(clean, override.salt, override.hash);
  }

  const envValue = ROLE_ENV_PASSCODES[area]?.trim();
  if (envValue) {
    return safeCompareText(clean, envValue);
  }

  const candidateDigest = crypto
    .createHash('sha256')
    .update(`${area}:${clean}`)
    .digest('hex');
  return safeCompareText(candidateDigest, DEFAULT_ROLE_SHA256_HASHES[area]);
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyBearerToken(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    if (
      parsed.role !== 'ponto_focal' &&
      parsed.role !== 'desenvolvedor' &&
      parsed.role !== 'admin'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = verifyBearerToken(req);
  if (!session) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    return;
  }
  (req as Request & { portalSession?: SessionPayload }).portalSession = session;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = verifyBearerToken(req);
  if (!session) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Acesso privilegiado restrito ao KeyUser.' });
    return;
  }
  (req as Request & { portalSession?: SessionPayload }).portalSession = session;
  next();
}

function seedInitialDirectory(): void {
  if (groupsStore.size > 0 || usersStore.size > 0) return;

  const nowIso = new Date().toISOString();
  const groupId = 'grupo-cintia';
  groupsStore.set(groupId, {
    id: groupId,
    name: 'Grupo Cintia Ferreira',
    description: 'Equipe e pontos focais sob gestão de Cintia Ferreira',
    createdAtIso: nowIso,
  });

  const cintiaId = 'usr-cintia-ferreira';
  usersStore.set(cintiaId, {
    id: cintiaId,
    email: 'cintia.ferreira@mbrf.com',
    name: 'Cintia Ferreira',
    groupId,
    accessLevel: 'chefe',
    masterView: true,
    requiresPasswordSetup: true,
    usesDefaultInitialPassword: true,
    createdAtIso: nowIso,
  });

  const subordinates = [
    'ana.bau@mbrf.com',
    'andreia.santos@mbrf.com',
    'everton.canuto@mbrf.com',
    'leandro.dill@mbrf.com',
    'lucas.fernandes@mbrf.com',
    'sofia.borba@mbrf.com',
    'tairine.pilonetto@mbrf.com',
    'yasmin.francelino@mbrf.com',
    'yuri.cacheski@mbrf.com',
  ];

  for (const rawEmail of subordinates) {
    const email = normalizeEmail(rawEmail);
    const id = `usr-${email.split('@')[0].replace(/[^a-z0-9]+/g, '-')}`;
    usersStore.set(id, {
      id,
      email,
      name: deriveNameFromEmail(email),
      groupId,
      accessLevel: 'padrao',
      masterView: false,
      managerId: cintiaId,
      requiresPasswordSetup: true,
      usesDefaultInitialPassword: true,
      createdAtIso: nowIso,
    });
  }
}

seedInitialDirectory();

function findUserByEmail(email: string): StoredPortalUser | undefined {
  const normalized = normalizeEmail(email);
  for (const user of usersStore.values()) {
    if (user.email === normalized) return user;
  }
  return undefined;
}

function getEffectiveManager(user: StoredPortalUser): StoredPortalUser | undefined {
  if (user.accessLevel === 'chefe') return undefined;
  if (user.managerId) {
    const explicit = usersStore.get(user.managerId);
    if (explicit && explicit.id !== user.id) return explicit;
  }
  for (const candidate of usersStore.values()) {
    if (
      candidate.groupId === user.groupId &&
      candidate.accessLevel === 'chefe' &&
      candidate.id !== user.id
    ) {
      return candidate;
    }
  }
  return undefined;
}

function toUserSummary(user: StoredPortalUser): PortalUserSummary {
  const group = groupsStore.get(user.groupId);
  const manager = getEffectiveManager(user);
  const effectiveMasterView =
    user.accessLevel === 'chefe' ||
    user.accessLevel === 'apoio_master' ||
    Boolean(user.masterView);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    groupId: user.groupId,
    groupName: group?.name || 'Sem Grupo',
    accessLevel: user.accessLevel,
    masterView: effectiveMasterView,
    managerId: manager?.id,
    managerName: manager?.name,
    requiresPasswordSetup: user.requiresPasswordSetup,
    createdAtIso: user.createdAtIso,
  };
}

function toAdminUserRecord(user: StoredPortalUser): PortalAdminUserRecord {
  const summary = toUserSummary(user);
  let currentPasswordDisplay = 'Senha inicial padrão do Ponto Focal';

  if (user.encryptedPassword) {
    const decrypted = decryptSecretForKeyUser(user.encryptedPassword);
    if (decrypted) {
      currentPasswordDisplay = decrypted;
    }
  }

  return {
    ...summary,
    currentPasswordDisplay,
    usesDefaultInitialPassword: user.usesDefaultInitialPassword,
  };
}

function getVisibleEmailsForFocalUser(user: StoredPortalUser): string[] {
  const summary = toUserSummary(user);
  if (!summary.masterView) {
    return [user.email];
  }
  const emails: string[] = [];
  for (const member of usersStore.values()) {
    if (member.groupId === user.groupId) {
      emails.push(member.email);
    }
  }
  return emails.length > 0 ? emails : [user.email];
}

function slugifyId(prefix: string, raw: string, exists: (id: string) => boolean): string {
  const base = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  let candidate = `${prefix}-${base || Date.now()}`;
  let suffix = 2;
  while (exists(candidate)) {
    candidate = `${prefix}-${base || 'item'}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function verifyFocalUserPassword(user: StoredPortalUser, password: string): boolean {
  if (user.passwordSalt && user.passwordHash) {
    return verifyScrypt(password, user.passwordSalt, user.passwordHash);
  }
  if (user.usesDefaultInitialPassword) {
    return verifyRolePasscode('ponto-focal', password);
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLogEntry(value: unknown): value is DemandLogEntry {
  if (!isRecord(value)) return false;

  const stringLimits: Record<string, number> = {
    id: 128,
    acao: 256,
    status: 64,
    data: 32,
    timestampIso: 64,
    categoria: 512,
    tipo: 100,
    titulo: 512,
    pontoFocal: 256,
    detalhes: 4000,
    observacoes: 4000,
    prioridade: 16,
    responsavelId: 64,
    responsavelNome: 256,
  };

  for (const [key, maxLength] of Object.entries(stringLimits)) {
    const fieldVal = value[key];
    if (typeof fieldVal !== 'string' || fieldVal.length > maxLength) {
      return false;
    }
  }

  if (
    value.motivoCorrecao !== undefined &&
    (typeof value.motivoCorrecao !== 'string' || value.motivoCorrecao.length > 512)
  ) {
    return false;
  }

  return (
    Number.isSafeInteger(value.activityId) &&
    Number.isSafeInteger(value.logId) &&
    typeof value.diasPrevistos === 'number' &&
    Number.isFinite(value.diasPrevistos) &&
    typeof value.timestampIso === 'string' &&
    Number.isFinite(Date.parse(value.timestampIso))
  );
}

function toTableRow(log: DemandLogEntry) {
  return {
    'Responsável': log.responsavelNome || '',
    'Activity ID': log.activityId,
    'Log ID': log.logId,
    'Ação': log.acao || '',
    'Status': log.status || '',
    'Data': log.data || '',
    'Categoria': log.categoria || '',
    'Tipo': log.tipo || '',
    'Título': log.titulo || '',
    'Detalhes': log.detalhes || '',
    'Observações': log.observacoes || '',
    'Data Inicial': log.dataInicial || '',
    'Dias Previstos': log.diasPrevistos ?? 0,
    'Data Criação': log.dataCriacao || '',
    was_valid: log.wasValid ?? 1,
    dez_dias: log.dezDias || (log.diasPrevistos >= 10 ? 'Sim' : 'Não'),
    was_block:
      log.wasBlock ?? (log.status === 'Bloqueado TI' || log.status === 'Bloqueado ADM' ? 1 : 0),
    data_ref: log.dataRef || '',
    'Activity ID txt': log.activityIdTxt || String(log.activityId),
    MaxLogID: log.maxLogId ?? log.logId,
    'Status Atual': log.statusAtual || log.status || '',
    'Status Grupo': log.statusGrupo || '',
    'Ordem Prioridade': log.ordemPrioridade ?? 99,
    'Prioridade': log.prioridade || '',
    'Data Conclusão Ref': log.dataConclusaoRef || '',
    'Data Conclusão': log.dataConclusao || '',
    'Ponto Focal': log.pontoFocal || '',
    'Possui forms?': log.possuiForms || '',
    'Motivo de Correção': log.tipo === 'Manutenção' ? log.motivoCorrecao?.trim() || '' : '',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', logsCount: logsStore.size });
  });

  // --- Auth & Directory Routes ---

  app.post('/api/auth/lookup-email', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    const rawEmail = isRecord(body) && typeof body.email === 'string' ? body.email : '';
    const email = normalizeEmail(rawEmail);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail corporativo válido.' });
      return;
    }

    const user = findUserByEmail(email);
    if (!user) {
      res.json({ registered: false });
      return;
    }

    res.json({
      registered: true,
      requiresPasswordSetup: user.requiresPasswordSetup,
      name: user.name,
    });
  });

  app.post('/api/auth/focal-login', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    if (!isRecord(body)) {
      res.status(400).json({ error: 'Requisição inválida.' });
      return;
    }

    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha de acesso.' });
      return;
    }

    const user = findUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'E-mail não cadastrado no portal. Solicite acesso ao KeyUser.' });
      return;
    }

    if (!verifyFocalUserPassword(user, password)) {
      res.status(401).json({ error: 'Senha incorreta. Verifique e tente novamente.' });
      return;
    }

    if (user.requiresPasswordSetup) {
      if (!newPassword || newPassword.length < 4 || newPassword.length > 128) {
        res.status(400).json({
          requiresSetup: true,
          error: 'Cadastre sua senha pessoal (mínimo de 4 caracteres) para concluir o primeiro acesso.',
        });
        return;
      }

      const { salt, hash } = hashScrypt(newPassword);
      user.passwordSalt = salt;
      user.passwordHash = hash;
      user.encryptedPassword = encryptSecretForKeyUser(newPassword);
      user.usesDefaultInitialPassword = false;
      user.requiresPasswordSetup = false;
      usersStore.set(user.id, user);
    }

    const token = signSessionToken({
      sub: user.id,
      role: 'ponto_focal',
      email: user.email,
    });

    res.json({
      token,
      role: 'ponto_focal',
      user: toUserSummary(user),
      groupMemberEmails: getVisibleEmailsForFocalUser(user),
    });
  });

  app.post('/api/auth/role-login', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    const password =
      isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';

    if (!password) {
      res.status(400).json({ error: 'Informe a senha de acesso.' });
      return;
    }

    if (verifyRolePasscode('developer', password)) {
      const token = signSessionToken({ sub: 'role-dev', role: 'desenvolvedor' });
      res.json({ token, role: 'desenvolvedor' });
      return;
    }

    if (verifyRolePasscode('settings', password)) {
      const token = signSessionToken({ sub: 'role-keyuser', role: 'admin' });
      res.json({ token, role: 'admin' });
      return;
    }

    res.status(401).json({ error: 'Senha incorreta para Dev ou KeyUser.' });
  });

  app.post('/api/auth/verify-keyuser', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    const password =
      isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';

    if (!verifyRolePasscode('settings', password)) {
      res.status(401).json({
        error: 'Acesso negado. A senha informada não tem permissão para Configurações.',
      });
      return;
    }

    const token = signSessionToken({ sub: 'role-keyuser', role: 'admin' });
    res.json({ token, role: 'admin' });
  });

  app.post('/api/auth/verify-delete', requireAuth, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    const password =
      isRecord(body) && typeof body.password === 'string' ? body.password.trim() : '';

    const authorized =
      verifyRolePasscode('developer', password) ||
      verifyRolePasscode('settings', password);

    if (!authorized) {
      res.status(401).json({ error: 'Senha inválida para confirmar a exclusão.' });
      return;
    }

    res.json({ authorized: true });
  });

  app.get('/api/auth/session', requireAuth, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = (req as Request & { portalSession?: SessionPayload }).portalSession!;

    if (session.role === 'ponto_focal') {
      const user = session.email ? findUserByEmail(session.email) : undefined;
      if (!user) {
        res.status(401).json({ error: 'Usuário não encontrado no diretório.' });
        return;
      }
      res.json({
        role: 'ponto_focal',
        user: toUserSummary(user),
        groupMemberEmails: getVisibleEmailsForFocalUser(user),
      });
      return;
    }

    res.json({ role: session.role });
  });

  // --- KeyUser Privileged Access Management Routes ---

  app.get('/api/admin/access-directory', requireAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const groups = Array.from(groupsStore.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR')
    );
    const users = Array.from(usersStore.values())
      .map(toAdminUserRecord)
      .sort((a, b) => {
        const groupCmp = a.groupName.localeCompare(b.groupName, 'pt-BR');
        if (groupCmp !== 0) return groupCmp;
        const rank: Record<PortalAccessLevel, number> = {
          chefe: 0,
          apoio_master: 1,
          padrao: 2,
        };
        const rankDiff = rank[a.accessLevel] - rank[b.accessLevel];
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name, 'pt-BR');
      });

    res.json({
      groups,
      users,
      hasCustomRolePasscodes: rolePasscodeOverrides.size > 0,
    });
  });

  app.post('/api/admin/groups', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    if (!isRecord(body) || typeof body.name !== 'string') {
      res.status(400).json({ error: 'Informe o nome do grupo.' });
      return;
    }

    const name = body.name.trim().slice(0, 120);
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 240) : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'O nome do grupo deve ter pelo menos 2 caracteres.' });
      return;
    }

    for (const existing of groupsStore.values()) {
      if (existing.name.toLowerCase() === name.toLowerCase()) {
        res.status(409).json({ error: 'Já existe um grupo com esse nome.' });
        return;
      }
    }

    const id = slugifyId('grupo', name, (candidate) => groupsStore.has(candidate));
    const created: PortalUserGroup = {
      id,
      name,
      description: description || undefined,
      createdAtIso: new Date().toISOString(),
    };
    groupsStore.set(id, created);
    res.status(201).json(created);
  });

  app.patch('/api/admin/groups/:id', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const existing = groupsStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Grupo não encontrado.' });
      return;
    }

    const body = req.body as unknown;
    if (!isRecord(body) || typeof body.name !== 'string') {
      res.status(400).json({ error: 'Nome do grupo inválido.' });
      return;
    }

    const name = body.name.trim().slice(0, 120);
    if (name.length < 2) {
      res.status(400).json({ error: 'O nome do grupo deve ter pelo menos 2 caracteres.' });
      return;
    }

    for (const other of groupsStore.values()) {
      if (other.id !== existing.id && other.name.toLowerCase() === name.toLowerCase()) {
        res.status(409).json({ error: 'Já existe outro grupo com esse nome.' });
        return;
      }
    }

    const updated: PortalUserGroup = {
      ...existing,
      name,
      description:
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 240) || undefined
          : existing.description,
    };
    groupsStore.set(existing.id, updated);
    res.json(updated);
  });

  app.delete('/api/admin/groups/:id', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const existing = groupsStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Grupo não encontrado.' });
      return;
    }

    const members = Array.from(usersStore.values()).filter(
      (u) => u.groupId === existing.id
    );
    if (members.length > 0) {
      res.status(409).json({
        error: `Este grupo possui ${members.length} membro(s). Transfira ou remova os usuários antes de excluir o grupo.`,
      });
      return;
    }

    groupsStore.delete(existing.id);
    res.json({ deleted: true });
  });

  app.post('/api/admin/users', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    if (!isRecord(body)) {
      res.status(400).json({ error: 'Dados inválidos.' });
      return;
    }

    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    const rawName = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const groupId = typeof body.groupId === 'string' ? body.groupId.trim() : '';
    const accessLevel: PortalAccessLevel =
      body.accessLevel === 'chefe' ||
      body.accessLevel === 'apoio_master' ||
      body.accessLevel === 'padrao'
        ? body.accessLevel
        : 'padrao';
    const masterView =
      accessLevel === 'chefe' || accessLevel === 'apoio_master'
        ? true
        : Boolean(body.masterView);
    const managerId =
      typeof body.managerId === 'string' && body.managerId.trim()
        ? body.managerId.trim()
        : undefined;
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const requiresPasswordSetup =
      typeof body.requiresPasswordSetup === 'boolean'
        ? body.requiresPasswordSetup
        : true;
    const useDefaultInitialPassword = Boolean(body.useDefaultInitialPassword);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail corporativo válido.' });
      return;
    }

    if (findUserByEmail(email)) {
      res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
      return;
    }

    if (!groupsStore.has(groupId)) {
      res.status(400).json({ error: 'Selecione um grupo válido.' });
      return;
    }

    if (!useDefaultInitialPassword && (password.length < 4 || password.length > 128)) {
      res.status(400).json({
        error: 'A senha deve ter entre 4 e 128 caracteres.',
      });
      return;
    }

    const id = slugifyId(
      'usr',
      email.split('@')[0],
      (candidate) => usersStore.has(candidate)
    );

    const newUser: StoredPortalUser = {
      id,
      email,
      name: rawName || deriveNameFromEmail(email),
      groupId,
      accessLevel,
      masterView,
      managerId: accessLevel === 'chefe' ? undefined : managerId,
      requiresPasswordSetup,
      usesDefaultInitialPassword: useDefaultInitialPassword,
      createdAtIso: new Date().toISOString(),
    };

    if (!useDefaultInitialPassword && password) {
      const { salt, hash } = hashScrypt(password);
      newUser.passwordSalt = salt;
      newUser.passwordHash = hash;
      newUser.encryptedPassword = encryptSecretForKeyUser(password);
    }

    usersStore.set(id, newUser);
    res.status(201).json(toAdminUserRecord(newUser));
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const existing = usersStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const body = req.body as unknown;
    if (!isRecord(body)) {
      res.status(400).json({ error: 'Dados inválidos.' });
      return;
    }

    if (typeof body.email === 'string') {
      const nextEmail = normalizeEmail(body.email);
      if (!isValidEmail(nextEmail)) {
        res.status(400).json({ error: 'E-mail corporativo inválido.' });
        return;
      }
      const duplicate = findUserByEmail(nextEmail);
      if (duplicate && duplicate.id !== existing.id) {
        res.status(409).json({ error: 'Outro usuário já utiliza este e-mail.' });
        return;
      }
      existing.email = nextEmail;
    }

    if (typeof body.name === 'string' && body.name.trim()) {
      existing.name = body.name.trim().slice(0, 120);
    }

    if (typeof body.groupId === 'string') {
      if (!groupsStore.has(body.groupId)) {
        res.status(400).json({ error: 'Grupo selecionado é inválido.' });
        return;
      }
      existing.groupId = body.groupId;
    }

    if (
      body.accessLevel === 'chefe' ||
      body.accessLevel === 'apoio_master' ||
      body.accessLevel === 'padrao'
    ) {
      existing.accessLevel = body.accessLevel;
      if (body.accessLevel === 'chefe' || body.accessLevel === 'apoio_master') {
        existing.masterView = true;
      } else if (typeof body.masterView === 'boolean') {
        existing.masterView = body.masterView;
      } else {
        existing.masterView = false;
      }
      if (body.accessLevel === 'chefe') {
        existing.managerId = undefined;
      }
    } else if (typeof body.masterView === 'boolean') {
      existing.masterView =
        existing.accessLevel === 'chefe' || existing.accessLevel === 'apoio_master'
          ? true
          : body.masterView;
    }

    if ('managerId' in body) {
      existing.managerId =
        existing.accessLevel !== 'chefe' &&
        typeof body.managerId === 'string' &&
        body.managerId.trim() &&
        body.managerId !== existing.id
          ? body.managerId.trim()
          : undefined;
    }

    if (typeof body.requiresPasswordSetup === 'boolean') {
      existing.requiresPasswordSetup = body.requiresPasswordSetup;
    }

    if (body.resetToDefaultInitial === true) {
      existing.passwordHash = undefined;
      existing.passwordSalt = undefined;
      existing.encryptedPassword = undefined;
      existing.usesDefaultInitialPassword = true;
      existing.requiresPasswordSetup = true;
    } else if (typeof body.password === 'string' && body.password.trim()) {
      const nextPass = body.password.trim();
      if (nextPass.length < 4 || nextPass.length > 128) {
        res.status(400).json({ error: 'A senha deve ter entre 4 e 128 caracteres.' });
        return;
      }
      const { salt, hash } = hashScrypt(nextPass);
      existing.passwordSalt = salt;
      existing.passwordHash = hash;
      existing.encryptedPassword = encryptSecretForKeyUser(nextPass);
      existing.usesDefaultInitialPassword = false;
    }

    usersStore.set(existing.id, existing);
    res.json(toAdminUserRecord(existing));
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = req.params.id;
    if (!usersStore.has(id)) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    usersStore.delete(id);
    for (const user of usersStore.values()) {
      if (user.managerId === id) {
        user.managerId = undefined;
        usersStore.set(user.id, user);
      }
    }
    res.json({ deleted: true });
  });

  app.post('/api/admin/role-passwords', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    if (!isRecord(body)) {
      res.status(400).json({ error: 'Requisição inválida.' });
      return;
    }

    if (body.reset === true) {
      rolePasscodeOverrides.clear();
      res.json({ hasCustomRolePasscodes: false });
      return;
    }

    const role = body.role;
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
    const areaMap: Record<string, RoleArea> = {
      ponto_focal: 'ponto-focal',
      desenvolvedor: 'developer',
      admin: 'settings',
    };
    const targetArea = typeof role === 'string' ? areaMap[role] : undefined;

    if (!targetArea) {
      res.status(400).json({ error: 'Perfil de acesso inválido.' });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ error: 'A nova senha deve ter pelo menos 4 caracteres.' });
      return;
    }

    for (const [otherRole, otherArea] of Object.entries(areaMap)) {
      if (otherRole === role) continue;
      if (otherArea !== 'ponto-focal' && verifyRolePasscode(otherArea, newPassword)) {
        res.status(409).json({
          error: 'Esta senha já está em uso por outro perfil. Escolha uma senha diferente.',
        });
        return;
      }
    }

    rolePasscodeOverrides.set(targetArea, hashScrypt(newPassword));
    res.json({ hasCustomRolePasscodes: true });
  });

  // --- Logs Routes ---

  app.get('/api/logs', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const logs = Array.from(logsStore.values()).sort((a, b) => {
      const tsDiff = Date.parse(b.timestampIso) - Date.parse(a.timestampIso);
      if (tsDiff !== 0) return tsDiff;
      return b.logId - a.logId;
    });

    if (req.query.format === 'table') {
      res.json(logs.map(toTableRow));
      return;
    }

    res.json(logs);
  });

  app.post('/api/logs', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as unknown;
    if (!isRecord(body) || !Array.isArray(body.logs)) {
      res.status(400).json({ error: 'Envie uma lista de Logs.' });
      return;
    }
    if (body.logs.length > MAX_LOGS_PER_REQUEST) {
      res.status(413).json({ error: 'Limite de 100 registros por chamada.' });
      return;
    }
    if (!body.logs.every(isLogEntry)) {
      res.status(400).json({ error: 'Um ou mais registros de Log são inválidos.' });
      return;
    }

    for (const log of body.logs) {
      logsStore.set(log.id, log);
    }

    res.json({ stored: body.logs.length });
  });

  app.delete('/api/logs/:id', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const existed = logsStore.delete(req.params.id);
    res.json({ deleted: existed });
  });

  app.delete('/api/logs/activity/:activityId', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const activityId = Number(req.params.activityId);
    let removed = 0;
    for (const [id, entry] of logsStore.entries()) {
      if (entry.activityId === activityId) {
        logsStore.delete(id);
        removed += 1;
      }
    }
    res.json({ removed });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal de Demandas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

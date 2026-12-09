import {
  PortalAccessLevel,
  PortalAdminUserRecord,
  PortalUserGroup,
  PortalUserSummary,
} from '../types/portal';

export type PortalAuthRole = 'ponto_focal' | 'desenvolvedor' | 'admin';

export interface EmailLookupResult {
  registered: boolean;
  requiresPasswordSetup?: boolean;
  name?: string;
}

export interface FocalAuthSession {
  token: string;
  role: 'ponto_focal';
  user: PortalUserSummary;
  groupMemberEmails: string[];
}

export interface RoleAuthSession {
  token: string;
  role: 'desenvolvedor' | 'admin';
}

export interface AdminDirectoryPayload {
  groups: PortalUserGroup[];
  users: PortalAdminUserRecord[];
  hasCustomRolePasscodes: boolean;
}

async function parseJsonOrThrow<T>(response: Response, fallbackMsg: string): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errMsg =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as {error?: unknown}).error === 'string'
        ? (payload as {error: string}).error
        : fallbackMsg;
    throw new Error(errMsg);
  }

  return payload as T;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function lookupPortalEmail(email: string): Promise<EmailLookupResult> {
  const response = await fetch('/api/auth/lookup-email', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({email}),
  });
  return parseJsonOrThrow<EmailLookupResult>(
    response,
    'Não foi possível verificar o e-mail.'
  );
}

export async function loginWithFocalEmail(payload: {
  email: string;
  password: string;
  newPassword?: string;
}): Promise<FocalAuthSession> {
  const response = await fetch('/api/auth/focal-login', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<FocalAuthSession>(
    response,
    'Não foi possível validar o acesso.'
  );
}

export async function loginWithRolePassword(
  password: string
): Promise<RoleAuthSession> {
  const response = await fetch('/api/auth/role-login', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({password}),
  });
  return parseJsonOrThrow<RoleAuthSession>(
    response,
    'Senha incorreta. Verifique e tente novamente.'
  );
}

export async function verifyKeyUserAccess(
  password: string
): Promise<RoleAuthSession> {
  const response = await fetch('/api/auth/verify-keyuser', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({password}),
  });
  return parseJsonOrThrow<RoleAuthSession>(
    response,
    'Acesso negado. A senha informada não tem permissão para Configurações.'
  );
}

export async function verifyDeletePasswordWithServer(
  token: string | null,
  password: string
): Promise<boolean> {
  if (!token) return false;
  const response = await fetch('/api/auth/verify-delete', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({password}),
  });
  if (!response.ok) return false;
  const data = (await response.json()) as {authorized?: boolean};
  return Boolean(data.authorized);
}

export async function fetchCurrentSession(token: string): Promise<{
  role: PortalAuthRole;
  user?: PortalUserSummary;
  groupMemberEmails?: string[];
}> {
  const response = await fetch('/api/auth/session', {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonOrThrow(response, 'Sessão expirada.');
}

// --- KeyUser Admin Directory APIs ---

export async function fetchAdminDirectory(
  token: string
): Promise<AdminDirectoryPayload> {
  const response = await fetch('/api/admin/access-directory', {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonOrThrow<AdminDirectoryPayload>(
    response,
    'Não foi possível carregar o diretório de usuários.'
  );
}

export async function createAdminGroup(
  token: string,
  payload: {name: string; description?: string; accessEnabled?: boolean}
): Promise<PortalUserGroup> {
  const response = await fetch('/api/admin/groups', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<PortalUserGroup>(
    response,
    'Não foi possível criar o grupo.'
  );
}

export async function updateAdminGroup(
  token: string,
  groupId: string,
  payload: {name: string; description?: string; accessEnabled?: boolean}
): Promise<PortalUserGroup> {
  const response = await fetch(`/api/admin/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<PortalUserGroup>(
    response,
    'Não foi possível atualizar o grupo.'
  );
}

export async function deleteAdminGroup(
  token: string,
  groupId: string
): Promise<void> {
  const response = await fetch(`/api/admin/groups/${encodeURIComponent(groupId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonOrThrow(response, 'Não foi possível excluir o grupo.');
}

export async function createAdminUser(
  token: string,
  payload: {
    email: string;
    name?: string;
    groupId: string;
    accessLevel: PortalAccessLevel;
    masterView: boolean;
    accessEnabled?: boolean;
    managerId?: string;
    password?: string;
    useDefaultInitialPassword?: boolean;
    requiresPasswordSetup: boolean;
  }
): Promise<PortalAdminUserRecord> {
  const response = await fetch('/api/admin/users', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<PortalAdminUserRecord>(
    response,
    'Não foi possível cadastrar o usuário.'
  );
}

export async function updateAdminUser(
  token: string,
  userId: string,
  payload: {
    email?: string;
    name?: string;
    groupId?: string;
    accessLevel?: PortalAccessLevel;
    masterView?: boolean;
    accessEnabled?: boolean;
    managerId?: string | null;
    password?: string;
    requiresPasswordSetup?: boolean;
    resetToDefaultInitial?: boolean;
  }
): Promise<PortalAdminUserRecord> {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<PortalAdminUserRecord>(
    response,
    'Não foi possível atualizar o usuário.'
  );
}

export async function deleteAdminUser(
  token: string,
  userId: string
): Promise<void> {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonOrThrow(response, 'Não foi possível remover o usuário.');
}

export async function updatePortalRolePassword(
  token: string,
  role: PortalAuthRole,
  newPassword: string
): Promise<{hasCustomRolePasscodes: boolean}> {
  const response = await fetch('/api/admin/role-passwords', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({role, newPassword}),
  });
  return parseJsonOrThrow<{hasCustomRolePasscodes: boolean}>(
    response,
    'Não foi possível atualizar a senha.'
  );
}

export async function resetPortalPasswordsToDefault(
  token: string
): Promise<{hasCustomRolePasscodes: boolean}> {
  const response = await fetch('/api/admin/role-passwords', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({reset: true}),
  });
  return parseJsonOrThrow<{hasCustomRolePasscodes: boolean}>(
    response,
    'Não foi possível restaurar as senhas padrão.'
  );
}

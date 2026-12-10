import {DemandLogEntry} from '../types/portal';

const LOGS_API = '/api/logs';
const MAX_LOGS_PER_REQUEST = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDemandLogEntry(value: unknown): value is DemandLogEntry {
  if (!isRecord(value)) return false;

  const stringFields = [
    'id', 'acao', 'status', 'data', 'timestampIso', 'categoria', 'tipo',
    'titulo', 'pontoFocal', 'detalhes', 'observacoes', 'prioridade',
    'responsavelId', 'responsavelNome',
  ];

  return stringFields.every((field) => typeof value[field] === 'string') &&
    Number.isSafeInteger(value.activityId) &&
    Number.isSafeInteger(value.logId) &&
    typeof value.diasPrevistos === 'number' &&
    Number.isFinite(value.diasPrevistos) && (value.motivoCorrecao === undefined || typeof value.motivoCorrecao === 'string');
}

export async function fetchCloudLogs(authToken: string): Promise<DemandLogEntry[]> {
  if (!authToken) throw new Error('Sua sessão expirou. Entre novamente para sincronizar os Logs.');
  const response = await fetch(LOGS_API, {
    headers: {Accept: 'application/json', Authorization: `Bearer ${authToken}`},
  });
  if (!response.ok) {
    throw new Error('Falha ao carregar os Logs da nuvem.');
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || !payload.every(isDemandLogEntry)) {
    throw new Error('Resposta inválida ao carregar os Logs.');
  }
  return payload;
}

export async function storeCloudLogs(logs: DemandLogEntry[], authToken: string): Promise<void> {
  if (!authToken) throw new Error('Sua sessão expirou. Entre novamente para sincronizar os Logs.');
  for (let offset = 0; offset < logs.length; offset += MAX_LOGS_PER_REQUEST) {
    const batch = logs.slice(offset, offset + MAX_LOGS_PER_REQUEST);
    const response = await fetch(LOGS_API, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json', Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({logs: batch}),
    });
    if (!response.ok) {
      throw new Error('Falha ao salvar os Logs na nuvem.');
    }
  }
}

export async function deleteCloudLog(
  logId: string,
  authToken: string | null
): Promise<void> {
  if (!authToken) {
    throw new Error('Sua sessão expirou. Entre novamente para excluir o Log.');
  }

  const response = await fetch(LOGS_API, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({id: logId}),
  });

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : 'Falha ao excluir o Log do banco de dados.';
    throw new Error(message);
  }
}

export async function deleteCloudLogsByActivity(activityId: number, authToken: string | null): Promise<void> {
  if (!authToken) return;
  try {
    await fetch(`${LOGS_API}/activity/${encodeURIComponent(String(activityId))}`, {
      method: 'DELETE',
      headers: {Accept: 'application/json', Authorization: `Bearer ${authToken}`},
    });
  } catch {
    // Best-effort sync when backend supports deletion
  }
}

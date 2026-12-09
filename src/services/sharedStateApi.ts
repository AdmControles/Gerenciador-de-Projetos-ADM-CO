import {
  BusinessArea,
  DemandItem,
  Developer,
  PriorityChangeRequest,
} from '../types/portal';

export type SharedCollection = 'demands' | 'areas' | 'developers' | 'priorityRequests';
export type SharedRecord = DemandItem | BusinessArea | Developer | PriorityChangeRequest;
export type SharedRecords = Record<SharedCollection, SharedRecord[]>;

export interface SharedAppState extends SharedRecords {
  deletedIds: Record<SharedCollection, string[]>;
}

const SHARED_STATE_API = '/api/shared-state';
const MAX_RECORDS_PER_REQUEST = 25;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSharedRecord(value: unknown): value is SharedRecord {
  return isRecord(value) && typeof value.id === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

async function parseResponse(response: Response, fallback: string): Promise<unknown> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(fallback);
  }
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : fallback;
    throw new Error(message);
  }
  return payload;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + token,
  };
}

export async function fetchSharedState(token: string): Promise<SharedAppState> {
  const response = await fetch(SHARED_STATE_API, {headers: authHeaders(token)});
  const payload = await parseResponse(response, 'Não foi possível carregar os dados compartilhados.');
  if (!isRecord(payload)) throw new Error('Resposta inválida ao carregar os dados compartilhados.');

  const collections: SharedCollection[] = ['demands', 'areas', 'developers', 'priorityRequests'];
  const state: SharedAppState = {
    demands: [],
    areas: [],
    developers: [],
    priorityRequests: [],
    deletedIds: {demands: [], areas: [], developers: [], priorityRequests: []},
  };
  for (const collection of collections) {
    const records = payload[collection];
    if (!Array.isArray(records) || !records.every(isSharedRecord)) {
      throw new Error('Resposta inválida ao carregar os dados compartilhados.');
    }
    state[collection] = records;
  }

  const deletedIds = payload.deletedIds;
  if (!isRecord(deletedIds)) throw new Error('Resposta inválida ao carregar as exclusões compartilhadas.');
  for (const collection of collections) {
    const ids = deletedIds[collection];
    if (!isStringArray(ids)) throw new Error('Resposta inválida ao carregar as exclusões compartilhadas.');
    state.deletedIds[collection] = ids;
  }
  return state;
}

async function saveBatch(
  token: string,
  collection: SharedCollection,
  mode: 'bootstrap' | 'sync',
  records: SharedRecord[],
  deletedIds: string[] = []
): Promise<void> {
  const response = await fetch(SHARED_STATE_API, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({mode, collection, records, deletedIds}),
  });
  await parseResponse(response, 'Não foi possível salvar os dados compartilhados.');
}

export async function bootstrapSharedState(
  token: string,
  records: SharedRecords
): Promise<void> {
  const collections: SharedCollection[] = ['demands', 'areas', 'developers', 'priorityRequests'];
  for (const collection of collections) {
    const items = records[collection];
    for (let offset = 0; offset < items.length; offset += MAX_RECORDS_PER_REQUEST) {
      await saveBatch(token, collection, 'bootstrap', items.slice(offset, offset + MAX_RECORDS_PER_REQUEST));
    }
  }
}

export async function syncSharedState(
  token: string,
  records: SharedRecords,
  deletedIds: Record<SharedCollection, string[]>
): Promise<void> {
  const collections: SharedCollection[] = ['demands', 'areas', 'developers', 'priorityRequests'];
  for (const collection of collections) {
    const items = records[collection];
    const deletions = deletedIds[collection];
    const batchCount = Math.max(
      Math.ceil(items.length / MAX_RECORDS_PER_REQUEST),
      Math.ceil(deletions.length / MAX_RECORDS_PER_REQUEST)
    );
    for (let batch = 0; batch < batchCount; batch += 1) {
      await saveBatch(
        token,
        collection,
        'sync',
        items.slice(batch * MAX_RECORDS_PER_REQUEST, (batch + 1) * MAX_RECORDS_PER_REQUEST),
        deletions.slice(batch * MAX_RECORDS_PER_REQUEST, (batch + 1) * MAX_RECORDS_PER_REQUEST)
      );
    }
  }
}

import {useEffect, useRef, useState} from 'react';
import type {Dispatch, SetStateAction} from 'react'; import type {PortalAuthRole} from './accessAuth';
import type {
  BusinessArea,
  DemandItem,
  Developer,

  PortalUserSummary,
  PriorityChangeRequest,
} from '../types/portal';
import {
  fetchSharedState,
  bootstrapSharedState,
  syncSharedState,
  SharedAppState,
  SharedCollection,
  SharedRecord,
  SharedRecords,
} from './sharedStateApi';
import {
  saveBusinessAreas,
  saveDemands,
  saveDevelopers,
  savePriorityRequests,
} from './demandsService';

interface AppRecords {
  demands: DemandItem[];
  areas: BusinessArea[];
  developers: Developer[];
  priorityRequests: PriorityChangeRequest[];
}

interface SharedStateSyncOptions extends AppRecords {
  authRole: PortalAuthRole | null;
  authToken: string | null;
  focalUser: PortalUserSummary | null;
  groupMemberEmails: string[];
  setDemands: Dispatch<SetStateAction<DemandItem[]>>;
  setAreas: Dispatch<SetStateAction<BusinessArea[]>>;
  setDevelopers: Dispatch<SetStateAction<Developer[]>>;
  setPriorityRequests: Dispatch<SetStateAction<PriorityChangeRequest[]>>;
}

const COLLECTIONS: SharedCollection[] = ['demands', 'areas', 'developers', 'priorityRequests'];

function asSharedRecords(records: AppRecords): SharedRecords {
  return {
    demands: records.demands,
    areas: records.areas,
    developers: records.developers,
    priorityRequests: records.priorityRequests,
  };
}

function focalEmails(user: PortalUserSummary | null, groupEmails: string[]): Set<string> {
  const emails = user ? [...groupEmails, user.email] : groupEmails;
  return new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
}

function demandIsVisible(demand: DemandItem, emails: Set<string>): boolean {
  return [demand.createdByEmail, demand.solicitanteEmail].some(
    (email) => typeof email === 'string' && emails.has(email.trim().toLowerCase())
  );
}

function focalRecords(records: AppRecords, emails: Set<string>): SharedRecords {
  const demands = records.demands.filter((demand) => demandIsVisible(demand, emails));
  const demandIds = new Set(demands.map((demand) => demand.id));
  return {
    demands,
    areas: [],
    developers: [],
    priorityRequests: records.priorityRequests.filter((request) =>
      (typeof request.createdByEmail === 'string' && emails.has(request.createdByEmail.trim().toLowerCase())) ||
      request.items.some((item) => demandIds.has(item.demandId))
    ),
  };
}

function mergeCollection(
  local: SharedRecord[],
  remote: SharedRecord[],
  deletedIds: string[]
): SharedRecord[] {
  const merged = new Map<string, SharedRecord>();
  for (const record of local) merged.set(record.id, record);
  for (const record of remote) merged.set(record.id, record);
  for (const id of deletedIds) merged.delete(id);
  return Array.from(merged.values());
}

function mergeInitialState(local: SharedRecords, remote: SharedAppState): SharedRecords {
  return {
    demands: mergeCollection(local.demands, remote.demands, remote.deletedIds.demands) as DemandItem[],
    areas: mergeCollection(local.areas, remote.areas, remote.deletedIds.areas) as BusinessArea[],
    developers: mergeCollection(local.developers, remote.developers, remote.deletedIds.developers) as Developer[],
    priorityRequests: mergeCollection(local.priorityRequests, remote.priorityRequests, remote.deletedIds.priorityRequests) as PriorityChangeRequest[],
  };
}

function recordMap(records: SharedRecord[]): Map<string, SharedRecord> { const result = new Map<string, SharedRecord>(); for (const record of records) result.set(record.id, record); return result; } function sameRecord(left: SharedRecord | undefined, right: SharedRecord | undefined): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function mergeRemoteChanges(
  local: SharedRecords,
  previous: SharedAppState,
  remote: SharedAppState
): SharedRecords {
  const merge = (collection: SharedCollection): SharedRecord[] => {
    const localById = recordMap(local[collection]);
    const previousById = recordMap(previous[collection]);
    const remoteById = recordMap(remote[collection]);
    const ids = new Set([...localById.keys(), ...previousById.keys(), ...remoteById.keys()]);
    const deleted = new Set(remote.deletedIds[collection]);
    const merged: SharedRecord[] = [];

    for (const id of ids) {
      const localRecord = localById.get(id);
      const previousRecord = previousById.get(id);
      const localChanged = !sameRecord(localRecord, previousRecord);
      if (localChanged) {
        if (localRecord) merged.push(localRecord);
        continue;
      }
      if (deleted.has(id)) continue;
      const remoteRecord = remoteById.get(id);
      if (remoteRecord) merged.push(remoteRecord);
      else if (localRecord && !previousRecord) merged.push(localRecord);
    }
    return merged;
  };

  return {
    demands: merge('demands') as DemandItem[],
    areas: merge('areas') as BusinessArea[],
    developers: merge('developers') as Developer[],
    priorityRequests: merge('priorityRequests') as PriorityChangeRequest[],
  };
}

function emptySharedRecords(): SharedRecords {
  return {demands: [], areas: [], developers: [], priorityRequests: []};
}

function sameRecordList(left: SharedRecord[], right: SharedRecord[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function useSharedStateSync(options: SharedStateSyncOptions): string | null {
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const recordsRef = useRef<AppRecords>({
    demands: options.demands,
    areas: options.areas,
    developers: options.developers,
    priorityRequests: options.priorityRequests,
  });
  recordsRef.current = {
    demands: options.demands,
    areas: options.areas,
    developers: options.developers,
    priorityRequests: options.priorityRequests,
  };
  const snapshotRef = useRef<SharedAppState | null>(null);
  const syncRef = useRef<() => void>(() => undefined);

  const applyRecords = (records: SharedRecords) => {
    const current = asSharedRecords(recordsRef.current);
    if (!sameRecordList(current.demands, records.demands)) {
      optionsRef.current.setDemands(saveDemands(records.demands as DemandItem[]));
    }
    if (!sameRecordList(current.areas, records.areas)) {
      optionsRef.current.setAreas(saveBusinessAreas(records.areas as BusinessArea[]));
    }
    if (!sameRecordList(current.developers, records.developers)) {
      optionsRef.current.setDevelopers(saveDevelopers(records.developers as Developer[]));
    }
    if (!sameRecordList(current.priorityRequests, records.priorityRequests)) {
      optionsRef.current.setPriorityRequests(savePriorityRequests(records.priorityRequests as PriorityChangeRequest[]));
    }
  };

  useEffect(() => {
    const {authRole, authToken} = optionsRef.current;
    if (!authRole || !authToken) {
      snapshotRef.current = null;
      setReady(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setReady(false);
    setError(null);

    const initialize = async () => {
      try {
        const roleOptions = optionsRef.current;
        const local = authRole === 'ponto_focal'
          ? focalRecords(recordsRef.current, focalEmails(roleOptions.focalUser, roleOptions.groupMemberEmails))
          : asSharedRecords(recordsRef.current);
        await bootstrapSharedState(authToken, local);
        const remote = await fetchSharedState(authToken);
        if (cancelled) return;

        const latest = recordsRef.current;
        const scopedLatest = authRole === 'ponto_focal'
          ? focalRecords(latest, focalEmails(optionsRef.current.focalUser, optionsRef.current.groupMemberEmails))
          : asSharedRecords(latest);
        const merged = mergeInitialState(scopedLatest, remote);
        snapshotRef.current = remote;
        applyRecords(merged);
        setError(null);
        setReady(true);
      } catch (syncError) {
        if (!cancelled) {
          setError(syncError instanceof Error ? syncError.message : 'Não foi possível sincronizar os dados compartilhados.');
        }
      }
    };

    void initialize();
    return () => {
      cancelled = true;
      setReady(false);
    };
  }, [options.authRole, options.authToken]);

  useEffect(() => {
    const {authRole, authToken} = optionsRef.current;
    if (!ready || !authRole || !authToken) return;
    let cancelled = false;
    let running = false;
    let rerun = false;

    const runSync = async () => {
      if (running) {
        rerun = true;
        return;
      }
      running = true;
      try {
        do {
          rerun = false;
          const previous = snapshotRef.current;
          if (!previous) break;
          const currentOptions = optionsRef.current;
          const current = asSharedRecords(recordsRef.current);
          const visible = currentOptions.authRole === 'ponto_focal'
            ? focalRecords(recordsRef.current, focalEmails(currentOptions.focalUser, currentOptions.groupMemberEmails))
            : current;
          const changed = emptySharedRecords();
          const deletedIds: Record<SharedCollection, string[]> = {
            demands: [], areas: [], developers: [], priorityRequests: [],
          };

          for (const collection of COLLECTIONS) {
            if (currentOptions.authRole === 'ponto_focal' && collection !== 'demands' && collection !== 'priorityRequests') continue;
            const baselineById = recordMap(previous[collection]);
            const localRecords = visible[collection];
            const localById = recordMap(localRecords);
            changed[collection] = localRecords.filter((record) => {
              const baseline = baselineById.get(record.id);
              if (currentOptions.authRole === 'ponto_focal' && baseline) return false;
              return !sameRecord(record, baseline);
            });
            if (currentOptions.authRole !== 'ponto_focal') {
              deletedIds[collection] = previous[collection]
                .filter((record) => !localById.has(record.id))
                .map((record) => record.id);
            }
          }

          const hasChanges = COLLECTIONS.some((collection) =>
            changed[collection].length > 0 || deletedIds[collection].length > 0
          );
          if (hasChanges) await syncSharedState(authToken, changed, deletedIds);
          const remote = await fetchSharedState(authToken);
          if (cancelled) break;

          const latest = asSharedRecords(recordsRef.current);
          const merged = mergeRemoteChanges(latest, previous, remote);
          snapshotRef.current = remote;
          applyRecords(merged);
          setError(null);
        } while (rerun && !cancelled);
      } catch (syncError) {
        if (!cancelled) {
          setError(syncError instanceof Error ? syncError.message : 'Não foi possível sincronizar os dados compartilhados.');
        }
      } finally {
        running = false;
      }
    };

    syncRef.current = () => { void runSync(); };
    const interval = window.setInterval(() => { void runSync(); }, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      syncRef.current = () => undefined;
    };
  }, [ready, options.authRole, options.authToken]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => syncRef.current(), 250);
    return () => window.clearTimeout(timer);
  }, [ready, options.demands, options.areas, options.developers, options.priorityRequests]);

  return error;
}

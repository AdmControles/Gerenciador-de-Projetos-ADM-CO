import {
  AttachmentMeta,
  BusinessArea,
  DemandItem,
  DemandKind,
  DemandLogEntry,
  DemandStatus,
  Developer,
  DeveloperId,
  ImprovementMaintenanceFormDetails,
  NewIndicatorFormDetails,
  PriorityAdjustmentItem,
  PriorityChangeRequest,
} from '../types/portal';
import {
  DEVELOPERS_HIERARCHY,
  INITIAL_BUSINESS_AREAS,
  INITIAL_DEMANDS,
  INITIAL_LOGS,
} from '../data/initialData';

const STORAGE_KEYS = {
  DEMANDS: 'portal_bi_demands_v5_clean',
  AREAS: 'portal_bi_areas_v5_clean',
  PRIORITY_REQUESTS: 'portal_bi_priority_requests_v5_clean',
  LOGS: 'portal_bi_logs_v5_clean',
  DEVELOPERS: 'portal_bi_developers_v5_clean',
};

export interface CreateDemandPayload {
  tipo: DemandKind;
  motivoCorrecao: string;
  solicitante: string;
  solicitanteEmail: string;
  createdByEmail?: string;
  createdByName?: string;
  pontoFocal: string;
  gestorAprovador: string;
  areaId: string;
  responsavelId: DeveloperId;
  categoria: string;
  titulo: string;
  isExistingPanel: boolean;
  anexos: AttachmentMeta[];
  novoIndicadorDetails?: NewIndicatorFormDetails;
  melhoriaManutencaoDetails?: ImprovementMaintenanceFormDetails;
}

export interface CreateBatchPriorityRequestPayload {
  responsavelId: DeveloperId;
  responsavelNome: string;
  solicitadoPor: string;
  createdByEmail?: string;
  justificativa: string;
  printName: string;
  printDataUrl: string;
  items: PriorityAdjustmentItem[];
}

export function formatPtBrDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function formatLogTimestamp(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const shortYear = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${shortYear} ${hours}:${mins}`;
}

export function formatPriorityCode(priority: number): string {
  const safe = Number.isFinite(priority) ? Math.max(0, Math.floor(priority)) : 0;
  return `P${String(safe).padStart(2, '0')}`;
}

export function normalizePriorityLabel(text: string): string {
  return text.replace(/\bP(\d)\b/g, (_, digit) => `P0${digit}`);
}

/**
 * Calcula dias e horas úteis (segunda a sexta, exceto sábado e domingo) entre duas datas ISO.
 */
export function calculateBusinessDuration(
  startIso?: string,
  endIso?: string
): string {
  if (!startIso || !endIso) return '';
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  if (end.getTime() <= start.getTime()) return '0d 0h';

  let businessMs = 0;
  let cursor = new Date(start.getTime());

  while (cursor.getTime() < end.getTime()) {
    const nextMidnight = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 1,
      0,
      0,
      0,
      0
    );
    const segmentEnd =
      nextMidnight.getTime() < end.getTime() ? nextMidnight : end;
    const dayOfWeek = cursor.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      businessMs += segmentEnd.getTime() - cursor.getTime();
    }
    cursor = nextMidnight;
  }

  const totalMinutes = Math.floor(businessMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;

  if (days === 0 && hours === 0) {
    return `0d 0h ${mins}min`;
  }
  return `${days}d ${hours}h`;
}

export function getActionForStatus(status: DemandStatus): string {
  switch (status) {
    case 'Não Iniciado':
      return 'Reabrir';
    case 'Em Desenvolvimento':
      return 'Iniciar / Retomar';
    case 'Pausado':
      return 'Pausar';
    case 'Bloqueado TI':
      return 'Bloquear TI';
    case 'Bloqueado ADM':
      return 'Bloquear ADM';
    case 'Em Validação':
      return 'Validar';
    case 'Concluído':
      return 'Concluir';
    case 'Cancelado':
      return 'Cancelar';
  }
}

function getDemandDetailsText(demand: DemandItem): string {
  if (demand.novoIndicadorDetails?.regrasCalculoMetricas) {
    return demand.novoIndicadorDetails.regrasCalculoMetricas;
  }
  if (demand.melhoriaManutencaoDetails?.descricaoDetalhada) {
    return demand.melhoriaManutencaoDetails.descricaoDetalhada;
  }
  if (demand.motivoCorrecao && demand.motivoCorrecao !== '-') {
    return demand.motivoCorrecao;
  }
  return `${demand.tipo} - ${demand.titulo}`;
}

export function loadDevelopers(): Developer[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVELOPERS);
    if (!raw) {
      localStorage.setItem(
        STORAGE_KEYS.DEVELOPERS,
        JSON.stringify(DEVELOPERS_HIERARCHY)
      );
      return [...DEVELOPERS_HIERARCHY];
    }
    const parsed = JSON.parse(raw) as Developer[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.sort((a, b) => a.hierarchyOrder - b.hierarchyOrder)
      : [...DEVELOPERS_HIERARCHY];
  } catch {
    return [...DEVELOPERS_HIERARCHY];
  }
}

export function saveDevelopers(developers: Developer[]): Developer[] {
  const sorted = [...developers].sort(
    (a, b) => a.hierarchyOrder - b.hierarchyOrder
  );
  localStorage.setItem(STORAGE_KEYS.DEVELOPERS, JSON.stringify(sorted));
  return sorted;
}

export function getDevelopers(): Developer[] {
  return loadDevelopers();
}

export function getDeveloperById(
  id: DeveloperId,
  developersList?: Developer[]
): Developer {
  const list = developersList || loadDevelopers();
  return list.find((d) => d.id === id) || list[0] || DEVELOPERS_HIERARCHY[0];
}

export function addDeveloper(
  currentDevelopers: Developer[],
  payload: {name: string; role?: string; email?: string}
): {developers: Developer[]; created: Developer} {
  const cleanName = payload.name.trim();
  const baseSlug = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  let candidateId = baseSlug || `dev-${Date.now()}`;
  let suffix = 2;
  while (currentDevelopers.some((d) => d.id === candidateId)) {
    candidateId = `${baseSlug || 'dev'}-${suffix}`;
    suffix += 1;
  }

  const maxOrder = currentDevelopers.reduce(
    (max, d) => Math.max(max, d.hierarchyOrder || 0),
    0
  );
  const shortName = cleanName.split(/\s+/)[0] || cleanName;
  const emailDefault = `${candidateId.replace(/-/g, '.')}@empresa.com`;

  const created: Developer = {
    id: candidateId,
    name: cleanName,
    shortName,
    hierarchyOrder: maxOrder + 1,
    role: payload.role?.trim() || 'Desenvolvedor BI',
    email: payload.email?.trim() || emailDefault,
  };

  const nextDevelopers = saveDevelopers([...currentDevelopers, created]);
  return {developers: nextDevelopers, created};
}

export function deleteDeveloperPermanently(
  currentDevelopers: Developer[],
  currentDemands: DemandItem[],
  currentAreas: BusinessArea[],
  currentLogs: DemandLogEntry[],
  currentRequests: PriorityChangeRequest[],
  developerId: DeveloperId,
  reassignToDeveloperId?: DeveloperId
): {
  developers: Developer[];
  demands: DemandItem[];
  areas: BusinessArea[];
  logs: DemandLogEntry[];
  requests: PriorityChangeRequest[];
} {
  const remaining = currentDevelopers.filter((d) => d.id !== developerId);
  if (remaining.length === 0) {
    return {
      developers: currentDevelopers,
      demands: currentDemands,
      areas: currentAreas,
      logs: currentLogs,
      requests: currentRequests,
    };
  }

  const savedDevs = saveDevelopers(remaining);
  const fallbackDev =
    (reassignToDeveloperId &&
      savedDevs.find((d) => d.id === reassignToDeveloperId)) ||
    savedDevs[0];

  const nextAreas = saveBusinessAreas(
    currentAreas.map((a) =>
      a.defaultDeveloperId === developerId
        ? {...a, defaultDeveloperId: fallbackDev.id}
        : a
    )
  );

  let nextDemands = currentDemands;
  let nextLogs = currentLogs;

  const affectedDemands = currentDemands.filter(
    (d) => d.responsavelId === developerId
  );

  if (affectedDemands.length > 0) {
    if (reassignToDeveloperId) {
      nextDemands = currentDemands.map((d) =>
        d.responsavelId === developerId
          ? {
              ...d,
              responsavelId: fallbackDev.id,
              responsavelNome: fallbackDev.name,
            }
          : d
      );
      nextDemands = saveDemands(nextDemands);
    } else {
      const removedActivityIds = new Set(
        affectedDemands.map((d) => d.activityId)
      );
      nextDemands = saveDemands(
        currentDemands.filter((d) => d.responsavelId !== developerId)
      );
      nextLogs = saveLogs(
        currentLogs.filter((l) => !removedActivityIds.has(l.activityId))
      );
    }
  }

  const nextRequests = savePriorityRequests(
    currentRequests.filter((r) => r.responsavelId !== developerId)
  );

  return {
    developers: savedDevs,
    demands: nextDemands,
    areas: nextAreas,
    logs: nextLogs,
    requests: nextRequests,
  };
}

export function loadBusinessAreas(): BusinessArea[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AREAS);
    if (!raw) {
      localStorage.setItem(
        STORAGE_KEYS.AREAS,
        JSON.stringify(INITIAL_BUSINESS_AREAS)
      );
      return INITIAL_BUSINESS_AREAS;
    }
    const parsed = JSON.parse(raw) as BusinessArea[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : INITIAL_BUSINESS_AREAS;
  } catch {
    return INITIAL_BUSINESS_AREAS;
  }
}

export function saveBusinessAreas(areas: BusinessArea[]): BusinessArea[] {
  localStorage.setItem(STORAGE_KEYS.AREAS, JSON.stringify(areas));
  return areas;
}

export function isDemandClosed(status: DemandStatus): boolean {
  return status === 'Concluído' || status === 'Cancelado';
}

/**
 * Normalizes priorities per developer for ACTIVE demands:
 * - Multiple active 'Manutenção' items may share priority 0 (P00).
 * - All active non-P0 items are uniquely indexed 1, 2, 3... (P01, P02, P03...) sequentially.
 * - Closed demands ('Concluído' / 'Cancelado') leave the active queue so remaining items reprioritize automatically.
 */
export function normalizePrioritiesByDeveloper(
  demands: DemandItem[]
): DemandItem[] {
  const grouped = new Map<DeveloperId, DemandItem[]>();

  for (const item of demands) {
    const key = item.responsavelId || 'unassigned';
    const list = grouped.get(key) || [];
    list.push(item);
    grouped.set(key, list);
  }

  const normalized: DemandItem[] = [];
  for (const [, list] of grouped.entries()) {
    const activeItems = list.filter((item) => !isDemandClosed(item.status));
    const closedItems = list.filter((item) => isDemandClosed(item.status));

    const p0Items = activeItems.filter(
      (item) => item.tipo === 'Manutenção' && item.prioridade === 0
    );
    const rankedItems = activeItems
      .filter((item) => !(item.tipo === 'Manutenção' && item.prioridade === 0))
      .sort((a, b) => a.prioridade - b.prioridade);

    p0Items.forEach((item) => {
      normalized.push({...item, prioridade: 0});
    });

    rankedItems.forEach((item, index) => {
      normalized.push({
        ...item,
        prioridade: index + 1,
      });
    });

    closedItems.forEach((item) => {
      normalized.push(item);
    });
  }

  return normalized;
}

export function loadDemands(): DemandItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEMANDS);
    if (!raw) {
      const initial = normalizePrioritiesByDeveloper(INITIAL_DEMANDS);
      localStorage.setItem(STORAGE_KEYS.DEMANDS, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as DemandItem[];
    return Array.isArray(parsed)
      ? normalizePrioritiesByDeveloper(parsed)
      : INITIAL_DEMANDS;
  } catch {
    return INITIAL_DEMANDS;
  }
}

export function saveDemands(demands: DemandItem[]): DemandItem[] {
  const normalized = normalizePrioritiesByDeveloper(demands);
  localStorage.setItem(STORAGE_KEYS.DEMANDS, JSON.stringify(normalized));
  return normalized;
}

export function loadLogs(): DemandLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(INITIAL_LOGS));
      return INITIAL_LOGS;
    }
    const parsed = JSON.parse(raw) as DemandLogEntry[];
    if (!Array.isArray(parsed)) return INITIAL_LOGS;
    return parsed.map((entry) => ({
      ...entry,
      prioridade: normalizePriorityLabel(entry.prioridade || ''),
      observacoes: normalizePriorityLabel(entry.observacoes || ''),
    }));
  } catch {
    return INITIAL_LOGS;
  }
}

export function saveLogs(logs: DemandLogEntry[]): DemandLogEntry[] {
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
  return logs;
}

function formatLogTimestampWithSeconds(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    pad(date.getDate()) +
    '/' +
    pad(date.getMonth() + 1) +
    '/' +
    date.getFullYear() +
    ' ' +
    pad(date.getHours()) +
    ':' +
    pad(date.getMinutes()) +
    ':' +
    pad(date.getSeconds())
  );
}

export function getLogStatusGroup(status: DemandStatus): string {
  if (status === 'Não Iniciado') return 'Não Iniciado';
  if (status === 'Concluído') return 'Finalizadas';
  if (status === 'Cancelado') return 'Encerrado';
  return 'Em Andamento';
}

export function getConclusionLogFields(
  status: DemandStatus,
  completionDate: string
): {dataConclusaoRef: string; dataConclusao: string} {
  if (status !== 'Concluído' || !completionDate) {
    return {dataConclusaoRef: '', dataConclusao: ''};
  }

  const [dayText, monthText, yearText] = completionDate.trim().split(' ')[0].split('/');
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText.length === 2 ? '20' + yearText : yearText);
  const timestamp = Date.UTC(year, month - 1, day);
  const date = new Date(timestamp);
  if (
    !Number.isFinite(timestamp) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return {dataConclusaoRef: '', dataConclusao: ''};
  }

  return {
    dataConclusaoRef: String(Math.floor((timestamp - Date.UTC(1899, 11, 30)) / 86400000)),
    dataConclusao: new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date),
  };
}

export function appendLogEntry(
  currentLogs: DemandLogEntry[],
  demand: DemandItem,
  acao: string,
  observacoes = ''
): DemandLogEntry[] {
  if (acao !== 'Cadastrar' && acao !== getActionForStatus(demand.status) && acao !== 'Atualizar motivo de correção') {
    return currentLogs;
  }

  const existingForActivity = currentLogs.filter(
    (l) => l.activityId === demand.activityId
  );
  const maxLogId = existingForActivity.reduce(
    (max, entry) => Math.max(max, entry.logId),
    demand.activityId * 100 - 1
  );
  const nextLogId = maxLogId + 1;
  const now = new Date();
  const motivoAtual =
    demand.motivoCorrecao && demand.motivoCorrecao !== '-'
      ? demand.motivoCorrecao
      : '';

  const conclusionFields = getConclusionLogFields(demand.status, demand.dataConclusao);

  const entry: DemandLogEntry = {
    id: `log-${nextLogId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    activityId: demand.activityId,
    logId: nextLogId,
    acao,
    status: demand.status,
    data: formatLogTimestampWithSeconds(now),
    timestampIso: now.toISOString(),
    categoria: demand.categoria,
    tipo: demand.tipo,
    titulo: demand.titulo,
    pontoFocal: demand.pontoFocal,
    detalhes: getDemandDetailsText(demand),
    observacoes,
    motivo: motivoAtual, motivoCorrecao: acao === 'Atualizar motivo de correção' && demand.tipo === 'Manutenção' ? motivoAtual : undefined,
    diasPrevistos: demand.diasPrevistos,
    prioridade: formatPriorityCode(demand.prioridade),
    responsavelId: demand.responsavelId,
    responsavelNome: demand.responsavelNome,
    dataInicial: '',
    dataCriacao: demand.dataCriacao ? demand.dataCriacao + ' 00:00:00' : '',
    wasValid: 1,
    dezDias: demand.diasPrevistos >= 10 ? 'Sim' : 'Não',
    wasBlock:
      demand.status === 'Bloqueado TI' || demand.status === 'Bloqueado ADM'
        ? 1
        : 0,
    dataRef: formatPtBrDate(now),
    activityIdTxt: String(demand.activityId),
    maxLogId: nextLogId,
    statusAtual: demand.status,
    statusGrupo: getLogStatusGroup(demand.status),
    ordemPrioridade: demand.prioridade,
    dataConclusaoRef: conclusionFields.dataConclusaoRef,
    dataConclusao: demand.status === 'Concluído' ? demand.dataConclusao : '',
    possuiForms: demand.possuiForms ? 'Sim' : 'Não',
  };

  return saveLogs([...currentLogs, entry]);
}

export function getNextActivityId(demands: DemandItem[]): number {
  const maxId = demands.reduce(
    (max, item) => Math.max(max, item.activityId || 6000),
    6000
  );
  return maxId + 1;
}

export function createDemand(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  areas: BusinessArea[],
  payload: CreateDemandPayload
): {demands: DemandItem[]; logs: DemandLogEntry[]; created: DemandItem; initialLogId: number} {
  const dev = getDeveloperById(payload.responsavelId);
  const area = areas.find((a) => a.id === payload.areaId);
  const now = new Date();
  const devActiveNonP0Count = currentDemands.filter(
    (d) =>
      d.responsavelId === payload.responsavelId &&
      !isDemandClosed(d.status) &&
      !(d.tipo === 'Manutenção' && d.prioridade === 0)
  ).length;
  const activityId = getNextActivityId(currentDemands);
  const protocolo = `IND-${now.getFullYear()}-${activityId}`;

  // Regra: Somente correções (Manutenção) iniciam como P00; Novos e Melhorias iniciam em P01..Pn
  const initialPriority =
    payload.tipo === 'Manutenção' ? 0 : devActiveNonP0Count + 1;

  const normalizedCreatedByEmail = (
    payload.createdByEmail ||
    payload.solicitanteEmail ||
    ''
  )
    .trim()
    .toLowerCase();

  const created: DemandItem = {
    id: `dem-${Date.now()}`,
    activityId,
    protocolo,
    tipo: payload.tipo,
    motivoCorrecao: payload.motivoCorrecao.trim() || '-',
    solicitante: payload.solicitante.trim(),
    solicitanteEmail: payload.solicitanteEmail.trim().toLowerCase(),
    createdByEmail: normalizedCreatedByEmail || undefined,
    createdByName: payload.createdByName?.trim() || payload.solicitante.trim(),
    pontoFocal: payload.pontoFocal.trim(),
    gestorAprovador: payload.gestorAprovador.trim(),
    areaId: payload.areaId,
    areaNome: area ? area.name : 'Área Geral',
    responsavelId: dev.id,
    responsavelNome: dev.name,
    categoria: payload.categoria.trim() || 'Geral',
    titulo: payload.titulo.trim(),
    isExistingPanel: payload.isExistingPanel,
    prioridade: initialPriority,
    diasPrevistos: payload.tipo === 'Novo' ? 10 : 5,
    dataCriacao: formatPtBrDate(now),
    createdAtIso: now.toISOString(),
    dataAlteracaoStatus: '',
    statusUpdatedAtIso: '',
    dataConclusao: '',
    status: 'Não Iniciado',
    tempoDecorrido: '',
    possuiForms: true,
    anexos: payload.anexos,
    novoIndicadorDetails: payload.novoIndicadorDetails,
    melhoriaManutencaoDetails: payload.melhoriaManutencaoDetails,
  };

  const updatedDemands = saveDemands([...currentDemands, created]);
  const updatedLogs = appendLogEntry(
    currentLogs,
    created,
    'Cadastrar',
    `Solicitado por ${created.solicitante} · Gestor Aprovador: ${created.gestorAprovador}`
  );
  const initialLogId =
    updatedLogs[updatedLogs.length - 1]?.logId || activityId * 100;

  return {demands: updatedDemands, logs: updatedLogs, created, initialLogId};
}

export function updateDemandStatus(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  demandId: string,
  status: DemandStatus,
  motivoStatus?: string
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  const target = currentDemands.find((d) => d.id === demandId);
  if (!target || target.status === status) {
    return {demands: currentDemands, logs: currentLogs};
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const alterationStamp = formatLogTimestamp(now);
  const businessDuration = calculateBusinessDuration(
    target.createdAtIso,
    nowIso
  );

  const isReopening = isDemandClosed(target.status) && !isDemandClosed(status);
  const activeNonP0Count = currentDemands.filter(
    (d) =>
      d.responsavelId === target.responsavelId &&
      !isDemandClosed(d.status) &&
      !(d.tipo === 'Manutenção' && d.prioridade === 0)
  ).length;

  const updated = currentDemands.map((item) => {
    if (item.id !== demandId) return item;
    const nextPriority = isReopening
      ? item.tipo === 'Manutenção' && item.prioridade === 0
        ? 0
        : activeNonP0Count + 1
      : item.prioridade;

    return {
      ...item,
      status,
      prioridade: nextPriority,
      dataAlteracaoStatus: alterationStamp,
      statusUpdatedAtIso: nowIso,
      tempoDecorrido: businessDuration,
      dataConclusao:
        status === 'Concluído' || status === 'Cancelado'
          ? formatPtBrDate(now)
          : '',
    };
  });

  const savedDemands = saveDemands(updated);
  const updatedItem = savedDemands.find((d) => d.id === demandId)!;
  const trimmedMotivo = motivoStatus?.trim();
  const savedLogs = appendLogEntry(
    currentLogs,
    updatedItem,
    getActionForStatus(status),
    `Status alterado de "${target.status}" para "${status}"${
      trimmedMotivo ? ` · Motivo: ${trimmedMotivo}` : ''
    }`
  );

  return {demands: savedDemands, logs: savedLogs};
}

export function updateDemandCorrectionReason(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  demandId: string,
  motivoCorrecao: string,
  motivoCorrecaoDetalhe: string
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  const target = currentDemands.find((d) => d.id === demandId);
  if (!target) {
    return {demands: currentDemands, logs: currentLogs};
  }

  const cleanOption = motivoCorrecao.trim();
  const cleanDetail = motivoCorrecaoDetalhe.trim();

  const updated = currentDemands.map((item) =>
    item.id === demandId
      ? {
          ...item,
          motivoCorrecao: cleanOption || '-',
          motivoCorrecaoDetalhe: cleanDetail || undefined,
        }
      : item
  );

  const savedDemands = saveDemands(updated);
  const updatedItem = savedDemands.find((d) => d.id === demandId)!;

  const savedLogs = target.tipo === 'Manutenção' && (target.motivoCorrecao !== cleanOption || (target.motivoCorrecaoDetalhe ?? '') !== cleanDetail) ? appendLogEntry(currentLogs, updatedItem, 'Atualizar motivo de correção', 'Motivo de correção: ' + cleanOption + (cleanDetail ? ' · ' + cleanDetail : '')) : currentLogs;
  return {demands: savedDemands, logs: savedLogs};
}

export function updateDemandDeveloper(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  demandId: string,
  newDeveloperId: DeveloperId
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  const target = currentDemands.find((d) => d.id === demandId);
  if (!target || target.responsavelId === newDeveloperId) {
    return {demands: currentDemands, logs: currentLogs};
  }

  const dev = getDeveloperById(newDeveloperId);
  const targetNonP0Count = currentDemands.filter(
    (d) =>
      d.responsavelId === newDeveloperId &&
      !isDemandClosed(d.status) &&
      !(d.tipo === 'Manutenção' && d.prioridade === 0)
  ).length;

  const updated = currentDemands.map((item) => {
    if (item.id !== demandId) return item;
    const nextPriority =
      item.tipo === 'Manutenção' && item.prioridade === 0
        ? 0
        : targetNonP0Count + 1;
    return {
      ...item,
      responsavelId: dev.id,
      responsavelNome: dev.name,
      prioridade: nextPriority,
    };
  });

  const savedDemands = saveDemands(updated);
  const updatedItem = savedDemands.find((d) => d.id === demandId)!;
  const savedLogs = appendLogEntry(
    currentLogs,
    updatedItem,
    'Reatribuir Responsável',
    `Responsável alterado de ${target.responsavelNome} para ${dev.name}`
  );

  return {demands: savedDemands, logs: savedLogs};
}

export function applyDeveloperBatchPriorities(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  updates: Array<{
    demandId: string;
    newPriority: number;
    newStatus?: DemandStatus;
  }>,
  acaoLabel = 'Alterar Prioridade',
  observacaoExtra = ''
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  let workingDemands = currentDemands;
  let workingLogs = currentLogs;

  // Primeiro aplica eventuais alterações de status (inclusive encerramento/cancelamento)
  for (const u of updates) {
    if (!u.newStatus) continue;
    const existing = workingDemands.find((d) => d.id === u.demandId);
    if (existing && existing.status !== u.newStatus) {
      const statusRes = updateDemandStatus(
        workingDemands,
        workingLogs,
        u.demandId,
        u.newStatus,
        observacaoExtra || undefined
      );
      workingDemands = statusRes.demands;
      workingLogs = statusRes.logs;
    }
  }

  const updateMap = new Map<string, number>();
  updates.forEach((u) => updateMap.set(u.demandId, u.newPriority));

  const previousMap = new Map<string, number>();
  workingDemands.forEach((d) => previousMap.set(d.id, d.prioridade));

  const nextRaw = workingDemands.map((item) => {
    if (isDemandClosed(item.status)) return item;
    const requested = updateMap.get(item.id);
    if (requested === undefined) return item;
    // Garante que apenas Manutenção possa ser P00
    const safePriority =
      requested === 0 && item.tipo !== 'Manutenção' ? 1 : requested;
    return {...item, prioridade: safePriority};
  });

  const savedDemands = saveDemands(nextRaw);
  let nextLogs = workingLogs;

  for (const item of savedDemands) {
    if (isDemandClosed(item.status)) continue;
    const prevP = previousMap.get(item.id);
    if (prevP !== undefined && prevP !== item.prioridade) {
      nextLogs = appendLogEntry(
        nextLogs,
        item,
        acaoLabel,
        `Prioridade alterada de ${formatPriorityCode(prevP)} para ${formatPriorityCode(item.prioridade)}${observacaoExtra ? ` · ${observacaoExtra}` : ''}`
      );
    }
  }

  return {demands: savedDemands, logs: nextLogs};
}

export function updateSingleDemandPriority(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  demandId: string,
  requestedPriority: number
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  const target = currentDemands.find((d) => d.id === demandId);
  if (!target) return {demands: currentDemands, logs: currentLogs};

  const safeTargetPriority =
    requestedPriority === 0 && target.tipo !== 'Manutenção'
      ? 1
      : requestedPriority;

  if (target.prioridade === safeTargetPriority) {
    return {demands: currentDemands, logs: currentLogs};
  }

  const sameDevItems = currentDemands.filter(
    (d) => d.responsavelId === target.responsavelId
  );
  const otherItems = currentDemands.filter(
    (d) => d.responsavelId !== target.responsavelId
  );

  let updatedDevItems: DemandItem[];

  if (safeTargetPriority === 0) {
    updatedDevItems = sameDevItems.map((item) =>
      item.id === demandId ? {...item, prioridade: 0} : item
    );
  } else {
    const p0Items = sameDevItems.filter(
      (item) =>
        item.id !== demandId &&
        item.tipo === 'Manutenção' &&
        item.prioridade === 0
    );
    const rankedOthers = sameDevItems
      .filter(
        (item) =>
          item.id !== demandId &&
          !(item.tipo === 'Manutenção' && item.prioridade === 0)
      )
      .sort((a, b) => a.prioridade - b.prioridade);

    const insertIdx = Math.max(
      0,
      Math.min(rankedOthers.length, safeTargetPriority - 1)
    );
    rankedOthers.splice(insertIdx, 0, {...target, prioridade: safeTargetPriority});

    updatedDevItems = [
      ...p0Items,
      ...rankedOthers.map((item, idx) => ({...item, prioridade: idx + 1})),
    ];
  }

  const savedDemands = saveDemands([...otherItems, ...updatedDevItems]);
  const updatedTarget = savedDemands.find((d) => d.id === demandId)!;
  const savedLogs = appendLogEntry(
    currentLogs,
    updatedTarget,
    'Alterar Prioridade',
    `Prioridade alterada pelo desenvolvedor de ${formatPriorityCode(
      target.prioridade
    )} para ${formatPriorityCode(updatedTarget.prioridade)}`
  );

  return {demands: savedDemands, logs: savedLogs};
}

export function updateDemandFields(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  demandId: string,
  patch: Partial<
    Pick<
      DemandItem,
      | 'motivoCorrecao'
      | 'areaId'
      | 'areaNome'
      | 'pontoFocal'
      | 'gestorAprovador'
      | 'diasPrevistos'
    >
  >
): {demands: DemandItem[]; logs: DemandLogEntry[]} {
  const updated = currentDemands.map((item) =>
    item.id === demandId ? {...item, ...patch} : item
  );
  const savedDemands = saveDemands(updated);
  const updatedItem = savedDemands.find((d) => d.id === demandId);
  if (!updatedItem) return {demands: savedDemands, logs: currentLogs};

  const changedParts: string[] = [];
  if (patch.motivoCorrecao !== undefined) {
    changedParts.push(`Motivo/Observação atualizado: "${patch.motivoCorrecao}"`);
  }
  if (patch.diasPrevistos !== undefined) {
    changedParts.push(`Dias previstos ajustado para ${patch.diasPrevistos}d`);
  }

  const savedLogs = appendLogEntry(
    currentLogs,
    updatedItem,
    'Atualizar Demanda',
    changedParts.join(' · ')
  );

  return {demands: savedDemands, logs: savedLogs};
}

// --- Solicitações de Alteração de Prioridade em Lote (Popup Ajustar Prioridade) ---

export function loadPriorityRequests(): PriorityChangeRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRIORITY_REQUESTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PriorityChangeRequest[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePriorityRequests(
  requests: PriorityChangeRequest[]
): PriorityChangeRequest[] {
  localStorage.setItem(STORAGE_KEYS.PRIORITY_REQUESTS, JSON.stringify(requests));
  return requests;
}

export function createBatchPriorityChangeRequest(
  currentRequests: PriorityChangeRequest[],
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  payload: CreateBatchPriorityRequestPayload
): {requests: PriorityChangeRequest[]; logs: DemandLogEntry[]; created: PriorityChangeRequest} {
  const created: PriorityChangeRequest = {
    id: `prio-${Date.now()}`,
    responsavelId: payload.responsavelId,
    responsavelNome: payload.responsavelNome,
    solicitadoPor: payload.solicitadoPor.trim() || 'Gestor',
    createdByEmail: payload.createdByEmail?.trim().toLowerCase() || undefined,
    justificativa: payload.justificativa.trim(),
    printName: payload.printName,
    printDataUrl: payload.printDataUrl,
    status: 'Pendente',
    criadoEm: formatLogTimestamp(new Date()),
    items: payload.items,
  };

  const updatedRequests = savePriorityRequests([created, ...currentRequests]);

  let updatedLogs = currentLogs;
  for (const item of payload.items) {
    const demand = currentDemands.find((d) => d.id === item.demandId);
    if (!demand) continue;
    const prioChanged = item.prioridadeAtual !== item.prioridadeSolicitada;
    const statusChanged =
      item.statusSolicitado &&
      item.statusAtual &&
      item.statusSolicitado !== item.statusAtual;

    const parts: string[] = [];
    if (prioChanged) {
      parts.push(
        `Prioridade ${formatPriorityCode(item.prioridadeAtual)} → ${formatPriorityCode(item.prioridadeSolicitada)}`
      );
    }
    if (statusChanged) {
      parts.push(`Status "${item.statusAtual}" → "${item.statusSolicitado}"`);
    }

    const acao =
      statusChanged && item.statusSolicitado === 'Cancelado' && !prioChanged
        ? 'Solicitar Cancelamento'
        : statusChanged && !prioChanged
        ? 'Solicitar Status'
        : 'Solicitar Prioridade';

    updatedLogs = appendLogEntry(
      updatedLogs,
      demand,
      acao,
      `Solicitado ${parts.join(' · ')} por ${created.solicitadoPor} (Print: ${created.printName})`
    );
  }

  return {requests: updatedRequests, logs: updatedLogs, created};
}

export function evaluatePriorityChangeRequest(
  currentRequests: PriorityChangeRequest[],
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  requestId: string,
  decision: 'Aprovado' | 'Rejeitado',
  observacaoDev?: string
): {requests: PriorityChangeRequest[]; demands: DemandItem[]; logs: DemandLogEntry[]} {
  const target = currentRequests.find((r) => r.id === requestId);
  if (!target) {
    return {
      requests: currentRequests,
      demands: currentDemands,
      logs: currentLogs,
    };
  }

  let nextDemands = currentDemands;
  let nextLogs = currentLogs;

  if (decision === 'Aprovado') {
    const approvalObs = `Solicitado por ${target.solicitadoPor} · Aprovado por ${target.responsavelNome}${observacaoDev ? ` · ${observacaoDev}` : ''}`;
    const res = applyDeveloperBatchPriorities(
      currentDemands,
      currentLogs,
      target.items.map((i) => ({
        demandId: i.demandId,
        newPriority: i.prioridadeSolicitada,
        newStatus: i.statusSolicitado,
      })),
      'Aprovar Prioridade',
      approvalObs
    );
    nextDemands = res.demands;
    nextLogs = res.logs;
  } else {
    for (const item of target.items) {
      const demand = currentDemands.find((d) => d.id === item.demandId);
      if (!demand) continue;
      const prioChanged = item.prioridadeAtual !== item.prioridadeSolicitada;
      const statusChanged =
        item.statusSolicitado &&
        item.statusAtual &&
        item.statusSolicitado !== item.statusAtual;
      const parts: string[] = [];
      if (prioChanged) {
        parts.push(
          `${formatPriorityCode(item.prioridadeAtual)} → ${formatPriorityCode(item.prioridadeSolicitada)}`
        );
      }
      if (statusChanged) {
        parts.push(`Status "${item.statusAtual}" → "${item.statusSolicitado}"`);
      }
      nextLogs = appendLogEntry(
        nextLogs,
        demand,
        'Rejeitar Solicitação',
        `Solicitação de ${target.solicitadoPor} (${parts.join(' · ')}) rejeitada por ${target.responsavelNome}${observacaoDev ? `: ${observacaoDev}` : ''}`
      );
    }
  }

  const nextRequests = savePriorityRequests(
    currentRequests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: decision,
            avaliadoEm: formatLogTimestamp(new Date()),
            observacaoDev: observacaoDev?.trim() || undefined,
          }
        : r
    )
  );

  return {requests: nextRequests, demands: nextDemands, logs: nextLogs};
}

export function renameDemandById(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  currentRequests: PriorityChangeRequest[],
  activityId: number,
  newTitle: string
): {
  demands: DemandItem[];
  logs: DemandLogEntry[];
  requests: PriorityChangeRequest[];
  updated: DemandItem | null;
} {
  const cleanTitle = newTitle.trim();
  const target = currentDemands.find((d) => d.activityId === activityId);
  if (!target || !cleanTitle) {
    return {
      demands: currentDemands,
      logs: currentLogs,
      requests: currentRequests,
      updated: null,
    };
  }

  const nextDemands = saveDemands(
    currentDemands.map((d) =>
      d.activityId === activityId ? {...d, titulo: cleanTitle} : d
    )
  );
  const updatedDemand =
    nextDemands.find((d) => d.activityId === activityId) || null;

  const nextLogs = currentLogs;

  const nextRequests = savePriorityRequests(
    currentRequests.map((req) => ({
      ...req,
      items: req.items.map((item) =>
        item.activityId === activityId
          ? {...item, demandTitulo: cleanTitle}
          : item
      ),
    }))
  );

  return {
    demands: nextDemands,
    logs: nextLogs,
    requests: nextRequests,
    updated: updatedDemand,
  };
}

export function updateDemandDetailsById(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  currentRequests: PriorityChangeRequest[],
  activityId: number,
  updates: {
    titulo: string;
    categoria: string;
    pontoFocal: string;
    tipo: DemandKind;
  }
): {
  demands: DemandItem[];
  logs: DemandLogEntry[];
  requests: PriorityChangeRequest[];
  updated: DemandItem | null;
} {
  const cleanTitle = updates.titulo.trim();
  const cleanCategoria = updates.categoria.trim();
  const cleanPontoFocal = updates.pontoFocal.trim();
  const target = currentDemands.find((d) => d.activityId === activityId);

  if (!target || !cleanTitle || !cleanCategoria || !cleanPontoFocal) {
    return {
      demands: currentDemands,
      logs: currentLogs,
      requests: currentRequests,
      updated: null,
    };
  }

  const nextDemands = saveDemands(
    currentDemands.map((d) => {
      if (d.activityId !== activityId) return d;
      const adjustedPriority =
        updates.tipo !== 'Manutenção' && d.prioridade === 0 ? 1 : d.prioridade;
      return {
        ...d,
        titulo: cleanTitle,
        categoria: cleanCategoria,
        pontoFocal: cleanPontoFocal,
        tipo: updates.tipo,
        prioridade: adjustedPriority,
      };
    })
  );

  const updatedDemand =
    nextDemands.find((d) => d.activityId === activityId) || null;

  const nextLogs = saveLogs(
    currentLogs.map((log) =>
      log.activityId === activityId
        ? {
            ...log,
            titulo: cleanTitle,
            categoria: cleanCategoria,
            pontoFocal: cleanPontoFocal,
            tipo: updates.tipo,
            prioridade:
              updatedDemand && log.logId === (log.maxLogId ?? log.logId)
                ? formatPriorityCode(updatedDemand.prioridade)
                : log.prioridade,
          }
        : log
    )
  );

  const nextRequests = savePriorityRequests(
    currentRequests.map((req) => ({
      ...req,
      items: req.items.map((item) =>
        item.activityId === activityId
          ? {
              ...item,
              demandTitulo: cleanTitle,
              categoria: cleanCategoria,
              pontoFocal: cleanPontoFocal,
              tipo: updates.tipo,
            }
          : item
      ),
    }))
  );

  return {
    demands: nextDemands,
    logs: nextLogs,
    requests: nextRequests,
    updated: updatedDemand,
  };
}

export function deleteDemandById(
  currentDemands: DemandItem[],
  currentLogs: DemandLogEntry[],
  currentRequests: PriorityChangeRequest[],
  activityId: number
): {
  demands: DemandItem[];
  logs: DemandLogEntry[];
  requests: PriorityChangeRequest[];
  deleted: boolean;
} {
  const target = currentDemands.find((d) => d.activityId === activityId);
  if (!target) {
    return {
      demands: currentDemands,
      logs: currentLogs,
      requests: currentRequests,
      deleted: false,
    };
  }

  const nextDemands = saveDemands(
    currentDemands.filter((d) => d.activityId !== activityId)
  );
  const nextLogs = saveLogs(
    currentLogs.filter((l) => l.activityId !== activityId)
  );
  const nextRequests = savePriorityRequests(
    currentRequests
      .map((req) => ({
        ...req,
        items: req.items.filter((item) => item.activityId !== activityId),
      }))
      .filter((req) => req.items.length > 0)
  );

  return {
    demands: nextDemands,
    logs: nextLogs,
    requests: nextRequests,
    deleted: true,
  };
}

export function deleteLogEntryById(
  currentLogs: DemandLogEntry[],
  logId: string
): {
  logs: DemandLogEntry[];
  deleted: boolean;
} {
  const exists = currentLogs.some((l) => l.id === logId);
  if (!exists) {
    return {logs: currentLogs, deleted: false};
  }
  const nextLogs = saveLogs(currentLogs.filter((l) => l.id !== logId));
  return {logs: nextLogs, deleted: true};
}

export function exportDemandsToCsv(demands: DemandItem[]): void {
  const headers = [
    'Activity ID',
    'Protocolo',
    'Tipo', 'Motivo de Correção',
    'Motivo da Correção',
    'Solicitante',
    'Ponto Focal',
    'Gestor Aprovador',
    'Área de Negócio',
    'Responsável',
    'Categoria',
    'Título',
    'Prioridade',
    'Dias Previstos',
    'Data Criação',
    'Data Conclusão',
    'Status',
    'Tempo',
    'Possui Forms?',
  ];

  const escapeCsv = (val: string) =>
    `"${(val || '').replace(/"/g, '""')}"`;

  const rows = demands.map((d) => [
    String(d.activityId),
    d.protocolo,
    d.tipo,
    d.motivoCorrecao,
    d.solicitante,
    d.pontoFocal,
    d.gestorAprovador,
    d.areaNome,
    d.responsavelNome,
    d.categoria,
    d.titulo,
    formatPriorityCode(d.prioridade),
    String(d.diasPrevistos),
    d.dataCriacao,
    d.dataConclusao,
    d.status,
    d.tempoDecorrido,
    d.possuiForms ? 'Sim' : 'Não',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsv(String(cell))).join(';'))
      .join('\n');

  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `demandas_bi_${formatPtBrDate(new Date()).replace(/\//g, '-')}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportLogsToCsv(logs: DemandLogEntry[]): void {
  const headers = [
    'Responsável',
    'Activity ID',
    'Log ID',
    'Ação',
    'Status',
    'Data',
    'Categoria',
    'Tipo', 'Motivo de Correção',
    'Título',
    'Detalhes',
    'Observações',
    'Data Inicial',
    'Dias Previstos',
    'Data Criação',
    'was_valid',
    'dez_dias',
    'was_block',
    'data_ref',
    'Activity ID txt',
    'MaxLogID',
    'Status Atual',
    'Status Grupo',
    'Ordem Prioridade',
    'Prioridade',
    'Data Conclusão Ref',
    'Data Conclusão',
    'Ponto Focal',
    'Possui forms?',
  ];

  const escapeCsv = (value: string) => '"' + (value || '').replace(/"/g, '""') + '"';
  const rows = logs.map((log) => [
    log.responsavelNome,
    String(log.activityId),
    String(log.logId),
    log.acao,
    log.status,
    log.data,
    log.categoria,
    log.tipo, log.motivoCorrecao || '',
    log.titulo,
    log.detalhes,
    log.observacoes,
    log.dataInicial || '',
    String(log.diasPrevistos),
    log.dataCriacao || '',
    String(log.wasValid ?? 1),
    log.dezDias || (log.diasPrevistos >= 10 ? 'Sim' : 'Não'),
    String(log.wasBlock ?? (log.status === 'Bloqueado TI' || log.status === 'Bloqueado ADM' ? 1 : 0)),
    log.dataRef || '',
    log.activityIdTxt || String(log.activityId),
    String(log.maxLogId ?? log.logId),
    log.statusAtual || log.status,
    log.statusGrupo || '',
    String(log.ordemPrioridade ?? Number.parseInt(log.prioridade.replace(/\D/g, ''), 10)),
    log.prioridade,
    log.dataConclusaoRef || '',
    log.dataConclusao || '',
    log.pontoFocal,
    log.possuiForms || '',
  ]);
  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsv(String(cell))).join(';'))
      .join('\n');
  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    'logs_demandas_bi_' + formatPtBrDate(new Date()).replace(/\//g, '-') + '.csv'
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

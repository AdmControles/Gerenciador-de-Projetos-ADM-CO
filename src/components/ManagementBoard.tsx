import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Info,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import {
  CreateBatchPriorityRequestPayload,
  formatPriorityCode,
} from '../services/demandsService';
import {
  DemandItem,
  DemandLogEntry,
  DemandStatus,
  Developer,
  DeveloperId,
  PortalUserSummary,
  PriorityChangeRequest,
} from '../types/portal';
import {AdjustPriorityModal} from './AdjustPriorityModal';
import {
  InteractiveTh,
  TableColumnConfig,
  sortRowsByColumn,
  useInteractiveTable,
} from './ResizableSortableTable';

interface ManagementBoardProps {
  demands: DemandItem[];
  developers: Developer[];
  logs: DemandLogEntry[];
  priorityRequests: PriorityChangeRequest[];
  currentUser?: PortalUserSummary | null;
  onSelectDemand: (demand: DemandItem) => void;
  onSubmitBatchPriorityRequest: (
    payload: CreateBatchPriorityRequestPayload
  ) => void;
}

type BoardFilterMode = 'ativos' | 'encerrados' | 'concluidos_periodo';
type DateFilterMode = 'days' | 'range';

const SEEN_APPROVALS_STORAGE_KEY = 'portal_bi_seen_approvals_v1';

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const QUICK_DAY_PRESETS = [7, 15, 30, 60];

const MANAGEMENT_COLUMNS: TableColumnConfig[] = [
  {key: 'activityId', label: 'ID', initialWidth: 6, minWidth: 50, expandedWidth: 80},
  {key: 'tipo', label: 'Tipo', initialWidth: 6, minWidth: 62, expandedWidth: 110},
  {
    key: 'titulo',
    label: 'Demanda',
    initialWidth: 18,
    minWidth: 110,
    expandedWidth: 360,
  },
  {
    key: 'categoria',
    label: 'Categoria',
    initialWidth: 11,
    minWidth: 90,
    expandedWidth: 280,
  },
  {
    key: 'pontoFocal',
    label: 'Ponto Focal',
    initialWidth: 9,
    minWidth: 80,
    expandedWidth: 220,
  },
  {key: 'prioridade', label: 'Prioridade', initialWidth: 7, minWidth: 64, expandedWidth: 100},
  {key: 'status', label: 'Status', initialWidth: 9, minWidth: 90, expandedWidth: 155},
  {key: 'dataCriacao', label: 'Criação', initialWidth: 8, minWidth: 72, expandedWidth: 120},
  {key: 'dataAlteracaoStatus', label: 'Alt. Status', initialWidth: 10, minWidth: 95, expandedWidth: 160},
  {key: 'tempoDecorrido', label: 'Tempo', initialWidth: 12, minWidth: 72, expandedWidth: 130},
  {
    key: 'ver',
    label: 'Ver',
    initialWidth: 4,
    minWidth: 40,
    sortable: false,
    align: 'center',
  },
];

function loadSeenApprovalIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_APPROVALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSeenApprovalIds(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_APPROVALS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

function getStatusCellStyle(status: DemandStatus): string {
  switch (status) {
    case 'Pausado':
      return 'bg-[#EDE9FE] text-[#5B21B6]';
    case 'Bloqueado TI':
      return 'bg-[#FECACA] text-[#991B1B]';
    case 'Bloqueado ADM':
      return 'bg-[#E9D5FF] text-[#6B21A8]';
    case 'Em Desenvolvimento':
      return 'bg-[#E0F2FE] text-[#0369A1]';
    case 'Em Validação':
      return 'bg-[#FEF3C7] text-[#92400E]';
    case 'Concluído':
      return 'bg-[#DCFCE7] text-[#166534]';
    case 'Cancelado':
      return 'bg-[#E2E8F0] text-[#334155]';
    case 'Não Iniciado':
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function toYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatShortBrFromYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y.slice(-2)}`;
}

function getDateSortValue(isoDate?: string, fallbackDate?: string): number {
  if (isoDate) {
    const timestamp = new Date(isoDate).getTime();
    if (!Number.isNaN(timestamp)) return timestamp;
  }

  const match = fallbackDate?.match(
    /^(\d{2})\/(\d{2})\/(\d{2,4})(?:\s+(\d{2}):(\d{2}))?$/
  );
  if (!match) return 0;

  const year = Number(match[3]);
  const date = new Date(
    year < 100 ? 2000 + year : year,
    Number(match[2]) - 1,
    Number(match[1]),
    Number(match[4] || 0),
    Number(match[5] || 0)
  );
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function getDemandCompletionDate(demand: DemandItem): Date | null {
  if (demand.statusUpdatedAtIso) {
    const parsed = new Date(demand.statusUpdatedAtIso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (demand.dataConclusao) {
    const match = demand.dataConclusao.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (match) {
      const day = Number(match[1]);
      const month = Number(match[2]) - 1;
      const year = Number(match[3]);
      return new Date(year, month, day, 12, 0, 0);
    }
  }
  if (demand.createdAtIso) {
    const fallback = new Date(demand.createdAtIso);
    if (!Number.isNaN(fallback.getTime())) return fallback;
  }
  return null;
}

function formatHumanChangeRow(log: DemandLogEntry): {
  nome: string;
  hora: string;
  mudanca: string;
} {
  let nome = log.responsavelNome;
  let mudanca = '';

  if (
    log.acao === 'Solicitar Prioridade' ||
    log.acao === 'Solicitar Cancelamento' ||
    log.acao === 'Solicitar Status'
  ) {
    const reqMatch = log.observacoes.match(/por\s+(.+?)\s+\(Print:/);
    if (reqMatch?.[1]) {
      nome = reqMatch[1].trim();
    }
    const cleanObs = log.observacoes.replace(/\s*\(Print:[^)]*\)/, '');
    mudanca = `${cleanObs} em "${log.titulo}" (#${log.activityId}).`;
  } else if (log.acao === 'Aprovar Prioridade') {
    const prioMatch = log.observacoes.match(/de\s+(P\d+)\s+para\s+(P\d+)/);
    const reqMatch = log.observacoes.match(/Solicitado por\s+([^·]+)/);
    const requesterSuffix = reqMatch?.[1]
      ? ` (solicitante: ${reqMatch[1].trim()})`
      : '';
    if (prioMatch) {
      mudanca = `Aprovou a mudança de prioridade de ${prioMatch[1]} para ${prioMatch[2]} em "${log.titulo}" (#${log.activityId})${requesterSuffix}.`;
    } else {
      mudanca = `Aprovou a solicitação em "${log.titulo}" (#${log.activityId})${requesterSuffix}.`;
    }
  } else if (
    log.acao === 'Rejeitar Prioridade' ||
    log.acao === 'Rejeitar Solicitação'
  ) {
    mudanca = `${log.observacoes} — demanda "${log.titulo}" (#${log.activityId}).`;
  } else if (log.acao === 'Alterar Prioridade') {
    const prioMatch = log.observacoes.match(/de\s+(P\d+)\s+para\s+(P\d+)/);
    if (prioMatch) {
      mudanca = `Alterou a prioridade de ${prioMatch[1]} para ${prioMatch[2]} em "${log.titulo}" (#${log.activityId}).`;
    } else {
      mudanca = `Alterou a prioridade em "${log.titulo}" (#${log.activityId}).`;
    }
  } else if (log.acao === 'Motivo de Correção') {
    mudanca = `Definiu motivo de correção em "${log.titulo}" (#${log.activityId}): ${log.observacoes}.`;
  } else if (log.observacoes.startsWith('Status alterado de')) {
    const statusMatch = log.observacoes.match(
      /Status alterado de "([^"]+)" para "([^"]+)"(.*)/
    );
    if (statusMatch) {
      mudanca = `Alterou o status de "${statusMatch[1]}" para "${statusMatch[2]}" em "${log.titulo}" (#${log.activityId})${statusMatch[3] || ''}.`;
    } else {
      mudanca = `${log.observacoes} em "${log.titulo}" (#${log.activityId}).`;
    }
  } else {
    mudanca = `${log.observacoes || log.acao} em "${log.titulo}" (#${log.activityId}).`;
  }

  return {
    nome,
    hora: log.data,
    mudanca,
  };
}

export const ManagementBoard: React.FC<ManagementBoardProps> = ({
  demands,
  developers,
  logs,
  priorityRequests,
  currentUser,
  onSelectDemand,
  onSubmitBatchPriorityRequest,
}) => {
  const [filterDrawerCollapsed, setFilterDrawerCollapsed] = useState(false);
  const [selectedDev, setSelectedDev] = useState<DeveloperId | null>(null);
  const [adjustModalDev, setAdjustModalDev] = useState<Developer | null>(null);
  const [submittedBanner, setSubmittedBanner] = useState<string>('');

  const [boardFilter, setBoardFilter] = useState<BoardFilterMode>('ativos');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('days');
  const [concluidosDays, setConcluidosDays] = useState<number>(30);
  const [customDaysDraft, setCustomDaysDraft] = useState<string>('30');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [seenApprovalIds, setSeenApprovalIds] = useState<string[]>(() =>
    loadSeenApprovalIds()
  );

  const actionsContainerRef = useRef<HTMLDivElement>(null);
  const calendarContainerRef = useRef<HTMLDivElement>(null);

  const {
    tableRef,
    isCustomSized,
    sortState,
    toggleSort,
    toggleExpandColumn,
    resetWidths,
    startResize,
    getColStyle,
  } = useInteractiveTable(MANAGEMENT_COLUMNS);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        actionsContainerRef.current &&
        !actionsContainerRef.current.contains(event.target as Node)
      ) {
        setInfoOpen(false);
        setDetailsOpen(false);
      }
      if (
        calendarContainerRef.current &&
        !calendarContainerRef.current.contains(event.target as Node)
      ) {
        setCalendarOpen(false);
      }
    };
    if (infoOpen || detailsOpen || calendarOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [infoOpen, detailsOpen, calendarOpen]);

  const devMap = useMemo(() => {
    const map = new Map<DeveloperId, Developer>();
    developers.forEach((d) => map.set(d.id, d));
    return map;
  }, [developers]);

  const pendingByDemandId = useMemo(() => {
    const map = new Map<
      string,
      {priority?: number; status?: DemandStatus}
    >();
    for (const req of priorityRequests) {
      if (req.status === 'Pendente') {
        for (const item of req.items) {
          const prioChanged =
            item.prioridadeSolicitada !== item.prioridadeAtual;
          const statusChanged =
            item.statusSolicitado &&
            item.statusAtual &&
            item.statusSolicitado !== item.statusAtual;
          map.set(item.demandId, {
            priority: prioChanged ? item.prioridadeSolicitada : undefined,
            status: statusChanged ? item.statusSolicitado : undefined,
          });
        }
      }
    }
    return map;
  }, [priorityRequests]);

  const completedYmdSet = useMemo(() => {
    const set = new Set<string>();
    for (const d of demands) {
      if (d.status !== 'Concluído') continue;
      if (selectedDev && d.responsavelId !== selectedDev) continue;
      const dt = getDemandCompletionDate(d);
      if (dt) set.add(toYmd(dt));
    }
    return set;
  }, [demands, selectedDev]);

  const closedCount = useMemo(() => {
    return demands.filter(
      (d) =>
        (selectedDev ? d.responsavelId === selectedDev : true) &&
        (d.status === 'Concluído' || d.status === 'Cancelado')
    ).length;
  }, [demands, selectedDev]);

  const baseRows = useMemo(() => {
    if (boardFilter === 'ativos') {
      if (!selectedDev) return [];
      return demands
        .filter(
          (d) =>
            d.responsavelId === selectedDev &&
            d.status !== 'Concluído' &&
            d.status !== 'Cancelado'
        )
        .sort((a, b) => a.prioridade - b.prioridade);
    }

    if (boardFilter === 'encerrados') {
      return demands
        .filter(
          (d) =>
            (selectedDev ? d.responsavelId === selectedDev : true) &&
            (d.status === 'Concluído' || d.status === 'Cancelado')
        )
        .sort((a, b) => b.activityId - a.activityId);
    }

    // boardFilter === 'concluidos_periodo'
    const now = new Date();
    const todayEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    );
    const cutoffStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - Math.max(0, concluidosDays - 1),
      0,
      0,
      0,
      0
    );

    return demands
      .filter((d) => {
        if (selectedDev && d.responsavelId !== selectedDev) return false;
        if (d.status !== 'Concluído') return false;
        const completedAt = getDemandCompletionDate(d);
        if (!completedAt) return false;

        if (dateFilterMode === 'range' && rangeStart) {
          const ymd = toYmd(completedAt);
          const effectiveEnd = rangeEnd || rangeStart;
          const minYmd = rangeStart <= effectiveEnd ? rangeStart : effectiveEnd;
          const maxYmd = rangeStart <= effectiveEnd ? effectiveEnd : rangeStart;
          return ymd >= minYmd && ymd <= maxYmd;
        }

        return completedAt >= cutoffStart && completedAt <= todayEnd;
      })
      .sort((a, b) => {
        const da = getDemandCompletionDate(a)?.getTime() || 0;
        const db = getDemandCompletionDate(b)?.getTime() || 0;
        return db - da;
      });
  }, [
    boardFilter,
    concluidosDays,
    dateFilterMode,
    demands,
    rangeEnd,
    rangeStart,
    selectedDev,
  ]);

  const filteredRows = useMemo(() => {
    return sortRowsByColumn(baseRows, sortState, (row, key) => {
      switch (key) {
        case 'activityId':
          return row.activityId;
        case 'tipo':
          return row.tipo === 'Manutenção' ? 'Correção' : row.tipo;
        case 'titulo':
          return row.titulo;
        case 'categoria':
          return row.categoria;
        case 'pontoFocal':
          return row.pontoFocal;
        case 'prioridade':
          return row.prioridade;
        case 'status':
          return row.status;
        case 'dataCriacao':
          return getDateSortValue(row.createdAtIso, row.dataCriacao);
        case 'dataAlteracaoStatus':
          return getDateSortValue(row.statusUpdatedAtIso, row.dataAlteracaoStatus);
        case 'tempoDecorrido':
          return row.tempoDecorrido;
        default:
          return '';
      }
    });
  }, [baseRows, sortState]);

  const activeDeveloper = selectedDev ? devMap.get(selectedDev) || null : null;

  const relevantPriorityRequests = useMemo(() => {
    return selectedDev
      ? priorityRequests.filter((r) => r.responsavelId === selectedDev)
      : priorityRequests;
  }, [priorityRequests, selectedDev]);

  const hasUnreadApproval = useMemo(() => {
    const seenSet = new Set(seenApprovalIds);
    return relevantPriorityRequests.some(
      (r) => r.status === 'Aprovado' && !seenSet.has(r.id)
    );
  }, [relevantPriorityRequests, seenApprovalIds]);

  const humanChangeLogs = useMemo(() => {
    return logs
      .filter((l) => {
        if (l.acao === 'Cadastrar') return false;
        if (selectedDev && l.responsavelId !== selectedDev) return false;
        return true;
      })
      .sort((a, b) => b.logId - a.logId)
      .map((l) => ({
        id: l.id,
        ...formatHumanChangeRow(l),
      }));
  }, [logs, selectedDev]);

  const calendarGridDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{day: number; ymd: string} | null> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      cells.push({day: d, ymd: toYmd(dateObj)});
    }
    return cells;
  }, [calendarMonth]);

  const handleToggleInfo = () => {
    const willOpen = !infoOpen;
    setDetailsOpen(false);
    setCalendarOpen(false);
    setInfoOpen(willOpen);

    if (willOpen) {
      const approvedToMark = relevantPriorityRequests
        .filter((r) => r.status === 'Aprovado')
        .map((r) => r.id);
      if (approvedToMark.length > 0) {
        const merged = Array.from(
          new Set([...seenApprovalIds, ...approvedToMark])
        );
        setSeenApprovalIds(merged);
        saveSeenApprovalIds(merged);
      }
    }
  };

  const handleToggleDetails = () => {
    setInfoOpen(false);
    setCalendarOpen(false);
    setDetailsOpen((prev) => !prev);
  };

  const handleBatchRequestSubmit = (
    payload: CreateBatchPriorityRequestPayload
  ) => {
    onSubmitBatchPriorityRequest({
      ...payload,
      createdByEmail: currentUser?.email || payload.createdByEmail,
    });
    setSubmittedBanner(
      `Solicitação enviada para aprovação de ${payload.responsavelNome}.`
    );
  };

  const handleSelectCalendarDay = (ymd: string) => {
    setDateFilterMode('range');
    setBoardFilter('concluidos_periodo');

    if (!rangeStart || (rangeStart && rangeEnd)) {
      setRangeStart(ymd);
      setRangeEnd(null);
    } else if (ymd === rangeStart) {
      setRangeEnd(ymd);
    } else if (ymd < rangeStart) {
      setRangeEnd(rangeStart);
      setRangeStart(ymd);
    } else {
      setRangeEnd(ymd);
    }
  };

  const handleApplyPresetDays = (days: number) => {
    const safeDays = Math.max(1, Math.min(365, days));
    setConcluidosDays(safeDays);
    setCustomDaysDraft(String(safeDays));
    setDateFilterMode('days');
    setRangeStart(null);
    setRangeEnd(null);
    setBoardFilter('concluidos_periodo');
    setCalendarOpen(false);
  };

  const concluidosButtonLabel = useMemo(() => {
    if (dateFilterMode === 'range' && rangeStart) {
      if (rangeEnd && rangeEnd !== rangeStart) {
        return `Concluídos (${formatShortBrFromYmd(
          rangeStart
        )} – ${formatShortBrFromYmd(rangeEnd)})`;
      }
      return `Concluídos (${formatShortBrFromYmd(rangeStart)})`;
    }
    return `Concluídos nos ${concluidosDays} dias`;
  }, [concluidosDays, dateFilterMode, rangeEnd, rangeStart]);

  const showTable = Boolean(activeDeveloper) || boardFilter !== 'ativos';

  return (
    <div className="flex flex-col md:flex-row flex-1 min-h-0 md:h-full">
      {/* Menu 2 fixo na altura do painel */}
      <aside
        aria-label="Desenvolvedores"
        onClick={
          filterDrawerCollapsed
            ? () => setFilterDrawerCollapsed(false)
            : undefined
        }
        title={
          filterDrawerCollapsed ? 'Clique para expandir o menu' : undefined
        }
        className={`portal-menu-2 border-b md:border-b-0 md:border-r shrink-0 md:h-full flex flex-col transition-[width] duration-200 ease-out ${
          filterDrawerCollapsed ? 'w-full md:w-14 cursor-pointer' : 'w-full md:w-64'
        }`}
      >
        <div
          className={`px-3 py-3 border-b border-slate-200 flex items-center ${
            filterDrawerCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!filterDrawerCollapsed && (
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1 truncate">
              Desenvolvedores
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilterDrawerCollapsed((prev) => !prev);
            }}
            title={
              filterDrawerCollapsed ? 'Expandir menu' : 'Minimizar menu'
            }
            aria-label={
              filterDrawerCollapsed ? 'Expandir menu' : 'Minimizar menu'
            }
            className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 hover:text-[#0F2B5B] hover:bg-slate-100 border border-slate-200 transition-colors shrink-0"
          >
            {filterDrawerCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {!filterDrawerCollapsed && (
          <nav className="p-2.5 space-y-1 flex-1 overflow-y-auto">
            {developers.map((dev) => {
              const isActive = selectedDev === dev.id;

              return (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => setSelectedDev(dev.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-xs text-left flex items-center gap-2 transition-colors ${
                    isActive
                      ? 'bg-[#0F2B5B] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <User className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{dev.name}</span>
                </button>
              );
            })}
          </nav>
        )}
      </aside>

      {/* Área Principal (Visão Gestor): filtros de encerrados/período e tabela */}
      <div className="flex-1 min-w-0 md:h-full md:overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8 space-y-5">
        {currentUser && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
            <span>
              <strong className="text-slate-900">{currentUser.name}</strong>{' '}
              <span className="text-slate-500">({currentUser.email})</span>
            </span>
            <span className="font-medium text-[#0F2B5B]">
              {currentUser.masterView
                ? `Visualização Master · ${currentUser.groupName}`
                : `Visão Individual · Somente suas demandas`}
            </span>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setBoardFilter((prev) =>
                  prev === 'encerrados' ? 'ativos' : 'encerrados'
                )
              }
              title={
                boardFilter === 'encerrados'
                  ? 'Clique para voltar às demandas ativas'
                  : 'Visualizar demandas concluídas ou canceladas'
              }
              className={`h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shadow-2xs ${
                boardFilter === 'encerrados'
                  ? 'bg-[#0F2B5B] text-white border-[#0F2B5B]'
                  : 'bg-white text-slate-700 border-slate-300 hover:text-[#0F2B5B] hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Encerrados</span>
              <span
                className={`font-mono tabular-nums text-[10px] ${
                  boardFilter === 'encerrados'
                    ? 'text-blue-200'
                    : 'text-slate-400'
                }`}
              >
                ({closedCount})
              </span>
            </button>

            <div
              ref={calendarContainerRef}
              className="relative inline-flex items-center"
            >
              <button
                type="button"
                onClick={() =>
                  setBoardFilter((prev) =>
                    prev === 'concluidos_periodo'
                      ? 'ativos'
                      : 'concluidos_periodo'
                  )
                }
                title={
                  boardFilter === 'concluidos_periodo'
                    ? 'Clique para voltar às demandas ativas'
                    : 'Visualizar demandas concluídas no período selecionado'
                }
                className={`h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold border rounded-l-lg transition-colors whitespace-nowrap shadow-2xs ${
                  boardFilter === 'concluidos_periodo'
                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B]'
                    : 'bg-white text-slate-700 border-slate-300 hover:text-[#0F2B5B] hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <span>{concluidosButtonLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  setDetailsOpen(false);
                  setCalendarOpen((prev) => !prev);
                }}
                title="Selecionar dias no calendário"
                aria-label="Abrir calendário para buscar concluídos"
                className={`h-8 w-8 inline-flex items-center justify-center border border-l-0 rounded-r-lg transition-colors shadow-2xs ${
                  calendarOpen
                    ? 'bg-blue-50 text-[#0F2B5B] border-[#0F2B5B]'
                    : boardFilter === 'concluidos_periodo'
                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] hover:bg-[#163975]'
                    : 'bg-white text-slate-600 border-slate-300 hover:text-[#0F2B5B] hover:bg-slate-50'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
              </button>

              {calendarOpen && (
                <div className="absolute left-0 top-full mt-2 w-[280px] bg-white border border-slate-200 rounded-lg shadow-xl z-30 p-3 space-y-3 animate-popover-in">
                  <div className="space-y-1.5 pb-2.5 border-b border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Últimos X dias
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={customDaysDraft}
                          onChange={(e) => setCustomDaysDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const parsed = parseInt(customDaysDraft, 10);
                              if (!Number.isNaN(parsed) && parsed > 0) {
                                handleApplyPresetDays(parsed);
                              }
                            }
                          }}
                          className="w-12 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-center border border-slate-300 rounded focus:outline-none focus:border-[#0F2B5B]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = parseInt(customDaysDraft, 10);
                            if (!Number.isNaN(parsed) && parsed > 0) {
                              handleApplyPresetDays(parsed);
                            }
                          }}
                          className="px-2 py-0.5 text-[11px] font-semibold bg-[#0F2B5B] text-white rounded hover:bg-[#163975] transition-colors"
                        >
                          OK
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {QUICK_DAY_PRESETS.map((days) => {
                        const isPresetActive =
                          dateFilterMode === 'days' &&
                          concluidosDays === days &&
                          boardFilter === 'concluidos_periodo';
                        return (
                          <button
                            key={days}
                            type="button"
                            onClick={() => handleApplyPresetDays(days)}
                            className={`py-1 text-[11px] font-mono font-semibold rounded border transition-colors ${
                              isPresetActive
                                ? 'bg-[#0F2B5B] text-white border-[#0F2B5B]'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {days}d
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (prev) =>
                              new Date(
                                prev.getFullYear(),
                                prev.getMonth() - 1,
                                1
                              )
                          )
                        }
                        aria-label="Mês anterior"
                        className="p-1 rounded hover:bg-slate-100 text-slate-600"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-xs font-bold text-slate-800">
                        {MONTH_NAMES_PT[calendarMonth.getMonth()]}{' '}
                        {calendarMonth.getFullYear()}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (prev) =>
                              new Date(
                                prev.getFullYear(),
                                prev.getMonth() + 1,
                                1
                              )
                          )
                        }
                        aria-label="Próximo mês"
                        className="p-1 rounded hover:bg-slate-100 text-slate-600"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 text-center">
                      {WEEKDAY_LABELS.map((wd) => (
                        <div
                          key={wd}
                          className="text-[10px] font-semibold text-slate-400 py-1"
                        >
                          {wd}
                        </div>
                      ))}

                      {calendarGridDays.map((cell, idx) => {
                        if (!cell) {
                          return <div key={`empty-${idx}`} className="h-7" />;
                        }
                        const effectiveEnd = rangeEnd || rangeStart;
                        const isStart = rangeStart === cell.ymd;
                        const isEnd = effectiveEnd === cell.ymd;
                        const isSelectedEndpoint =
                          dateFilterMode === 'range' && (isStart || isEnd);
                        const isInRange =
                          dateFilterMode === 'range' &&
                          rangeStart !== null &&
                          effectiveEnd !== null &&
                          cell.ymd >
                            (rangeStart <= effectiveEnd
                              ? rangeStart
                              : effectiveEnd) &&
                          cell.ymd <
                            (rangeStart <= effectiveEnd
                              ? effectiveEnd
                              : rangeStart);
                        const hasCompletion = completedYmdSet.has(cell.ymd);

                        return (
                          <button
                            key={cell.ymd}
                            type="button"
                            onClick={() => handleSelectCalendarDay(cell.ymd)}
                            className={`relative h-7 rounded text-[11px] font-mono tabular-nums flex items-center justify-center transition-colors ${
                              isSelectedEndpoint
                                ? 'bg-[#0F2B5B] text-white font-bold'
                                : isInRange
                                ? 'bg-blue-50 text-[#0F2B5B] font-semibold'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span>{cell.day}</span>
                            {hasCompletion && (
                              <span
                                className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                                  isSelectedEndpoint
                                    ? 'bg-emerald-300'
                                    : 'bg-emerald-500'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setRangeStart(null);
                        setRangeEnd(null);
                        setDateFilterMode('days');
                        setBoardFilter('ativos');
                        setCalendarOpen(false);
                      }}
                      className="text-slate-500 hover:text-slate-800 font-medium"
                    >
                      Limpar filtro
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(false)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded transition-colors"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            ref={actionsContainerRef}
            className="relative flex items-center gap-2 self-start sm:self-auto"
          >
            {showTable && isCustomSized && (
              <button
                type="button"
                onClick={resetWidths}
                className="h-8 inline-flex items-center px-2.5 text-xs font-medium text-slate-600 hover:text-[#0F2B5B] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Ajustar à tela
              </button>
            )}
            {activeDeveloper && boardFilter === 'ativos' && (
              <button
                type="button"
                onClick={() => setAdjustModalDev(activeDeveloper)}
                className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:text-[#0F2B5B] hover:border-slate-400 hover:bg-slate-50 transition-colors whitespace-nowrap shadow-2xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Ajustar Prioridade / Status
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleDetails}
              title="Detalhes de alteração"
              aria-label="Detalhes de alteração"
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors shadow-2xs ${
                detailsOpen
                  ? 'border-[#0F2B5B] bg-blue-50 text-[#0F2B5B]'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-[#0F2B5B]'
              }`}
            >
              <History className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleInfo}
              title="Informativo de prioridade"
              aria-label="Informativo de prioridade"
              className={`relative w-8 h-8 rounded-full border flex items-center justify-center transition-colors shadow-2xs ${
                infoOpen
                  ? 'border-[#0F2B5B] bg-blue-50 text-[#0F2B5B]'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-[#0F2B5B]'
              }`}
            >
              <Info className="h-4 w-4" />
              <span
                className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full transition-colors ${
                  hasUnreadApproval
                    ? 'bg-emerald-500 ring-2 ring-white'
                    : 'border border-slate-300 bg-white'
                }`}
              />
            </button>

            {detailsOpen && (
              <div className="absolute right-0 top-full mt-2 w-[380px] sm:w-[560px] max-w-[calc(100vw-2rem)] bg-slate-100/95 border border-slate-200 rounded-lg shadow-xl z-30 overflow-hidden animate-popover-in">
                <div className="px-4 py-2.5 bg-slate-200/60 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Detalhes de alteração
                    {activeDeveloper ? ` · ${activeDeveloper.shortName}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(false)}
                    aria-label="Fechar detalhes de alteração"
                    className="text-slate-500 hover:text-slate-700 p-0.5 rounded"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="p-3">
                  <div className="bg-white/80 border border-slate-200 rounded-md overflow-hidden max-h-80 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-[11px] table-fixed">
                      <thead>
                        <tr className="bg-slate-100/90 text-slate-600 border-b border-slate-200">
                          <th className="py-1.5 px-3 font-semibold w-[24%]">
                            Nome
                          </th>
                          <th className="py-1.5 px-3 font-semibold w-[20%]">
                            Hora
                          </th>
                          <th className="py-1.5 px-3 font-semibold w-[56%]">
                            Mudança
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {humanChangeLogs.length === 0 ? (
                          <tr>
                            <td
                              colSpan={3}
                              className="py-6 px-3 text-center text-slate-400 text-xs"
                            >
                              Nenhuma alteração registrada até o momento.
                            </td>
                          </tr>
                        ) : (
                          humanChangeLogs.map((item) => (
                            <tr key={item.id} className="text-slate-600">
                              <td className="py-2 px-3 font-medium text-slate-700 truncate align-top">
                                {item.nome}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-slate-500 align-top">
                                {item.hora}
                              </td>
                              <td className="py-2 px-3 text-slate-600 whitespace-normal break-words align-top">
                                {item.mudanca}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {infoOpen && (
              <div className="absolute right-0 top-full mt-2 w-[360px] sm:w-[440px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-lg shadow-xl z-30 overflow-hidden animate-popover-in">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Informativo de Prioridade
                  </span>
                  <button
                    type="button"
                    onClick={() => setInfoOpen(false)}
                    aria-label="Fechar informativo"
                    className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {relevantPriorityRequests.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      Nenhuma solicitação de mudança de prioridade registrada.
                    </div>
                  ) : (
                    relevantPriorityRequests.map((req) => {
                      const demandaResumo = req.items
                        .map((i) => {
                          const changes: string[] = [];
                          if (i.prioridadeAtual !== i.prioridadeSolicitada) {
                            changes.push(
                              `${formatPriorityCode(i.prioridadeAtual)} → ${formatPriorityCode(i.prioridadeSolicitada)}`
                            );
                          }
                          if (
                            i.statusSolicitado &&
                            i.statusAtual &&
                            i.statusSolicitado !== i.statusAtual
                          ) {
                            changes.push(
                              `${i.statusAtual} → ${i.statusSolicitado}`
                            );
                          }
                          return `#${i.activityId} — ${i.demandTitulo} (${changes.join(', ')})`;
                        })
                        .join(', ');

                      return (
                        <div key={req.id} className="p-3.5 text-xs space-y-1">
                          <div className="flex items-start gap-2">
                            <span
                              className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                                req.status === 'Aprovado'
                                  ? 'bg-emerald-600'
                                  : req.status === 'Rejeitado'
                                  ? 'bg-red-600'
                                  : 'bg-slate-400'
                              }`}
                            />
                            <p className="text-slate-800 leading-relaxed">
                              {req.status === 'Aprovado' && (
                                <>
                                  <strong>{req.responsavelNome}</strong> aprovou
                                  a solicitação de mudança de prioridade da
                                  demanda <strong>{demandaResumo}</strong> do
                                  solicitante{' '}
                                  <strong>{req.solicitadoPor}</strong>
                                  {req.avaliadoEm ? ` em ${req.avaliadoEm}` : ''}
                                  .
                                </>
                              )}
                              {req.status === 'Rejeitado' && (
                                <>
                                  <strong>{req.responsavelNome}</strong>{' '}
                                  rejeitou a solicitação de mudança de
                                  prioridade da demanda{' '}
                                  <strong>{demandaResumo}</strong> do
                                  solicitante{' '}
                                  <strong>{req.solicitadoPor}</strong>
                                  {req.observacaoDev
                                    ? ` — Motivo: ${req.observacaoDev}`
                                    : ''}
                                  .
                                </>
                              )}
                              {req.status === 'Pendente' && (
                                <>
                                  Solicitação de mudança de prioridade da
                                  demanda <strong>{demandaResumo}</strong> do
                                  solicitante{' '}
                                  <strong>{req.solicitadoPor}</strong>{' '}
                                  aguardando avaliação de{' '}
                                  <strong>{req.responsavelNome}</strong>.
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {submittedBanner && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
            <span>{submittedBanner}</span>
            <button
              type="button"
              onClick={() => setSubmittedBanner('')}
              className="font-semibold text-emerald-800 hover:underline shrink-0"
            >
              Fechar
            </button>
          </div>
        )}

        {!showTable ? (
          <div className="h-full min-h-[280px] flex items-center justify-center animate-panel-fade">
            <p className="text-sm text-slate-500 text-center max-w-md">
              Selecione um desenvolvedor ao lado para visualizar a fila de demandas.
            </p>
          </div>
        ) : (
          <div
            key={`${activeDeveloper?.id || 'all'}-${boardFilter}`}
            className="animate-panel-fade"
          >
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
              <div className={isCustomSized ? 'overflow-x-auto' : 'overflow-hidden'}>
                <table
                  ref={tableRef}
                  className={`${
                    isCustomSized ? 'w-max min-w-full' : 'w-full'
                  } text-left border-collapse text-[11px] leading-tight table-fixed`}
                >
                  <colgroup>
                    {MANAGEMENT_COLUMNS.map((col) => (
                      <col key={col.key} style={getColStyle(col.key)} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="bg-[#0F3470] text-white">
                      {MANAGEMENT_COLUMNS.map((col) => (
                        <InteractiveTh
                          key={col.key}
                          col={col}
                          sortState={sortState}
                          onToggleSort={toggleSort}
                          onStartResize={startResize}
                          onDoubleClickResize={toggleExpandColumn}
                        />
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={MANAGEMENT_COLUMNS.length}
                          className="py-10 text-center text-slate-500 text-xs"
                        >
                          {boardFilter === 'encerrados'
                            ? 'Nenhuma demanda concluída ou cancelada encontrada.'
                            : boardFilter === 'concluidos_periodo'
                            ? 'Nenhuma demanda concluída no período selecionado.'
                            : `Nenhuma atividade na fila de ${activeDeveloper?.name}.`}
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => {
                        const pendingChange = pendingByDemandId.get(row.id);
                        const pendingTargetPriority = pendingChange?.priority;
                        const pendingTargetStatus = pendingChange?.status;
                        return (
                          <tr
                            key={row.id}
                            className={`${
                              idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                            } hover:bg-blue-50/40 transition-colors`}
                          >
                            <td className="py-1.5 px-2 font-mono tabular-nums font-bold text-[#0F2B5B] whitespace-nowrap truncate">
                              #{row.activityId}
                            </td>
                            <td className="py-1.5 px-2 font-medium text-slate-800 whitespace-nowrap truncate">
                              {row.tipo === 'Manutenção' ? 'Correção' : row.tipo}
                            </td>
                            <td
                              onClick={() => toggleExpandColumn('titulo')}
                              className="py-1.5 px-2 whitespace-nowrap truncate font-semibold text-slate-900 cursor-pointer hover:text-[#0F2B5B]"
                              title={`${row.titulo} (clique para expandir/recolher)`}
                            >
                              {row.titulo}
                            </td>
                            <td
                              onClick={() => toggleExpandColumn('categoria')}
                              className="py-1.5 px-2 text-slate-700 whitespace-nowrap truncate cursor-pointer hover:text-[#0F2B5B]"
                              title={`${row.categoria} (clique para expandir/recolher)`}
                            >
                              {row.categoria}
                            </td>
                            <td
                              onClick={() => toggleExpandColumn('pontoFocal')}
                              className="py-1.5 px-2 text-slate-800 whitespace-nowrap truncate cursor-pointer hover:text-[#0F2B5B]"
                              title={`${row.pontoFocal} (clique para expandir/recolher)`}
                            >
                              {row.pontoFocal}
                            </td>
                            <td className="py-1.5 px-2 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap truncate">
                              <span
                                className={
                                  row.prioridade === 0
                                    ? 'text-orange-700 font-bold'
                                    : ''
                                }
                              >
                                {formatPriorityCode(row.prioridade)}
                              </span>
                              {pendingTargetPriority !== undefined && (
                                <span className="ml-1 text-[10px] text-orange-600 font-semibold">
                                  → {formatPriorityCode(pendingTargetPriority)}
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-1.5 px-2 whitespace-nowrap truncate font-medium ${getStatusCellStyle(
                                row.status
                              )}`}
                              title={
                                pendingTargetStatus
                                  ? `${row.status} → Aguardando aprovação para ${pendingTargetStatus}`
                                  : row.status
                              }
                            >
                              <span>{row.status}</span>
                              {pendingTargetStatus && (
                                <span className="ml-1 text-[10px] font-bold text-red-700">
                                  → {pendingTargetStatus}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 whitespace-nowrap truncate">
                              {row.dataCriacao || '-'}
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 whitespace-nowrap truncate">
                              {row.dataAlteracaoStatus || '-'}
                            </td>
                            <td
                              className="py-1.5 px-2 text-slate-600 whitespace-nowrap truncate"
                              title={row.tempoDecorrido}
                            >
                              {row.tempoDecorrido || '-'}
                            </td>
                            <td className="py-1.5 px-1 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onSelectDemand(row)}
                                title="Logs de Registro"
                                className="inline-flex items-center justify-center p-1 text-slate-600 hover:text-[#0F2B5B] hover:bg-slate-100 rounded"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {adjustModalDev && (
        <AdjustPriorityModal
          developer={adjustModalDev}
          demands={demands.filter(
            (d) =>
              d.responsavelId === adjustModalDev.id &&
              d.status !== 'Concluído' &&
              d.status !== 'Cancelado'
          )}
          accessRole="gestor"
          onClose={() => setAdjustModalDev(null)}
          onApplyAsDeveloper={() => {}}
          onSubmitAsGestor={handleBatchRequestSubmit}
        />
      )}
    </div>
  );
};


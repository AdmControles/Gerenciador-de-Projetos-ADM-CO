import React, {useMemo, useState} from 'react';
import {
  Building2,
  Check,
  Columns2,
  Eye,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  ImageIcon,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {CORRECTION_REASON_OPTIONS} from '../data/correctionReasons';
import {
  calculateBusinessDuration,
  formatLogTimestamp,
  formatPriorityCode,
  normalizePrioritiesByDeveloper,
} from '../services/demandsService';
import {
  BusinessArea,
  DemandItem,
  DemandStatus,
  Developer,
  DeveloperId,
  PriorityChangeRequest,
} from '../types/portal';
import {AdjustPriorityModal} from './AdjustPriorityModal';
import {
  InteractiveTh,
  TableColumnConfig,
  sortRowsByColumn,
  useInteractiveTable,
} from './ResizableSortableTable';

interface DeveloperWorkspaceViewProps {
  demands: DemandItem[];
  developers: Developer[];
  areas: BusinessArea[];
  priorityRequests: PriorityChangeRequest[];
  onSelectDemand: (demand: DemandItem) => void;
  onUpdateStatus: (id: string, status: DemandStatus, motivoStatus?: string) => void;
  onUpdateDeveloper: (id: string, developerId: DeveloperId) => void;
  onUpdateSinglePriority: (demandId: string, newPriority: number) => void;
  onUpdateCorrectionReason: (
    demandId: string,
    motivoCorrecao: string,
    motivoCorrecaoDetalhe: string
  ) => void;
  onApplyDeveloperBatchPriorities: (
    updates: Array<{
      demandId: string;
      newPriority: number;
      newStatus?: DemandStatus;
    }>
  ) => void;
  onOpenAreasModal: () => void;
  onEvaluatePriorityRequest: (
    requestId: string,
    decision: 'Aprovado' | 'Rejeitado',
    observacaoDev?: string
  ) => void;
}

const ALL_STATUSES: DemandStatus[] = [
  'Não Iniciado',
  'Em Desenvolvimento',
  'Pausado',
  'Bloqueado TI',
  'Bloqueado ADM',
  'Em Validação',
  'Concluído',
  'Cancelado',
];

const STATUSES_REQUIRING_REASON: DemandStatus[] = [
  'Bloqueado TI',
  'Bloqueado ADM',
  'Pausado',
  'Cancelado',
];

const DEV_COLUMNS: TableColumnConfig[] = [
  {key: 'activityId', label: 'ID', initialWidth: 5, minWidth: 46, expandedWidth: 76},
  {key: 'tipo', label: 'Tipo', initialWidth: 6, minWidth: 58, expandedWidth: 100},
  {
    key: 'titulo',
    label: 'Demanda',
    initialWidth: 13,
    minWidth: 96,
    expandedWidth: 340,
  },
  {
    key: 'categoria',
    label: 'Categoria',
    initialWidth: 9,
    minWidth: 80,
    expandedWidth: 260,
  },
  {
    key: 'pontoFocal',
    label: 'Ponto Focal',
    initialWidth: 8,
    minWidth: 72,
    expandedWidth: 210,
  },
  {
    key: 'motivoCorrecao',
    label: 'Motivo de Correção',
    initialWidth: 11,
    minWidth: 95,
    expandedWidth: 340,
  },
  {
    key: 'responsavelNome',
    label: 'Responsável',
    initialWidth: 8,
    minWidth: 78,
    expandedWidth: 145,
  },
  {
    key: 'prioridade',
    label: 'Prior.',
    initialWidth: 6,
    minWidth: 62,
    expandedWidth: 92,
  },
  {
    key: 'createdAtIso',
    label: 'Criação',
    initialWidth: 8,
    minWidth: 82,
    expandedWidth: 128,
  },
  {
    key: 'dataAlteracaoStatus',
    label: 'Alt. Status',
    initialWidth: 8,
    minWidth: 82,
    expandedWidth: 128,
  },
  {key: 'tempo', label: 'Tempo', initialWidth: 5, minWidth: 56, expandedWidth: 96},
  {
    key: 'status',
    label: 'Status',
    initialWidth: 9,
    minWidth: 92,
    expandedWidth: 160,
  },
  {
    key: 'ver',
    label: 'Ver',
    initialWidth: 4,
    minWidth: 38,
    sortable: false,
    align: 'center',
  },
];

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

function formatCreationStamp(createdAtIso: string, fallbackDate: string): string {
  const date = new Date(createdAtIso);
  if (Number.isNaN(date.getTime())) {
    return fallbackDate;
  }
  return formatLogTimestamp(date);
}

function simulateCommitQueue(
  devDemands: DemandItem[],
  req: PriorityChangeRequest
): {
  beforeRows: DemandItem[];
  afterRows: Array<
    DemandItem & {
      previousPriority: number;
      previousStatus: DemandStatus;
      changed: boolean;
      statusChanged: boolean;
    }
  >;
} {
  const beforeRows = [...devDemands].sort(
    (a, b) => a.prioridade - b.prioridade
  );

  const requestedPrioMap = new Map<string, number>();
  const requestedStatusMap = new Map<string, DemandStatus>();
  req.items.forEach((item) => {
    requestedPrioMap.set(item.demandId, item.prioridadeSolicitada);
    if (item.statusSolicitado) {
      requestedStatusMap.set(item.demandId, item.statusSolicitado);
    }
  });

  const previousPrioMap = new Map<string, number>();
  const previousStatusMap = new Map<string, DemandStatus>();
  beforeRows.forEach((d) => {
    previousPrioMap.set(d.id, d.prioridade);
    previousStatusMap.set(d.id, d.status);
  });

  const patched = beforeRows.map((item) => {
    const requestedPrio = requestedPrioMap.get(item.id);
    const requestedStatus = requestedStatusMap.get(item.id);
    const nextStatus = requestedStatus ?? item.status;
    const basePrio = requestedPrio ?? item.prioridade;
    const safePriority =
      basePrio === 0 && item.tipo !== 'Manutenção' ? 1 : basePrio;
    return {...item, status: nextStatus, prioridade: safePriority};
  });

  const normalized = normalizePrioritiesByDeveloper(patched).sort((a, b) => {
    const aClosed = a.status === 'Concluído' || a.status === 'Cancelado';
    const bClosed = b.status === 'Concluído' || b.status === 'Cancelado';
    if (aClosed !== bClosed) return aClosed ? 1 : -1;
    return a.prioridade - b.prioridade;
  });

  const afterRows = normalized.map((item) => {
    const prevP = previousPrioMap.get(item.id) ?? item.prioridade;
    const prevS = previousStatusMap.get(item.id) ?? item.status;
    const statusChanged = prevS !== item.status;
    return {
      ...item,
      previousPriority: prevP,
      previousStatus: prevS,
      changed: prevP !== item.prioridade || statusChanged,
      statusChanged,
    };
  });

  return {beforeRows, afterRows};
}

export const DeveloperWorkspaceView: React.FC<DeveloperWorkspaceViewProps> = ({
  demands,
  developers,
  areas,
  priorityRequests,
  onSelectDemand,
  onUpdateStatus,
  onUpdateDeveloper,
  onUpdateSinglePriority,
  onUpdateCorrectionReason,
  onApplyDeveloperBatchPriorities,
  onOpenAreasModal,
  onEvaluatePriorityRequest,
}) => {
  const [filterDrawerCollapsed, setFilterDrawerCollapsed] = useState(false);
  const [showClosedDemands, setShowClosedDemands] = useState(false);
  const [selectedDevId, setSelectedDevId] = useState<DeveloperId>(
    developers[0]?.id || 'miguel-marques'
  );
  const [pullRequestOpen, setPullRequestOpen] = useState(false);
  const [commitViewMode, setCommitViewMode] = useState<'diff' | 'table'>(
    'table'
  );
  const [inspectingReq, setInspectingReq] =
    useState<PriorityChangeRequest | null>(null);
  const [observacaoDev, setObservacaoDev] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  // Modal de Motivo de Correção (selecionar uma das 24 opções + descrever motivo)
  const [reasonModalDemand, setReasonModalDemand] =
    useState<DemandItem | null>(null);
  const [selectedReasonOption, setSelectedReasonOption] = useState('');
  const [reasonDescription, setReasonDescription] = useState('');
  const [reasonError, setReasonError] = useState('');

  // Modal de Motivo de Status (obrigatório para Bloqueado TI, Bloqueado ADM, Pausado)
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    demand: DemandItem;
    nextStatus: DemandStatus;
  } | null>(null);
  const [statusReasonText, setStatusReasonText] = useState('');
  const [statusReasonError, setStatusReasonError] = useState('');

  const {
    tableRef,
    isCustomSized,
    sortState,
    toggleSort,
    toggleExpandColumn,
    resetWidths,
    startResize,
    getColStyle,
  } = useInteractiveTable(DEV_COLUMNS);

  const activeDeveloper = useMemo(
    () => developers.find((d) => d.id === selectedDevId) || developers[0],
    [developers, selectedDevId]
  );

  const activeDevId = activeDeveloper?.id || '';
  const isClosedDemand = (d: DemandItem) => d.status === 'Concluído' || d.status === 'Cancelado';

  const baseDevDemands = useMemo(
    () =>
      demands
        .filter((d) => d.responsavelId === activeDevId)
        .sort((a, b) => a.prioridade - b.prioridade),
    [demands, activeDevId]
  );

  const sortedDevDemands = useMemo(() => {
    return sortRowsByColumn(baseDevDemands.filter((d) => isClosedDemand(d) === showClosedDemands), sortState, (row, key) => {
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
        case 'motivoCorrecao':
          return row.motivoCorrecao === '-' ? '' : row.motivoCorrecao;
        case 'responsavelNome':
          return row.responsavelNome;
        case 'prioridade':
          return row.prioridade;
        case 'createdAtIso':
          return row.createdAtIso;
        case 'dataAlteracaoStatus':
          return row.statusUpdatedAtIso || '';
        case 'tempo':
          return row.dataAlteracaoStatus ? row.tempoDecorrido || '' : '';
        case 'status':
          return row.status;
        default:
          return '';
      }
    });
  }, [baseDevDemands, showClosedDemands, sortState]);

  const nonP0Count = useMemo(
    () =>
      baseDevDemands.filter(
        (d) => !(d.tipo === 'Manutenção' && d.prioridade === 0)
      ).length,
    [baseDevDemands]
  );

  const rankOptions = useMemo(() => {
    const maxRank = Math.max(1, nonP0Count, baseDevDemands.length);
    return Array.from({length: maxRank}, (_, idx) => idx + 1);
  }, [nonP0Count, baseDevDemands.length]);

  const devPendingRequests = useMemo(
    () =>
      priorityRequests.filter(
        (r) => r.responsavelId === activeDevId && r.status === 'Pendente'
      ),
    [priorityRequests, activeDevId]
  );

  const devHistoryRequests = useMemo(
    () =>
      priorityRequests.filter(
        (r) => r.responsavelId === activeDevId && r.status !== 'Pendente'
      ),
    [priorityRequests, activeDevId]
  );

  const handleOpenReasonModal = (demand: DemandItem) => {
    setReasonModalDemand(demand);
    const existingOpt = demand.tipo === 'Manutenção' && CORRECTION_REASON_OPTIONS.includes(demand.motivoCorrecao)
      ? demand.motivoCorrecao
      : '';
    setSelectedReasonOption(existingOpt);
    setReasonDescription(demand.tipo === 'Manutenção' ? (demand.motivoCorrecaoDetalhe || '') : (demand.motivoCorrecao === '-' ? '' : demand.motivoCorrecao));
    setReasonError('');
  };

  const handleConfirmReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModalDemand) return;
    if (reasonModalDemand.tipo === 'Manutenção' && !selectedReasonOption) {
      setReasonError('Selecione uma das opções de motivo de correção.');
      return;
    }
    if (reasonModalDemand.tipo === 'Manutenção' && !reasonDescription.trim()) {
      setReasonError('Descreva o motivo detalhado da correção.');
      return;
    }
    onUpdateCorrectionReason(
      reasonModalDemand.id,
      reasonModalDemand.tipo === 'Manutenção' ? selectedReasonOption : reasonDescription.trim(),
      reasonModalDemand.tipo === 'Manutenção' ? reasonDescription.trim() : ''
    );
    setReasonModalDemand(null);
  };

  const handleSelectStatus = (demand: DemandItem, nextStatus: DemandStatus) => {
    if (nextStatus === demand.status) return;
    if (STATUSES_REQUIRING_REASON.includes(nextStatus)) {
      setPendingStatusChange({demand, nextStatus});
      setStatusReasonText('');
      setStatusReasonError('');
      return;
    }
    onUpdateStatus(demand.id, nextStatus);
  };

  const handleConfirmStatusReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingStatusChange) return;
    if (!statusReasonText.trim()) {
      setStatusReasonError(
        `Descreva o motivo para definir "${pendingStatusChange.nextStatus}".`
      );
      return;
    }
    onUpdateStatus(
      pendingStatusChange.demand.id,
      pendingStatusChange.nextStatus,
      statusReasonText.trim()
    );
    setPendingStatusChange(null);
    setStatusReasonText('');
  };

  const handleConfirmEvaluation = (decision: 'Aprovado' | 'Rejeitado') => {
    if (!inspectingReq) return;
    if (decision === 'Rejeitado' && !observacaoDev.trim()) {
      setRejectError(
        'Descreva o motivo da rejeição para notificar o solicitante.'
      );
      return;
    }
    setRejectError('');
    onEvaluatePriorityRequest(inspectingReq.id, decision, observacaoDev);
    setInspectingReq(null);
    setObservacaoDev('');
  };

  const hasPendingPR = devPendingRequests.length > 0;

  if (!activeDeveloper) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Nenhum desenvolvedor cadastrado. Adicione um desenvolvedor em Configurações.
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row flex-1 min-h-0 md:h-full">
      {/* Menu 2 com nomes dos desenvolvedores igual às outras abas */}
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
              const isActive = activeDeveloper.id === dev.id;
              const devPendingCount = priorityRequests.filter(
                (r) => r.responsavelId === dev.id && r.status === 'Pendente'
              ).length;
              const devHasPendingPR = devPendingCount > 0;
              return (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => setSelectedDevId(dev.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-xs text-left flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-[#0F2B5B] text-white font-semibold shadow-xs'
                      : devHasPendingPR
                      ? 'text-red-700 bg-red-50/70 border border-red-200/80 hover:bg-red-100/70 font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <User
                      className={`h-3.5 w-3.5 shrink-0 ${
                        devHasPendingPR
                          ? isActive
                            ? 'text-red-300'
                            : 'text-red-600'
                          : 'opacity-75'
                      }`}
                    />
                    <span
                      className={`truncate ${
                        devHasPendingPR && isActive ? 'text-red-200' : ''
                      }`}
                    >
                      {dev.name}
                    </span>
                  </span>
                  {devHasPendingPR && (
                    <span
                      title={`${devPendingCount} Pull Request(s) pendente(s)`}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold shrink-0 ${
                        isActive
                          ? 'bg-red-500/25 text-red-200 border border-red-400/40'
                          : 'bg-red-100 text-red-700 border border-red-200'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                      {devPendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </aside>

      {/* Área Principal do Desenvolvedor */}
      <div className="flex-1 min-w-0 md:h-full md:overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8 space-y-5">
        <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">Desenvolvedor</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2"><select aria-label="Filtrar demandas por situação" value={showClosedDemands ? 'closed' : 'open'} onChange={(event) => setShowClosedDemands(event.target.value === 'closed')} className="h-8 px-3 text-xs border rounded-lg bg-white"><option value="open">Abertas</option><option value="closed">Encerradas</option></select>
            
            {isCustomSized && (
              <button
                type="button"
                onClick={resetWidths}
                className="h-8 inline-flex items-center px-2.5 text-xs font-medium text-slate-600 hover:text-[#0F2B5B] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Ajustar à tela
              </button>
            )}
            {baseDevDemands.length > 0 && (
              <button
                type="button"
                onClick={() => setBatchModalOpen(true)}
                className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:text-[#0F2B5B] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Ajustar em Lote
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAreasModal}
              className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Building2 className="h-3.5 w-3.5 text-[#0F2B5B]" />
              Adicionar ou alterar Categoria ({areas.length})
            </button>

            {/* Botão Pull Request: fica vermelho e pulsa levemente quando houver solicitação pendente para o dev */}
            <button
              type="button"
              onClick={() => setPullRequestOpen((prev) => !prev)}
              className={`h-8 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                hasPendingPR
                  ? 'bg-red-600 hover:bg-red-700 text-white border-red-700 shadow-xs animate-pr-attention'
                  : pullRequestOpen
                  ? 'bg-blue-50 text-[#0F2B5B] border-[#0F2B5B]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              <span>Pull Request</span>
              {hasPendingPR && (
                <span className="font-mono tabular-nums font-bold">
                  ({devPendingRequests.length})
                </span>
              )}
            </button>
          </div>
        </div>

        <div key={activeDeveloper.id} className="space-y-5 animate-panel-fade">
          {/* Tabela Principal do Desenvolvedor */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
            <div className={isCustomSized ? 'overflow-x-auto' : 'overflow-hidden'}>
              <table
                ref={tableRef}
                className={`${
                  isCustomSized ? 'w-max min-w-full' : 'w-full'
                } text-left border-collapse text-[11px] leading-tight table-fixed`}
              >
                <colgroup>
                  {DEV_COLUMNS.map((col) => (
                    <col key={col.key} style={getColStyle(col.key)} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-[#0F3470] text-white">
                    {DEV_COLUMNS.map((col) => (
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
                  {sortedDevDemands.length === 0 ? (
                    <tr>
                      <td
                        colSpan={DEV_COLUMNS.length}
                        className="py-10 text-center text-slate-500 text-xs"
                      >
                        Nenhuma demanda na fila de {activeDeveloper.name}.
                      </td>
                    </tr>
                  ) : (
                    sortedDevDemands.map((row, idx) => {
                      const allowsP0 = row.tipo === 'Manutenção';
                      const statusChangedAt = row.dataAlteracaoStatus || '';
                      const businessTime = statusChangedAt
                        ? row.tempoDecorrido ||
                          calculateBusinessDuration(
                            row.createdAtIso,
                            row.statusUpdatedAtIso
                          )
                        : '';
                      const hasMotivo =
                        row.motivoCorrecao && row.motivoCorrecao !== '-';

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
                          <td className="py-1 px-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenReasonModal(row)}
                              title={
                                hasMotivo
                                  ? `${row.motivoCorrecao}${
                                      row.motivoCorrecaoDetalhe
                                        ? ` — ${row.motivoCorrecaoDetalhe}`
                                        : ''
                                    }`
                                  : 'Clique para editar o motivo'
                              }
                              className={`w-full px-1.5 py-1 text-left text-[11px] rounded border transition-colors truncate ${
                                hasMotivo
                                  ? 'border-slate-300 bg-white text-slate-800 hover:border-[#0F2B5B]'
                                  : 'border-dashed border-slate-300 bg-slate-50/70 text-slate-400 hover:text-[#0F2B5B] hover:border-[#0F2B5B]'
                              }`}
                            >
                              {hasMotivo
                                ? row.motivoCorrecao
                                : 'Definir motivo...'}
                            </button>
                          </td>
                          <td className="py-1 px-1.5 whitespace-nowrap">
                            <select
                              value={row.responsavelId}
                              onChange={(e) =>
                                onUpdateDeveloper(
                                  row.id,
                                  e.target.value as DeveloperId
                                )
                              }
                              aria-label={`Responsável de ${row.titulo}`}
                              className="w-full px-1 py-1 text-[11px] bg-white border border-slate-300 rounded focus:outline-none focus:border-[#0F2B5B] cursor-pointer"
                            >
                              {developers.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.shortName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1 px-1.5 whitespace-nowrap">
                            <select
                              value={row.prioridade}
                              onChange={(e) =>
                                onUpdateSinglePriority(
                                  row.id,
                                  Number(e.target.value)
                                )
                              }
                              aria-label={`Prioridade de ${row.titulo}`}
                              className={`w-full px-1 py-1 text-[11px] font-mono tabular-nums font-bold border rounded focus:outline-none focus:border-[#0F2B5B] cursor-pointer ${
                                row.prioridade === 0
                                  ? 'border-orange-300 bg-orange-50 text-orange-800'
                                  : 'border-slate-300 bg-white text-[#0F2B5B]'
                              }`}
                            >
                              {allowsP0 && (
                                <option value={0}>
                                  {formatPriorityCode(0)}
                                </option>
                              )}
                              {rankOptions.map((rank) => (
                                <option key={rank} value={rank}>
                                  {formatPriorityCode(rank)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap truncate">
                            {formatCreationStamp(
                              row.createdAtIso,
                              row.dataCriacao
                            )}
                          </td>
                          <td className="py-1.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap truncate">
                            {statusChangedAt}
                          </td>
                          <td className="py-1.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap truncate">
                            {businessTime}
                          </td>
                          <td
                            className={`py-1 px-1.5 whitespace-nowrap ${getStatusCellStyle(
                              row.status
                            )}`}
                          >
                            <select
                              value={row.status}
                              onChange={(e) =>
                                handleSelectStatus(
                                  row,
                                  e.target.value as DemandStatus
                                )
                              }
                              aria-label={`Status de ${row.titulo}`}
                              className="w-full bg-transparent font-semibold text-[11px] focus:outline-none cursor-pointer"
                            >
                              {ALL_STATUSES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="text-slate-900 bg-white"
                                >
                                  {st}
                                </option>
                              ))}
                            </select>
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

          {/* Seção da Branch: aparece SOMENTE quando o dev clicar em "Pull Request", destacada suavemente abaixo da tabela */}
          {pullRequestOpen && (
            <section
              className={`rounded-lg border p-4 space-y-4 animate-panel-fade ${
                hasPendingPR
                  ? 'bg-emerald-50/45 border-emerald-200/90'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-emerald-700" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Branch de Prioridade · {activeDeveloper.name}
                  </h2>
                  {hasPendingPR && (
                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-700">
                      ({devPendingRequests.length} pendente
                      {devPendingRequests.length === 1 ? '' : 's'})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex p-1 bg-slate-200/80 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCommitViewMode('table')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        commitViewMode === 'table'
                          ? 'bg-white text-[#0F2B5B] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Tabela (Antes × Depois)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommitViewMode('diff')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        commitViewMode === 'diff'
                          ? 'bg-white text-[#0F2B5B] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <GitCommitHorizontal className="h-3.5 w-3.5" />
                      Diff
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPullRequestOpen(false)}
                    aria-label="Fechar Pull Request"
                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {devPendingRequests.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                  Nenhum Pull Request de prioridade pendente para{' '}
                  {activeDeveloper.name}.
                </div>
              ) : (
                <div className="space-y-4">
                  {devPendingRequests.map((req) => {
                    const simulation = simulateCommitQueue(baseDevDemands, req);
                    const changedIds = new Set(
                      req.items.map((i) => i.demandId)
                    );

                    return (
                      <div
                        key={req.id}
                        className="bg-white border border-slate-300 rounded-lg overflow-hidden shadow-xs"
                      >
                        <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-slate-700">
                            <GitBranch className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0" />
                            <span className="font-mono font-semibold text-[#0F2B5B] bg-white border border-slate-300 px-2 py-0.5 rounded">
                              prioridade/{activeDeveloper.id} → main
                            </span>
                            <span className="text-slate-400">·</span>
                            <span>
                              Commit por <strong>{req.solicitadoPor}</strong>
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums text-slate-500">
                              {req.criadoEm}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {req.items.length}{' '}
                              {req.items.length === 1
                                ? 'alteração'
                                : 'alterações'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setInspectingReq(req);
                              setObservacaoDev('');
                              setRejectError('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Ver OK / Avaliar
                          </button>
                        </div>

                        {commitViewMode === 'diff' ? (
                          <div className="divide-y divide-slate-200 font-mono text-xs">
                            {req.items.map((item) => {
                              const statusChanged =
                                item.statusSolicitado &&
                                item.statusAtual &&
                                item.statusSolicitado !== item.statusAtual;
                              return (
                                <div key={item.demandId}>
                                  <div className="px-4 py-1.5 bg-red-50/70 text-red-900 flex items-center justify-between gap-4">
                                    <span className="truncate">
                                      <span className="font-bold mr-2">-</span>
                                      <span className="font-semibold mr-2">
                                        #{item.activityId}
                                      </span>
                                      <span className="font-sans">
                                        {item.demandTitulo}
                                      </span>
                                      <span className="font-sans text-red-700/80 ml-2">
                                        ({item.pontoFocal})
                                      </span>
                                    </span>
                                    <span className="font-bold tabular-nums shrink-0 flex items-center gap-2">
                                      <span>
                                        {formatPriorityCode(item.prioridadeAtual)}
                                      </span>
                                      {statusChanged && (
                                        <span className="font-sans text-[11px]">
                                          · {item.statusAtual}
                                        </span>
                                      )}
                                    </span>
                                  </div>

                                  <div className="px-4 py-1.5 bg-emerald-50/70 text-emerald-900 flex items-center justify-between gap-4">
                                    <span className="truncate">
                                      <span className="font-bold mr-2">+</span>
                                      <span className="font-semibold mr-2">
                                        #{item.activityId}
                                      </span>
                                      <span className="font-sans">
                                        {item.demandTitulo}
                                      </span>
                                      <span className="font-sans text-emerald-700/80 ml-2">
                                        ({item.pontoFocal})
                                      </span>
                                    </span>
                                    <span className="font-bold tabular-nums shrink-0 flex items-center gap-2">
                                      <span>
                                        {formatPriorityCode(
                                          item.prioridadeSolicitada
                                        )}
                                      </span>
                                      {statusChanged && (
                                        <span
                                          className={`font-sans text-[11px] px-1.5 py-0.5 rounded ${
                                            item.statusSolicitado === 'Cancelado'
                                              ? 'bg-red-100 text-red-800'
                                              : 'bg-emerald-100 text-emerald-900'
                                          }`}
                                        >
                                          · {item.statusSolicitado}
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                            <div>
                              <div className="px-3 py-2 bg-red-50/50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-red-900">
                                <span>Como a tabela era (main)</span>
                                <span className="font-mono text-[11px] text-red-700">
                                  {activeDeveloper.shortName}
                                </span>
                              </div>
                              <table className="w-full text-left border-collapse text-[11px] table-fixed">
                                <thead>
                                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                    <th className="py-1.5 px-2.5 w-[16%]">
                                      ID
                                    </th>
                                    <th className="py-1.5 px-2.5 w-[56%]">
                                      Demanda
                                    </th>
                                    <th className="py-1.5 px-2.5 w-[28%] text-right">
                                      Prior. / Status
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {simulation.beforeRows.map((r) => {
                                    const isChanged = changedIds.has(r.id);
                                    return (
                                      <tr
                                        key={r.id}
                                        className={
                                          isChanged
                                            ? 'bg-red-50/60'
                                            : 'bg-white'
                                        }
                                      >
                                        <td className="py-1.5 px-2.5 font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap">
                                          #{r.activityId}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-slate-800 whitespace-nowrap truncate">
                                          {r.titulo}
                                        </td>
                                        <td className="py-1.5 px-2.5 font-mono tabular-nums font-bold text-right whitespace-nowrap truncate">
                                          <span
                                            className={
                                              isChanged
                                                ? 'text-red-700'
                                                : 'text-slate-700'
                                            }
                                          >
                                            {isChanged ? '- ' : ''}
                                            {formatPriorityCode(r.prioridade)}
                                          </span>
                                          <span className="font-sans font-normal text-[10px] text-slate-500 ml-1">
                                            {r.status}
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div>
                              <div className="px-3 py-2 bg-emerald-50/60 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-emerald-900">
                                <span>Como vai ficar (commit)</span>
                                <span className="font-mono text-[11px] text-emerald-700">
                                  {activeDeveloper.shortName}
                                </span>
                              </div>
                              <table className="w-full text-left border-collapse text-[11px] table-fixed">
                                <thead>
                                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                    <th className="py-1.5 px-2.5 w-[16%]">
                                      ID
                                    </th>
                                    <th className="py-1.5 px-2.5 w-[50%]">
                                      Demanda
                                    </th>
                                    <th className="py-1.5 px-2.5 w-[34%] text-right">
                                      Nova Prior. / Status
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {simulation.afterRows.map((r) => (
                                    <tr
                                      key={r.id}
                                      className={
                                        r.status === 'Cancelado'
                                          ? 'bg-red-50/50'
                                          : r.changed
                                          ? 'bg-emerald-50/70'
                                          : 'bg-white'
                                      }
                                    >
                                      <td className="py-1.5 px-2.5 font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap">
                                        #{r.activityId}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-slate-900 font-medium whitespace-nowrap truncate">
                                        {r.titulo}
                                      </td>
                                      <td className="py-1.5 px-2.5 font-mono tabular-nums font-bold text-right whitespace-nowrap truncate">
                                        {r.statusChanged ? (
                                          <span
                                            className={
                                              r.status === 'Cancelado'
                                                ? 'text-red-700 font-sans'
                                                : 'text-emerald-800 font-sans'
                                            }
                                          >
                                            + {r.status}
                                          </span>
                                        ) : r.changed ? (
                                          <span className="text-emerald-800">
                                            + {formatPriorityCode(r.prioridade)}{' '}
                                            <span className="text-[11px] font-normal text-emerald-700">
                                              (era{' '}
                                              {formatPriorityCode(
                                                r.previousPriority
                                              )}
                                              )
                                            </span>
                                          </span>
                                        ) : (
                                          <span className="text-slate-600">
                                            {formatPriorityCode(r.prioridade)}
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {devHistoryRequests.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    Histórico de Commits · {activeDeveloper.name} (
                    {devHistoryRequests.length})
                  </div>
                  <div className="divide-y divide-slate-100">
                    {devHistoryRequests.map((req) => (
                      <div
                        key={req.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              req.status === 'Aprovado'
                                ? 'bg-emerald-600'
                                : 'bg-red-600'
                            }`}
                          />
                          <span className="font-mono text-slate-600 truncate">
                            {req.items
                              .map((i) => {
                                const parts: string[] = [];
                                if (
                                  i.prioridadeAtual !== i.prioridadeSolicitada
                                ) {
                                  parts.push(
                                    `${formatPriorityCode(
                                      i.prioridadeAtual
                                    )} → ${formatPriorityCode(
                                      i.prioridadeSolicitada
                                    )}`
                                  );
                                }
                                if (
                                  i.statusSolicitado &&
                                  i.statusAtual &&
                                  i.statusSolicitado !== i.statusAtual
                                ) {
                                  parts.push(
                                    `${i.statusAtual} → ${i.statusSolicitado}`
                                  );
                                }
                                return `#${i.activityId} (${parts.join(', ')})`;
                              })
                              .join(', ')}
                          </span>
                          {req.observacaoDev && (
                            <span className="text-slate-500 truncate">
                              · {req.observacaoDev}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`font-semibold ${
                              req.status === 'Aprovado'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {req.status} ({req.avaliadoEm})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectingReq(req);
                              setRejectError('');
                            }}
                            className="text-slate-600 hover:text-[#0F2B5B] underline"
                          >
                            Ver
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Modal: Selecionar e Descrever Motivo de Correção (24 opções) */}
      {reasonModalDemand && (
        <div
          onClick={() => setReasonModalDemand(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden animate-popover-in"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Wrench className="h-4 w-4 text-[#0F2B5B]" />
                <span>
                  {reasonModalDemand.tipo === 'Manutenção' ? 'Motivo de Correção' : 'Motivo da Solicitação'} · #{reasonModalDemand.activityId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReasonModalDemand(null)}
                aria-label="Fechar"
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReason} className="p-5 space-y-4">
              <div className="text-xs text-slate-600">
                Demanda:{' '}
                <strong className="text-slate-900">
                  {reasonModalDemand.titulo}
                </strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {reasonModalDemand.tipo === 'Manutenção' && 'Motivo da Correção *'}
                </label>
                <select
                  hidden={reasonModalDemand.tipo !== 'Manutenção'} value={selectedReasonOption}
                  onChange={(e) => {
                    setSelectedReasonOption(e.target.value);
                    if (reasonError) setReasonError('');
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                >
                  <option value="">Selecione uma opção...</option>
                  {CORRECTION_REASON_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {reasonModalDemand.tipo === 'Manutenção' ? 'Descreva o motivo detalhado *' : 'Motivo da Solicitação'}
                </label>
                <textarea
                  rows={3}
                  value={reasonDescription}
                  onChange={(e) => {
                    setReasonDescription(e.target.value);
                    if (reasonError) setReasonError('');
                  }}
                  placeholder={reasonModalDemand.tipo === 'Manutenção' ? 'Descreva exatamente o que ocasionou a correção e o ajuste realizado...' : 'Apague e escreva o motivo da solicitação...'}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                />
              </div>

              {reasonError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  {reasonError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReasonModalDemand(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
                >
                  Salvar Motivo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Descrever Motivo Obrigatório para Bloqueado TI, Bloqueado ADM ou Pausado */}
      {pendingStatusChange && (
        <div
          onClick={() => setPendingStatusChange(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-popover-in"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="text-sm font-bold text-slate-900">
                Motivo — {pendingStatusChange.nextStatus}
              </div>
              <button
                type="button"
                onClick={() => setPendingStatusChange(null)}
                aria-label="Fechar"
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmStatusReason}
              className="p-5 space-y-4"
            >
              <div className="text-xs text-slate-600">
                Demanda{' '}
                <strong className="font-mono text-[#0F2B5B]">
                  #{pendingStatusChange.demand.activityId}
                </strong>{' '}
                · {pendingStatusChange.demand.titulo}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Descreva o motivo ({pendingStatusChange.nextStatus}) *
                </label>
                <textarea
                  rows={3}
                  autoFocus
                  value={statusReasonText}
                  onChange={(e) => {
                    setStatusReasonText(e.target.value);
                    if (statusReasonError) setStatusReasonError('');
                  }}
                  placeholder={`Explique por que a demanda está sendo marcada como "${pendingStatusChange.nextStatus}"...`}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                />
              </div>

              {statusReasonError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  {statusReasonError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPendingStatusChange(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
                >
                  Confirmar Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Inspeção do OK, Diff e Tabela Antes × Depois */}
      {inspectingReq && (
        <div
          onClick={() => setInspectingReq(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] animate-popover-in"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <GitBranch className="h-4 w-4 text-[#0F2B5B]" />
                <span>
                  prioridade/{inspectingReq.responsavelId} · por{' '}
                  {inspectingReq.solicitadoPor} ({inspectingReq.criadoEm})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectingReq(null)}
                aria-label="Fechar"
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200 font-mono text-xs">
                {inspectingReq.items.map((item) => {
                  const statusChanged =
                    item.statusSolicitado &&
                    item.statusAtual &&
                    item.statusSolicitado !== item.statusAtual;
                  return (
                    <div key={item.demandId}>
                      <div className="px-3 py-1.5 bg-red-50 text-red-900 flex items-center justify-between gap-2">
                        <span className="truncate">
                          - #{item.activityId}{' '}
                          <span className="font-sans">{item.demandTitulo}</span>
                        </span>
                        <span className="font-bold shrink-0 flex items-center gap-2">
                          <span>{formatPriorityCode(item.prioridadeAtual)}</span>
                          {statusChanged && (
                            <span className="font-sans text-[11px]">
                              · {item.statusAtual}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="px-3 py-1.5 bg-emerald-50 text-emerald-900 flex items-center justify-between gap-2">
                        <span className="truncate">
                          + #{item.activityId}{' '}
                          <span className="font-sans">{item.demandTitulo}</span>
                        </span>
                        <span className="font-bold shrink-0 flex items-center gap-2">
                          <span>
                            {formatPriorityCode(item.prioridadeSolicitada)}
                          </span>
                          {statusChanged && (
                            <span
                              className={`font-sans text-[11px] px-1.5 py-0.5 rounded ${
                                item.statusSolicitado === 'Cancelado'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              · {item.statusSolicitado}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-100">
                <div className="px-3 py-1.5 bg-white border-b border-slate-200 text-xs text-slate-600 truncate">
                  Anexo: {inspectingReq.printName}
                </div>
                {inspectingReq.printDataUrl.startsWith('data:image/') ? (
                  <img
                    src={inspectingReq.printDataUrl}
                    alt="Print do OK"
                    className="w-full max-h-80 object-contain bg-slate-900/5"
                  />
                ) : (
                  <div className="p-5 text-center text-xs text-slate-600 space-y-2">
                    <p>{inspectingReq.printName}</p>
                    <a
                      href={inspectingReq.printDataUrl}
                      download={inspectingReq.printName}
                      className="inline-block px-3 py-1.5 font-semibold text-[#0F2B5B] bg-white border border-slate-300 rounded hover:bg-slate-50"
                    >
                      Baixar anexo
                    </a>
                  </div>
                )}
              </div>

              {inspectingReq.status === 'Pendente' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Motivo / Observação (obrigatório ao rejeitar)
                  </label>
                  <input
                    type="text"
                    value={observacaoDev}
                    onChange={(e) => {
                      setObservacaoDev(e.target.value);
                      if (rejectError) setRejectError('');
                    }}
                    placeholder="Descreva o motivo em caso de rejeição..."
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-lg focus:outline-none ${
                      rejectError
                        ? 'border-red-500 ring-2 ring-red-200'
                        : 'border-slate-300 focus:border-[#0F2B5B]'
                    }`}
                  />
                  {rejectError && (
                    <p className="text-xs text-red-600 mt-1 font-medium">
                      {rejectError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-700">
                  <strong>{inspectingReq.status}</strong> em{' '}
                  {inspectingReq.avaliadoEm}
                  {inspectingReq.observacaoDev &&
                    ` · Motivo: ${inspectingReq.observacaoDev}`}
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setInspectingReq(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Fechar
              </button>

              {inspectingReq.status === 'Pendente' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleConfirmEvaluation('Rejeitado')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Rejeitar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmEvaluation('Aprovado')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aprovar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {batchModalOpen && (
        <AdjustPriorityModal
          developer={activeDeveloper}
          demands={baseDevDemands}
          accessRole="desenvolvedor"
          onClose={() => setBatchModalOpen(false)}
          onApplyAsDeveloper={onApplyDeveloperBatchPriorities}
          onSubmitAsGestor={() => {}}
        />
      )}
    </div>
  );
};

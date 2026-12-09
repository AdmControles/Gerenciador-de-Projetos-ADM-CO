import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Folder,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import {formatPriorityCode} from '../services/demandsService';
import {
  DemandItem,
  DemandKind,
  DemandStatus,
  Developer,
  DeveloperId,
  PortalUserSummary,
  PriorityChangeRequest,
} from '../types/portal';
import {
  InteractiveTh,
  TableColumnConfig,
  sortRowsByColumn,
  useInteractiveTable,
} from './ResizableSortableTable';

interface UserAreaOverviewProps {
  demands: DemandItem[];
  developers: Developer[];
  priorityRequests: PriorityChangeRequest[];
  currentUser?: PortalUserSummary | null;
  onSelectDemand: (demand: DemandItem) => void;
}

interface CatalogNode {
  kind: DemandKind;
  label: string;
}

const CATALOG_NODES: CatalogNode[] = [
  {kind: 'Novo', label: 'Novo'},
  {kind: 'Melhoria', label: 'Melhoria'},
  {kind: 'Manutenção', label: 'Correção'},
];

const REQUESTS_COLUMNS: TableColumnConfig[] = [
  {key: 'activityId', label: 'ID', initialWidth: 5, minWidth: 48, expandedWidth: 76},
  {
    key: 'titulo',
    label: 'Demanda',
    initialWidth: 14,
    minWidth: 100,
    expandedWidth: 320,
  },
  {
    key: 'categoria',
    label: 'Categoria',
    initialWidth: 10,
    minWidth: 80,
    expandedWidth: 240,
  },
  {
    key: 'necessidade',
    label: 'Necessidade',
    initialWidth: 22,
    minWidth: 120,
    expandedWidth: 420,
  },
  {
    key: 'createdAtIso',
    label: 'Criação',
    initialWidth: 10,
    minWidth: 88,
    expandedWidth: 135,
  },
  {
    key: 'dataAlteracaoStatus',
    label: 'Alt. Status',
    initialWidth: 10,
    minWidth: 88,
    expandedWidth: 135,
  },
  {
    key: 'responsavelNome',
    label: 'Desenvolvedor',
    initialWidth: 11,
    minWidth: 86,
    expandedWidth: 190,
  },
  {
    key: 'status',
    label: 'Status',
    initialWidth: 10,
    minWidth: 84,
    expandedWidth: 150,
  },
  {
    key: 'prioridade',
    label: 'Prioridade',
    initialWidth: 5,
    minWidth: 64,
    expandedWidth: 95,
  },
  {
    key: 'ver',
    label: 'Ver',
    initialWidth: 3,
    minWidth: 36,
    sortable: false,
    align: 'center',
  },
];

function getRequesterDescription(demand: DemandItem): string {
  if (demand.melhoriaManutencaoDetails?.descricaoDetalhada?.trim()) {
    return demand.melhoriaManutencaoDetails.descricaoDetalhada.trim();
  }
  if (demand.novoIndicadorDetails) {
    const parts = [
      demand.novoIndicadorDetails.regrasCalculoMetricas?.trim(),
      demand.novoIndicadorDetails.visoesAberturasGraficos?.trim(),
      demand.novoIndicadorDetails.fontesTabelasBricks?.trim(),
      demand.novoIndicadorDetails.filtrosNecessarios?.trim(),
      demand.novoIndicadorDetails.oQueSeraReaproveitado?.trim(),
    ].filter(Boolean);
    if (parts.length > 0) {
      return parts.join(' · ');
    }
  }
  if (demand.motivoCorrecao && demand.motivoCorrecao !== '-') {
    return demand.motivoCorrecao;
  }
  return '—';
}

function formatDateTimePtBr(createdAtIso: string, fallbackDate: string): string {
  const date = new Date(createdAtIso);
  if (Number.isNaN(date.getTime())) {
    return fallbackDate;
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${mins}`;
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

type RequestStatusFilter = 'todos' | 'aberto' | 'encerradas' | 'canceladas';

export const UserAreaOverview: React.FC<UserAreaOverviewProps> = ({
  demands,
  developers,
  priorityRequests,
  currentUser,
  onSelectDemand,
}) => {
  const [filterDrawerCollapsed, setFilterDrawerCollapsed] = useState(false);
  const [solicitanteQuery, setSolicitanteQuery] = useState<string>('');
  const [solicitanteDropdownOpen, setSolicitanteDropdownOpen] = useState(false);
  const solicitanteBoxRef = useRef<HTMLDivElement>(null);
  const [idFilter, setIdFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<RequestStatusFilter>('todos');
  const [expandedKinds, setExpandedKinds] = useState<DemandKind[]>([]);
  const [selectedKind, setSelectedKind] = useState<DemandKind | null>(null);
  const [selectedDevId, setSelectedDevId] = useState<DeveloperId | null>(null);

  const {
    tableRef,
    isCustomSized,
    sortState,
    toggleSort,
    toggleExpandColumn,
    resetWidths,
    startResize,
    getColStyle,
  } = useInteractiveTable(REQUESTS_COLUMNS);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        solicitanteBoxRef.current &&
        !solicitanteBoxRef.current.contains(event.target as Node)
      ) {
        setSolicitanteDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const solicitanteOptions = useMemo(() => {
    const names = new Set<string>();
    for (const d of demands) {
      if (d.solicitante?.trim()) names.add(d.solicitante.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [demands]);

  const matchingSolicitanteOptions = useMemo(() => {
    const q = solicitanteQuery.trim().toLowerCase();
    if (!q) return solicitanteOptions;
    return solicitanteOptions.filter((name) => name.toLowerCase().includes(q));
  }, [solicitanteOptions, solicitanteQuery]);

  const searchFilteredDemands = useMemo(() => {
    const normalizedSolicitanteQuery = solicitanteQuery.trim().toLowerCase();
    const normalizedIdQuery = idFilter.trim().replace(/^#/, '').toLowerCase();
    return demands.filter((d) => {
      if (
        normalizedSolicitanteQuery &&
        !d.solicitante.toLowerCase().includes(normalizedSolicitanteQuery)
      ) {
        return false;
      }
      if (
        normalizedIdQuery &&
        !String(d.activityId).toLowerCase().includes(normalizedIdQuery)
      ) {
        return false;
      }
      return true;
    });
  }, [demands, solicitanteQuery, idFilter]);

  const statusCounts = useMemo(() => {
    let aberto = 0;
    let encerradas = 0;
    let canceladas = 0;
    for (const d of searchFilteredDemands) {
      if (d.status === 'Concluído') encerradas += 1;
      else if (d.status === 'Cancelado') canceladas += 1;
      else aberto += 1;
    }
    return {aberto, encerradas, canceladas, todos: searchFilteredDemands.length};
  }, [searchFilteredDemands]);

  const baseFilteredDemands = useMemo(() => {
    return searchFilteredDemands.filter((d) => {
      if (statusFilter === 'aberto') {
        return d.status !== 'Concluído' && d.status !== 'Cancelado';
      }
      if (statusFilter === 'encerradas') {
        return d.status === 'Concluído';
      }
      if (statusFilter === 'canceladas') {
        return d.status === 'Cancelado';
      }
      return true;
    });
  }, [searchFilteredDemands, statusFilter]);

  const latestApprovalByDemandId = useMemo(() => {
    const map = new Map<
      string,
      {
        status: 'Aprovado' | 'Rejeitado';
        observacaoDev?: string;
        avaliadoEm?: string;
        prioridadeSolicitada: number;
      }
    >();
    for (const req of priorityRequests) {
      if (req.status === 'Pendente') continue;
      for (const item of req.items) {
        if (!map.has(item.demandId)) {
          map.set(item.demandId, {
            status: req.status,
            observacaoDev: req.observacaoDev,
            avaliadoEm: req.avaliadoEm,
            prioridadeSolicitada: item.prioridadeSolicitada,
          });
        }
      }
    }
    return map;
  }, [priorityRequests]);

  const catalogTree = useMemo(() => {
    return CATALOG_NODES.map((node) => {
      const ofKind = baseFilteredDemands.filter((d) => d.tipo === node.kind);
      const devsWithDemands = developers
        .map((dev) => ({
          dev,
          count: ofKind.filter((d) => d.responsavelId === dev.id).length,
        }))
        .filter((entry) => entry.count > 0);

      return {
        ...node,
        totalCount: ofKind.length,
        devsWithDemands,
      };
    });
  }, [baseFilteredDemands, developers]);

  const hasActiveFilter =
    selectedKind !== null ||
    statusFilter !== 'todos' ||
    solicitanteQuery.trim() !== '' ||
    idFilter.trim() !== '';

  const baseResultDemands = useMemo(() => {
    if (!hasActiveFilter) return [];
    return baseFilteredDemands
      .filter((d) => {
        if (selectedKind && d.tipo !== selectedKind) return false;
        if (selectedDevId && d.responsavelId !== selectedDevId) return false;
        return true;
      })
      .sort((a, b) => b.activityId - a.activityId);
  }, [baseFilteredDemands, hasActiveFilter, selectedKind, selectedDevId]);

  const filteredDemands = useMemo(() => {
    return sortRowsByColumn(baseResultDemands, sortState, (row, key) => {
      switch (key) {
        case 'activityId':
          return row.activityId;
        case 'titulo':
          return row.titulo;
        case 'categoria':
          return row.categoria;
        case 'necessidade':
          return getRequesterDescription(row);
        case 'createdAtIso':
          return row.createdAtIso;
        case 'dataAlteracaoStatus':
          return row.statusUpdatedAtIso || '';
        case 'responsavelNome':
          return row.responsavelNome;
        case 'status':
          return row.status;
        case 'prioridade':
          return row.prioridade;
        default:
          return '';
      }
    });
  }, [baseResultDemands, sortState]);

  const handleToggleKind = (kind: DemandKind) => {
    const isExpanded = expandedKinds.includes(kind);
    if (isExpanded) {
      setExpandedKinds((prev) => prev.filter((k) => k !== kind));
    } else {
      setExpandedKinds((prev) => [...prev, kind]);
    }
    setSelectedKind(kind);
    setSelectedDevId(null);
  };

  const handleSelectDev = (kind: DemandKind, devId: DeveloperId) => {
    if (!expandedKinds.includes(kind)) {
      setExpandedKinds((prev) => [...prev, kind]);
    }
    setSelectedKind(kind);
    setSelectedDevId(devId);
  };

  const handleClearSelection = () => {
    setSolicitanteQuery('');
    setSolicitanteDropdownOpen(false);
    setIdFilter('');
    setStatusFilter('todos');
    setSelectedKind(null);
    setSelectedDevId(null);
  };

  const activeKindLabel =
    CATALOG_NODES.find((n) => n.kind === selectedKind)?.label || '';
  const activeDevName = selectedDevId
    ? developers.find((d) => d.id === selectedDevId)?.name || ''
    : '';

  return (
    <div className="flex flex-col md:flex-row flex-1 min-h-0 md:h-full">
      {/* Menu 2 fixo na altura do painel */}
      <aside
        aria-label="Filtros de Solicitações"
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
          className={`px-3 py-2.5 border-b border-slate-200 flex items-center ${
            filterDrawerCollapsed ? 'justify-center' : 'justify-end'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilterDrawerCollapsed((prev) => !prev);
            }}
            title={filterDrawerCollapsed ? 'Expandir filtros' : 'Minimizar filtros'}
            aria-label={
              filterDrawerCollapsed ? 'Expandir filtros' : 'Minimizar filtros'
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
          <div className="p-2.5 flex-1 overflow-y-auto space-y-3">
            <div className="space-y-2 pb-2.5 border-b border-slate-200">
              <div ref={solicitanteBoxRef} className="relative">
                <label
                  htmlFor="solicitacoes-filtro-solicitante"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Solicitante
                </label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="solicitacoes-filtro-solicitante"
                    type="text"
                    value={solicitanteQuery}
                    onFocus={() => setSolicitanteDropdownOpen(true)}
                    onChange={(e) => {
                      setSolicitanteQuery(e.target.value);
                      setSolicitanteDropdownOpen(true);
                    }}
                    placeholder="Pesquisar ou escrever nome..."
                    autoComplete="off"
                    className="w-full pl-7 pr-12 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    {solicitanteQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSolicitanteQuery('');
                          setSolicitanteDropdownOpen(true);
                        }}
                        aria-label="Limpar pesquisa de solicitante"
                        className="p-0.5 text-slate-400 hover:text-slate-700 rounded"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSolicitanteDropdownOpen((prev) => !prev)
                      }
                      aria-label="Listar solicitantes"
                      className="p-0.5 text-slate-400 hover:text-slate-700 rounded"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {solicitanteDropdownOpen && (
                  <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-44 overflow-y-auto">
                    {matchingSolicitanteOptions.length === 0 ? (
                      <div className="px-2.5 py-2 text-[11px] text-slate-500">
                        {solicitanteOptions.length === 0
                          ? 'Nenhum solicitante cadastrado.'
                          : 'Nenhum solicitante correspondente.'}
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {solicitanteQuery.trim() && (
                          <li>
                            <button
                              type="button"
                              onClick={() => {
                                setSolicitanteQuery('');
                                setSolicitanteDropdownOpen(false);
                              }}
                              className="w-full px-2.5 py-1.5 text-left text-[11px] text-slate-500 hover:bg-slate-50"
                            >
                              Todos os solicitantes
                            </button>
                          </li>
                        )}
                        {matchingSolicitanteOptions.map((name) => (
                          <li key={name}>
                            <button
                              type="button"
                              onClick={() => {
                                setSolicitanteQuery(name);
                                setSolicitanteDropdownOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 text-left text-xs truncate transition-colors ${
                                solicitanteQuery.trim().toLowerCase() ===
                                name.toLowerCase()
                                  ? 'bg-blue-50 text-[#0F2B5B] font-semibold'
                                  : 'text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              {name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="solicitacoes-filtro-id"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  ID da solicitação
                </label>
                <input
                  id="solicitacoes-filtro-id"
                  type="text"
                  value={idFilter}
                  onChange={(e) => setIdFilter(e.target.value)}
                  placeholder="Ex: 6001"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Situação
                </span>
                <div className="grid grid-cols-1 gap-1">
                  {(
                    [
                      {
                        key: 'aberto',
                        label: 'Em aberto',
                        count: statusCounts.aberto,
                      },
                      {
                        key: 'encerradas',
                        label: 'Encerradas',
                        count: statusCounts.encerradas,
                      },
                      {
                        key: 'canceladas',
                        label: 'Canceladas',
                        count: statusCounts.canceladas,
                      },
                    ] as const
                  ).map((opt) => {
                    const isSelected = statusFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setStatusFilter((prev) =>
                            prev === opt.key ? 'todos' : opt.key
                          )
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left border transition-colors ${
                          isSelected
                            ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span
                          className={`font-mono tabular-nums text-[11px] shrink-0 ${
                            isSelected ? 'text-blue-200' : 'text-slate-400'
                          }`}
                        >
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              {catalogTree.map((branch) => {
                const isExpanded = expandedKinds.includes(branch.kind);
                const isSelectedKind =
                  selectedKind === branch.kind && selectedDevId === null;

                return (
                  <div key={branch.kind} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleKind(branch.kind)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors ${
                        isSelectedKind
                          ? 'bg-[#0F2B5B] text-white font-semibold'
                          : selectedKind === branch.kind
                          ? 'bg-blue-50 text-[#0F2B5B] font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        )}
                        {isExpanded ? (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-90" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 shrink-0 opacity-90" />
                        )}
                        <span className="truncate">{branch.label}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums text-[11px] shrink-0 ${
                          isSelectedKind ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        {branch.totalCount}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="ml-4 pl-2.5 border-l border-slate-200 space-y-0.5 py-0.5">
                        {branch.devsWithDemands.length === 0 ? (
                          <div className="px-2 py-1.5 text-[11px] text-slate-400 italic">
                            Sem demandas cadastradas
                          </div>
                        ) : (
                          branch.devsWithDemands.map(({dev, count}) => {
                            const isDevSelected =
                              selectedKind === branch.kind &&
                              selectedDevId === dev.id;
                            return (
                              <button
                                key={dev.id}
                                type="button"
                                onClick={() =>
                                  handleSelectDev(branch.kind, dev.id)
                                }
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-left transition-colors ${
                                  isDevSelected
                                    ? 'bg-[#0F2B5B] text-white font-semibold'
                                    : 'text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <User className="h-3 w-3 shrink-0 opacity-75" />
                                  <span className="truncate">{dev.name}</span>
                                </span>
                                <span
                                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                                    isDevSelected
                                      ? 'text-blue-200'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {count}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {hasActiveFilter && (
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Conteúdo Principal com scroll independente */}
      <div className="flex-1 min-w-0 md:h-full md:overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8 space-y-4">
        {currentUser && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
            <span>
              <strong className="text-slate-900">{currentUser.name}</strong>{' '}
              <span className="text-slate-500">({currentUser.email})</span>
            </span>
            <span className="font-medium text-[#0F2B5B]">
              {currentUser.masterView
                ? `Visualização Master · ${currentUser.groupName}`
                : `Visão Individual · Somente o que você cadastrou`}
            </span>
          </div>
        )}
        {!hasActiveFilter ? (
          <div className="h-full min-h-[320px] flex items-center justify-center animate-panel-fade">
            <p className="text-sm text-slate-500 text-center max-w-md">
              Filtre por <strong>Solicitante</strong>, <strong>ID</strong> ou
              selecione uma pasta ao lado (<strong>Novo</strong>,{' '}
              <strong>Melhoria</strong> ou <strong>Correção</strong>) para
              visualizar as solicitações.
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-panel-fade">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h1 className="text-lg font-bold text-slate-900">
                Minhas Solicitações
                {statusFilter === 'aberto'
                  ? ' · Em aberto'
                  : statusFilter === 'encerradas'
                  ? ' · Encerradas'
                  : statusFilter === 'canceladas'
                  ? ' · Canceladas'
                  : ''}
                {activeKindLabel ? ` · ${activeKindLabel}` : ''}
                {activeDevName ? ` · ${activeDevName}` : ''}
                {solicitanteQuery.trim() ? ` · ${solicitanteQuery.trim()}` : ''}
                {idFilter.trim() ? ` · #${idFilter.trim().replace(/^#/, '')}` : ''}
              </h1>
              <div className="flex items-center gap-2.5">
                {isCustomSized && (
                  <button
                    type="button"
                    onClick={resetWidths}
                    className="h-7 inline-flex items-center px-2.5 text-xs font-medium text-slate-600 hover:text-[#0F2B5B] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Ajustar à tela
                  </button>
                )}
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {filteredDemands.length}{' '}
                  {filteredDemands.length === 1 ? 'demanda' : 'demandas'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
              <div className={isCustomSized ? 'overflow-x-auto' : 'overflow-hidden'}>
                <table
                  ref={tableRef}
                  className={`${
                    isCustomSized ? 'w-max min-w-full' : 'w-full'
                  } text-left border-collapse text-[11px] leading-tight table-fixed`}
                >
                  <colgroup>
                    {REQUESTS_COLUMNS.map((col) => (
                      <col key={col.key} style={getColStyle(col.key)} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="bg-[#0F3470] text-white">
                      {REQUESTS_COLUMNS.map((col) => (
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
                    {filteredDemands.length === 0 ? (
                      <tr>
                        <td
                          colSpan={REQUESTS_COLUMNS.length}
                          className="py-10 px-4 text-center text-slate-500 text-xs"
                        >
                          Nenhuma solicitação encontrada para este filtro.
                        </td>
                      </tr>
                    ) : (
                      filteredDemands.map((row, idx) => {
                        const decision = latestApprovalByDemandId.get(row.id);
                        const decisionTitle = decision
                          ? decision.status === 'Aprovado'
                            ? `Alteração para ${formatPriorityCode(
                                decision.prioridadeSolicitada
                              )} aprovada`
                            : `Alteração para ${formatPriorityCode(
                                decision.prioridadeSolicitada
                              )} rejeitada${
                                decision.observacaoDev
                                  ? ` — Motivo: ${decision.observacaoDev}`
                                  : ''
                              }`
                          : '';

                        const requesterNeed = getRequesterDescription(row);
                        const altStatusText = row.dataAlteracaoStatus || '—';

                        return (
                          <tr
                            key={row.id}
                            onClick={() => onSelectDemand(row)}
                            className={`${
                              idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                            } hover:bg-blue-50/50 cursor-pointer transition-colors`}
                          >
                            <td className="py-1.5 px-2 font-mono tabular-nums font-bold text-[#0F2B5B] whitespace-nowrap truncate">
                              #{row.activityId}
                            </td>
                            <td
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandColumn('titulo');
                              }}
                              className="py-1.5 px-2 font-semibold text-slate-900 whitespace-nowrap truncate hover:text-[#0F2B5B]"
                              title={
                                decision
                                  ? `${row.titulo} · ${decisionTitle}`
                                  : `${row.titulo} (clique para expandir/recolher)`
                              }
                            >
                              <span className="inline-flex items-center gap-1.5 max-w-full">
                                <span className="truncate">{row.titulo}</span>
                                {decision && (
                                  <span
                                    title={decisionTitle}
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      decision.status === 'Rejeitado'
                                        ? 'bg-red-600'
                                        : 'bg-emerald-600'
                                    }`}
                                  />
                                )}
                              </span>
                            </td>
                            <td
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandColumn('categoria');
                              }}
                              className="py-1.5 px-2 text-slate-700 whitespace-nowrap truncate hover:text-[#0F2B5B]"
                              title={`${row.categoria} (clique para expandir/recolher)`}
                            >
                              {row.categoria}
                            </td>
                            <td
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandColumn('necessidade');
                              }}
                              className="py-1.5 px-2 text-slate-700 whitespace-nowrap truncate hover:text-[#0F2B5B]"
                              title={`${requesterNeed} (clique para expandir/recolher)`}
                            >
                              {requesterNeed}
                            </td>
                            <td className="py-1.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap truncate">
                              {formatDateTimePtBr(
                                row.createdAtIso,
                                row.dataCriacao
                              )}
                            </td>
                            <td
                              className="py-1.5 px-2 font-mono tabular-nums text-slate-600 whitespace-nowrap truncate"
                              title={
                                altStatusText !== '—'
                                  ? `Última alteração de status em ${altStatusText}`
                                  : 'Sem alteração de status registrada'
                              }
                            >
                              {altStatusText}
                            </td>
                            <td
                              className="py-1.5 px-2 text-slate-800 font-medium whitespace-nowrap truncate"
                              title={row.responsavelNome}
                            >
                              {row.responsavelNome}
                            </td>
                            <td
                              className={`py-1.5 px-2 font-semibold whitespace-nowrap truncate ${getStatusCellStyle(
                                row.status
                              )}`}
                              title={row.status}
                            >
                              {row.status}
                            </td>
                            <td className="py-1.5 px-2 font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap truncate">
                              <span className="inline-flex items-center gap-1.5">
                                {decision && (
                                  <span
                                    title={decisionTitle}
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      decision.status === 'Rejeitado'
                                        ? 'bg-red-600'
                                        : 'bg-emerald-600'
                                    }`}
                                  />
                                )}
                                <span>{formatPriorityCode(row.prioridade)}</span>
                              </span>
                            </td>
                            <td
                              className="py-1.5 px-1 text-center whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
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
    </div>
  );
};

import React, {type FormEvent, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  MousePointerClick,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {PANEL_CATEGORIES} from '../data/panelCatalog';
import {verifyDeletePasswordWithServer} from '../services/accessAuth';
import {
  formatPriorityCode,
  getConclusionLogFields,
  getLogStatusGroup,
} from '../services/demandsService';
import {
  BusinessArea,
  DemandItem,
  DemandKind,
  DemandLogEntry,
  DemandStatus,
  Developer,
  DeveloperId,
} from '../types/portal';
import {
  InteractiveTh,
  TableColumnConfig,
  sortRowsByColumn,
  useInteractiveTable,
} from './ResizableSortableTable';

interface LogsViewProps {
  logs: DemandLogEntry[];
  demands: DemandItem[];
  developers: Developer[];
  areas: BusinessArea[];
  authToken: string | null;
  onUpdateDemandDetails: (
    activityId: number,
    updates: {
      titulo: string;
      categoria: string;
      pontoFocal: string;
      tipo: DemandKind;
    }
  ) => boolean;
  onDeleteDemandById: (activityId: number) => boolean;
  onDeleteLogRow: (logId: string) => Promise<boolean>;
}

type DeleteTarget =
  | {kind: 'line'; logId: string; logNumber: number; activityId: number}
  | {kind: 'demand'; activityId: number; titulo: string};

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

const LOGS_COLUMNS: TableColumnConfig[] = [
  {key: 'responsavelNome', label: 'Responsável', initialWidth: 7, minWidth: 90, expandedWidth: 200},
  {key: 'activityId', label: 'Activity ID', initialWidth: 5, minWidth: 72, expandedWidth: 88},
  {key: 'logId', label: 'Log ID', initialWidth: 5, minWidth: 72, expandedWidth: 86},
  {key: 'acao', label: 'Ação', initialWidth: 6, minWidth: 76, expandedWidth: 160},
  {key: 'status', label: 'Status', initialWidth: 7, minWidth: 100, expandedWidth: 150},
  {key: 'data', label: 'Data', initialWidth: 8, minWidth: 130, expandedWidth: 160},
  {key: 'categoria', label: 'Categoria', initialWidth: 8, minWidth: 100, expandedWidth: 250},
  {key: 'tipo', label: 'Tipo', initialWidth: 5, minWidth: 72, expandedWidth: 96},
  {key: 'motivoCorrecao', label: 'Motivo de Correção', initialWidth: 9, minWidth: 100, expandedWidth: 240},
  {key: 'titulo', label: 'Título', initialWidth: 9, minWidth: 110, expandedWidth: 320},
  {key: 'detalhes', label: 'Detalhes', initialWidth: 8, minWidth: 100, expandedWidth: 340},
  {key: 'observacoes', label: 'Observações', initialWidth: 8, minWidth: 100, expandedWidth: 360},
  {key: 'dataInicial', label: 'Data Inicial', initialWidth: 7, minWidth: 120, expandedWidth: 160},
  {key: 'diasPrevistos', label: 'Dias Previstos', initialWidth: 5, minWidth: 90, expandedWidth: 110, align: 'right'},
  {key: 'dataCriacao', label: 'Data Criação', initialWidth: 8, minWidth: 120, expandedWidth: 160},
  {key: 'wasValid', label: 'was_valid', initialWidth: 4, minWidth: 72, expandedWidth: 86},
  {key: 'dezDias', label: 'dez_dias', initialWidth: 4, minWidth: 72, expandedWidth: 86},
  {key: 'wasBlock', label: 'was_block', initialWidth: 4, minWidth: 72, expandedWidth: 86},
  {key: 'dataRef', label: 'data_ref', initialWidth: 7, minWidth: 100, expandedWidth: 130},
  {key: 'activityIdTxt', label: 'Activity ID txt', initialWidth: 5, minWidth: 90, expandedWidth: 110},
  {key: 'maxLogId', label: 'MaxLogID', initialWidth: 5, minWidth: 80, expandedWidth: 100},
  {key: 'statusAtual', label: 'Status Atual', initialWidth: 7, minWidth: 100, expandedWidth: 150},
  {key: 'statusGrupo', label: 'Status Grupo', initialWidth: 7, minWidth: 100, expandedWidth: 140},
  {key: 'ordemPrioridade', label: 'Ordem Prioridade', initialWidth: 5, minWidth: 96, expandedWidth: 120, align: 'right'},
  {key: 'prioridade', label: 'Prioridade', initialWidth: 5, minWidth: 82, expandedWidth: 96, align: 'center'},
  {key: 'dataConclusaoRef', label: 'Data Conclusão Ref', initialWidth: 8, minWidth: 130, expandedWidth: 170},
  {key: 'dataConclusao', label: 'Data Conclusão', initialWidth: 8, minWidth: 120, expandedWidth: 160},
  {key: 'pontoFocal', label: 'Ponto Focal', initialWidth: 7, minWidth: 100, expandedWidth: 200},
  {key: 'possuiForms', label: 'Possui forms?', initialWidth: 5, minWidth: 90, expandedWidth: 110},
];

function getStatusBadgeStyle(status: DemandStatus): string {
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

function getLogColumnValue(log: DemandLogEntry, key: string): string | number {
  switch (key) {
    case 'responsavelNome': return log.responsavelNome;
    case 'activityId': return log.activityId;
    case 'logId': return log.logId;
    case 'acao': return log.acao;
    case 'status': return log.status;
    case 'data': return log.data;
    case 'categoria': return log.categoria;
    case 'tipo': return log.tipo;
    case 'motivoCorrecao': return log.motivoCorrecao || '';
    case 'titulo': return log.titulo;
    case 'detalhes': return log.detalhes;
    case 'observacoes': return log.observacoes;
    case 'dataInicial': return log.dataInicial || '';
    case 'diasPrevistos': return log.diasPrevistos;
    case 'dataCriacao': return log.dataCriacao || '';
    case 'wasValid': return log.wasValid ?? 1;
    case 'dezDias': return log.dezDias || (log.diasPrevistos >= 10 ? 'Sim' : 'Não');
    case 'wasBlock': return log.wasBlock ?? (log.status === 'Bloqueado TI' || log.status === 'Bloqueado ADM' ? 1 : 0);
    case 'dataRef': return log.dataRef || log.data.split(' ')[0];
    case 'activityIdTxt': return log.activityIdTxt || String(log.activityId);
    case 'maxLogId': return log.maxLogId ?? log.logId;
    case 'statusAtual': return log.statusAtual || log.status;
    case 'statusGrupo': return log.statusGrupo || getLogStatusGroup(log.status);
    case 'ordemPrioridade': return log.ordemPrioridade ?? (Number.parseInt(log.prioridade.replace('P', ''), 10) || 0);
    case 'prioridade': return log.prioridade;
    case 'dataConclusaoRef': return log.dataConclusaoRef || '';
    case 'dataConclusao': return log.dataConclusao || '';
    case 'pontoFocal': return log.pontoFocal;
    case 'possuiForms': return log.possuiForms || '';
    default: return '';
  }
}

export const LogsView: React.FC<LogsViewProps> = ({
  logs,
  demands,
  developers,
  areas,
  authToken,
  onUpdateDemandDetails,
  onDeleteDemandById,
  onDeleteLogRow,
}) => {
  const [filterDrawerCollapsed, setFilterDrawerCollapsed] = useState(false);
  const [selectedDev, setSelectedDev] = useState<DeveloperId | 'ALL'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<DemandStatus | 'ALL'>(
    'ALL'
  );
  const [searchTerm, setSearchTerm] = useState('');

  // Seleção de linha do log para editar/excluir linha ou demanda correspondente
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedCategory, setEditedCategory] = useState('');
  const [editedPontoFocal, setEditedPontoFocal] = useState('');
  const [editedTipo, setEditedTipo] = useState<DemandKind>('Novo');
  const [demandError, setDemandError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // Fluxo de exclusão em duas etapas: revalidação de senha -> confirmação permanente
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteStep, setDeleteStep] = useState<'password' | 'confirm'>(
    'password'
  );
  const [deletePassword, setDeletePassword] = useState('');
  const [deletePasswordError, setDeletePasswordError] = useState<string | null>(
    null
  );
  const [deletePasswordChecking, setDeletePasswordChecking] = useState(false);

  const {
    tableRef,
    isCustomSized,
    sortState,
    toggleSort,
    toggleExpandColumn,
    resetWidths,
    startResize,
    getColStyle,
  } = useInteractiveTable(LOGS_COLUMNS);

  const demandByActivityId = useMemo(() => {
    const map = new Map<number, DemandItem>();
    for (const d of demands) {
      map.set(d.activityId, d);
    }
    return map;
  }, [demands]);

  const enrichedLogs = useMemo(() => {
    const maxLogIds = new Map<number, number>();
    const latestLogs = new Map<number, DemandLogEntry>();
    const registrationDates = new Map<number, string>();
    for (const log of logs) {
      maxLogIds.set(log.activityId, Math.max(maxLogIds.get(log.activityId) || 0, log.logId));
      const latest = latestLogs.get(log.activityId);
      if (!latest || log.logId > latest.logId) latestLogs.set(log.activityId, log);
      if (log.acao === 'Cadastrar' && !registrationDates.has(log.activityId)) {
        const dateParts = log.data.split(' ')[0].split('/');
        if (dateParts.length === 3) {
          const year = dateParts[2].length === 2 ? '20' + dateParts[2] : dateParts[2];
          registrationDates.set(log.activityId, dateParts[0] + '/' + dateParts[1] + '/' + year + ' 00:00:00');
        }
      }
    }

    return logs.map((log) => {
      const demand = demandByActivityId.get(log.activityId);
      const latest = latestLogs.get(log.activityId);
      const currentStatus = demand?.status || latest?.status || log.status;
      const completionDate = currentStatus === 'Concluído'
        ? demand?.dataConclusao || (latest?.status === 'Concluído' ? latest.data : '')
        : '';
      const conclusionFields = getConclusionLogFields(currentStatus, completionDate);
      const priorityOrder = Number.parseInt(log.prioridade.replace('P', ''), 10);
      return {
        ...log,
        dataInicial: log.dataInicial || '',
        dataCriacao: log.dataCriacao || (demand?.dataCriacao ? demand.dataCriacao + ' 00:00:00' : registrationDates.get(log.activityId) || ''),
        wasValid: log.wasValid ?? 1,
        dezDias: log.dezDias || (log.diasPrevistos >= 10 ? 'Sim' : 'Não'),
        wasBlock: log.wasBlock ?? (log.status === 'Bloqueado TI' || log.status === 'Bloqueado ADM' ? 1 : 0),
        dataRef: log.dataRef || log.data.split(' ')[0],
        activityIdTxt: log.activityIdTxt || String(log.activityId),
        maxLogId: maxLogIds.get(log.activityId) || log.logId,
        statusAtual: currentStatus,
        statusGrupo: getLogStatusGroup(currentStatus),
        ordemPrioridade: log.ordemPrioridade ?? (Number.isNaN(priorityOrder) ? 0 : priorityOrder),
        dataConclusaoRef: conclusionFields.dataConclusaoRef,
        dataConclusao: conclusionFields.dataConclusao,
        possuiForms: log.possuiForms || (demand ? (demand.possuiForms ? 'Sim' : 'Não') : ''),
      };
    });
  }, [logs, demandByActivityId]);

  const searchMatchedLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return enrichedLogs;
    return enrichedLogs.filter((l) =>
      LOGS_COLUMNS.some((col) =>
        String(getLogColumnValue(l, col.key)).toLowerCase().includes(q)
      )
    );
  }, [enrichedLogs, searchTerm]);

  const devCounts = useMemo(() => {
    const map = new Map<DeveloperId, number>();
    for (const dev of developers) {
      map.set(dev.id, 0);
    }
    for (const l of searchMatchedLogs) {
      if (selectedStatus !== 'ALL' && l.status !== selectedStatus) continue;
      map.set(l.responsavelId, (map.get(l.responsavelId) || 0) + 1);
    }
    return map;
  }, [developers, searchMatchedLogs, selectedStatus]);

  const statusCounts = useMemo(() => {
    const map = new Map<DemandStatus, number>();
    for (const st of ALL_STATUSES) {
      map.set(st, 0);
    }
    for (const l of searchMatchedLogs) {
      if (selectedDev !== 'ALL' && l.responsavelId !== selectedDev) continue;
      map.set(l.status, (map.get(l.status) || 0) + 1);
    }
    return map;
  }, [searchMatchedLogs, selectedDev]);

  const baseFilteredLogs = useMemo(() => {
    return [...searchMatchedLogs]
      .filter((l) => {
        if (selectedDev !== 'ALL' && l.responsavelId !== selectedDev) {
          return false;
        }
        if (selectedStatus !== 'ALL' && l.status !== selectedStatus) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.logId - a.logId);
  }, [searchMatchedLogs, selectedDev, selectedStatus]);

  const filteredLogs = useMemo(() => {
    return sortRowsByColumn(baseFilteredLogs, sortState, (row, key) =>
      getLogColumnValue(row, key)
    );
  }, [baseFilteredLogs, sortState]);

  const hasActiveFilters =
    selectedDev !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    searchTerm.trim().length > 0;

  const uniqueActivitiesCount = useMemo(
    () => new Set(filteredLogs.map((l) => l.activityId)).size,
    [filteredLogs]
  );

  const selectedLog = useMemo(
    () => logs.find((l) => l.id === selectedLogId) || null,
    [logs, selectedLogId]
  );

  const matchedDemand = useMemo(() => {
    if (!selectedLog) return null;
    return demandByActivityId.get(selectedLog.activityId) || null;
  }, [demandByActivityId, selectedLog]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...PANEL_CATEGORIES,
      ...areas.map((a) => a.name.trim()).filter(Boolean),
    ]);
    if (editedCategory.trim()) {
      set.add(editedCategory.trim());
    }
    if (matchedDemand?.categoria) {
      set.add(matchedDemand.categoria);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [areas, editedCategory, matchedDemand]);

  const activeDevName =
    selectedDev === 'ALL'
      ? ''
      : developers.find((d) => d.id === selectedDev)?.name || '';

  const handleSelectLogRow = (log: DemandLogEntry) => {
    const linkedDemand = demandByActivityId.get(log.activityId);
    setSelectedLogId(log.id);
    setEditedTitle(linkedDemand?.titulo ?? log.titulo);
    setEditedCategory(linkedDemand?.categoria ?? log.categoria);
    setEditedPontoFocal(linkedDemand?.pontoFocal ?? log.pontoFocal);
    setEditedTipo(linkedDemand?.tipo ?? log.tipo);
    setDemandError('');
    setFeedbackMessage('');
  };

  const handleSaveDemandChanges = (e: FormEvent) => {
    e.preventDefault();
    setDemandError('');
    setFeedbackMessage('');

    if (!matchedDemand) {
      setDemandError('Selecione um log vinculado a uma demanda existente.');
      return;
    }

    const cleanTitle = editedTitle.trim();
    const cleanCategory = editedCategory.trim();
    const cleanPontoFocal = editedPontoFocal.trim();

    if (!cleanTitle) {
      setDemandError('O nome da demanda não pode ficar em branco.');
      return;
    }
    if (!cleanCategory) {
      setDemandError('Selecione uma categoria para a demanda.');
      return;
    }
    if (!cleanPontoFocal) {
      setDemandError('O ponto focal não pode ficar em branco.');
      return;
    }

    const ok = onUpdateDemandDetails(matchedDemand.activityId, {
      titulo: cleanTitle,
      categoria: cleanCategory,
      pontoFocal: cleanPontoFocal,
      tipo: editedTipo,
    });

    if (ok) {
      setFeedbackMessage(
        `Demanda #${matchedDemand.activityId} atualizada com sucesso.`
      );
    } else {
      setDemandError('Não foi possível salvar as alterações da demanda.');
    }
  };

  const openDeleteModal = (target: DeleteTarget) => {
    setDeleteTarget(target);
    setDeleteStep('password');
    setDeletePassword('');
    setDeletePasswordError(null);
  };

  const closeDeleteModal = () => {
    if (deletePasswordChecking) return;
    setDeleteTarget(null);
    setDeleteStep('password');
    setDeletePassword('');
    setDeletePasswordError(null);
  };

  const handleVerifyDeletePassword = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!deleteTarget || deletePasswordChecking) return;

    setDeletePasswordChecking(true);
    setDeletePasswordError(null);
    try {
      const authorized = await verifyDeletePasswordWithServer(
        authToken,
        deletePassword
      );
      if (!authorized) {
        setDeletePasswordError(
          'Senha incorreta. Informe a senha de desenvolvedor ou administrador.'
        );
        setDeletePassword('');
        return;
      }

      setDeleteStep('confirm');
      setDeletePassword('');
      setDeletePasswordError(null);
    } catch {
      setDeletePasswordError('Não foi possível validar a senha.');
    } finally {
      setDeletePasswordChecking(false);
    }
  };

  const handleExecutePermanentDelete = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.kind === 'line') {
      let deletionError: string | null = null; setDeletePasswordChecking(true); const ok = await onDeleteLogRow(deleteTarget.logId).catch((error) => { deletionError = error instanceof Error ? error.message : 'Falha ao excluir o Log do banco de dados.'; return false; }); setDeletePasswordChecking(false); if (!ok) { setDeletePasswordError(deletionError || 'Não foi possível excluir o Log do banco de dados.'); return; }
      if (ok) {
        setSelectedLogId(null);
        setEditedTitle('');
        setEditedCategory('');
        setEditedPontoFocal('');
        setFeedbackMessage(
          `Linha do Log #${deleteTarget.logNumber} removida permanentemente.`
        );
      }
    } else {
      const ok = onDeleteDemandById(deleteTarget.activityId);
      if (ok) {
        setSelectedLogId(null);
        setEditedTitle('');
        setEditedCategory('');
        setEditedPontoFocal('');
        setFeedbackMessage(
          `Demanda #${deleteTarget.activityId} ("${deleteTarget.titulo}") e todos os seus logs foram removidos permanentemente.`
        );
      }
    }

    setDeleteTarget(null);
    setDeleteStep('password');
    setDeletePassword('');
    setDeletePasswordError(null);
  };

  const resetFilters = () => {
    setSelectedDev('ALL');
    setSelectedStatus('ALL');
    setSearchTerm('');
  };

  return (
    <>
      <div className="flex flex-col md:flex-row flex-1 min-h-0 md:h-full">
        {/* Menu 2: Desenvolvedores e Status (igual ao padrão de Solicitações) */}
        <aside
          aria-label="Filtros de Logs de Demanda"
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
              filterDrawerCollapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            {!filterDrawerCollapsed && (
              <span className="text-[11px] font-semibold text-slate-600 px-1">
                Filtros
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFilterDrawerCollapsed((prev) => !prev);
              }}
              title={
                filterDrawerCollapsed ? 'Expandir filtros' : 'Minimizar filtros'
              }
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
            <div className="p-2.5 flex-1 overflow-y-auto space-y-3.5">
              {/* Busca rápida */}
              <div>
                <label
                  htmlFor="logs-menu2-search"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Buscar nos logs
                </label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="logs-menu2-search"
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Activity ID, Log ID, título..."
                    className="w-full pl-7 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label="Limpar busca"
                      className="p-0.5 text-slate-400 hover:text-slate-700 rounded absolute right-1.5 top-1/2 -translate-y-1/2"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Desenvolvedores (nenhum selecionado = todos) */}
              <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <Users className="h-3.5 w-3.5 text-[#0F2B5B]" />
                    <span>Desenvolvedores</span>
                  </span>
                  {selectedDev !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedDev('ALL')}
                      className="text-[11px] font-medium text-[#0F2B5B] hover:underline"
                    >
                      Todos
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {developers.map((dev) => {
                    const isSelected = selectedDev === dev.id;
                    const count = devCounts.get(dev.id) || 0;
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onClick={() =>
                          setSelectedDev((prev) =>
                            prev === dev.id ? 'ALL' : dev.id
                          )
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left border transition-colors ${
                          isSelected
                            ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <User className="h-3 w-3 shrink-0 opacity-80" />
                          <span className="truncate">{dev.name}</span>
                        </span>
                        <span
                          className={`font-mono tabular-nums text-[11px] shrink-0 ${
                            isSelected ? 'text-blue-200' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status */}
              <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Status
                  </span>
                  {selectedStatus !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedStatus('ALL')}
                      className="text-[11px] font-medium text-[#0F2B5B] hover:underline"
                    >
                      Todos
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {ALL_STATUSES.map((st) => {
                    const isSelected = selectedStatus === st;
                    const count = statusCounts.get(st) || 0;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setSelectedStatus((prev) => (prev === st ? 'ALL' : st))
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left border transition-colors ${
                          isSelected
                            ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                        }`}
                      >
                        <span className="truncate">{st}</span>
                        <span
                          className={`font-mono tabular-nums text-[11px] shrink-0 ${
                            isSelected ? 'text-blue-200' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {hasActiveFilters && (
                <div className="pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={resetFilters}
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

        {/* Conteúdo Principal em quadrante único elegante */}
        <div className="flex-1 min-w-0 md:h-full md:overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8">
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            {/* Cabeçalho unificado */}
            <header className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                    Logs de Demanda
                    {activeDevName ? ` · ${activeDevName}` : ''}
                    {selectedStatus !== 'ALL' ? ` · ${selectedStatus}` : ''}
                  </h1>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {filteredLogs.length}{' '}
                    {filteredLogs.length === 1 ? 'log' : 'logs'}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    {uniqueActivitiesCount}{' '}
                    {uniqueActivitiesCount === 1 ? 'demanda' : 'demandas'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600">
                  Registro automático de etapas por Activity ID e Log ID.
                </p>
              </div>

              {isCustomSized && (
                <button
                  type="button"
                  onClick={resetWidths}
                  className="h-9 inline-flex items-center px-3.5 text-xs font-semibold text-slate-700 hover:text-[#0F2B5B] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap self-start lg:self-center shrink-0"
                >
                  Ajustar à tela
                </button>
              )}
            </header>

            {/* Feedback integrado */}
            {feedbackMessage && (
              <div className="px-5 sm:px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{feedbackMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackMessage('')}
                  className="font-semibold text-emerald-800 hover:underline shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Painel integrado de edição/exclusão da linha selecionada */}
            {selectedLog && (
              <div className="bg-blue-50/50 border-b border-slate-200/80 px-5 sm:px-6 py-4 space-y-4 animate-panel-fade">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600">
                    <span className="font-mono font-bold text-[#0F2B5B]">
                      #{selectedLog.activityId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Log #{selectedLog.logId}</span>
                    {matchedDemand && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">
                          {matchedDemand.responsavelNome}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {formatPriorityCode(matchedDemand.prioridade)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">
                          {matchedDemand.status}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedLogId(null)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Fechar edição</span>
                  </button>
                </div>

                {!matchedDemand ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-amber-900">
                      O log <span className="font-mono font-bold">#{selectedLog.logId}</span> refere-se à demanda{' '}
                      <span className="font-mono font-bold">#{selectedLog.activityId}</span>, que não está mais na fila ativa.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        openDeleteModal({
                          kind: 'line',
                          logId: selectedLog.id,
                          logNumber: selectedLog.logId,
                          activityId: selectedLog.activityId,
                        })
                      }
                      className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir Linha
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveDemandChanges} className="space-y-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Nome da Demanda *
                        </label>
                        <div className="relative">
                          <Pencil className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={editedTitle}
                            onChange={(e) => {
                              setEditedTitle(e.target.value);
                              if (demandError) setDemandError('');
                            }}
                            className="h-9 w-full pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Categoria *
                        </label>
                        <select
                          value={editedCategory}
                          onChange={(e) => {
                            setEditedCategory(e.target.value);
                            if (demandError) setDemandError('');
                          }}
                          className="h-9 w-full px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                        >
                          {categoryOptions.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Ponto Focal *
                        </label>
                        <input
                          type="text"
                          value={editedPontoFocal}
                          onChange={(e) => {
                            setEditedPontoFocal(e.target.value);
                            if (demandError) setDemandError('');
                          }}
                          className="h-9 w-full px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Tipo da Demanda *
                        </label>
                        <select
                          value={editedTipo}
                          onChange={(e) => {
                            setEditedTipo(e.target.value as DemandKind);
                            if (demandError) setDemandError('');
                          }}
                          className="h-9 w-full px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                        >
                          <option value="Novo">Novo</option>
                          <option value="Melhoria">Melhoria</option>
                          <option value="Manutenção">Correção (Manutenção)</option>
                        </select>
                      </div>
                    </div>

                    {demandError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        {demandError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openDeleteModal({
                              kind: 'line',
                              logId: selectedLog.id,
                              logNumber: selectedLog.logId,
                              activityId: selectedLog.activityId,
                            })
                          }
                          className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-slate-500" />
                          Excluir Linha
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openDeleteModal({
                              kind: 'demand',
                              activityId: matchedDemand.activityId,
                              titulo: matchedDemand.titulo,
                            })
                          }
                          className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir Demanda
                        </button>
                      </div>

                      <button
                        type="submit"
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Salvar Alterações
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Sinalização discreta de edição por clique */}
            <div className="px-5 sm:px-6 py-2 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <MousePointerClick className="h-3.5 w-3.5 text-[#0F2B5B]/75 shrink-0" />
                <span>
                  Clique em qualquer linha da tabela para{' '}
                  <strong className="font-semibold text-slate-700">editar</strong> ou{' '}
                  <strong className="font-semibold text-slate-700">
                    excluir linha / demanda
                  </strong>
                </span>
              </span>
              {selectedLog && (
                <span className="font-mono text-[11px] font-semibold text-[#0F2B5B]">
                  #{selectedLog.activityId} · Log #{selectedLog.logId} selecionado
                </span>
              )}
            </div>

            {/* Tabela integrada ao quadrante único */}
            <div className="overflow-x-auto">
              <table
                ref={tableRef}
                className="w-max min-w-full text-left border-collapse text-[11px] leading-tight table-fixed"
                style={{
                  minWidth: LOGS_COLUMNS.reduce(
                    (width, col) => width + (col.minWidth || 80),
                    0
                  ),
                }}
              >
                <colgroup>
                  {LOGS_COLUMNS.map((col) => (
                    <col key={col.key} style={getColStyle(col.key)} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-[#0F3470] text-white">
                    {LOGS_COLUMNS.map((col) => (
                      <InteractiveTh
                        key={col.key}
                        col={col}
                        sortState={sortState}
                        onToggleSort={toggleSort}
                        onStartResize={startResize}
                        onDoubleClickResize={toggleExpandColumn}
                        className="py-2"
                      />
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={LOGS_COLUMNS.length}
                        className="py-12 text-center text-slate-500 text-xs"
                      >
                        Nenhum registro de log encontrado para os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log, idx) => {
                      const isSelected = selectedLog?.id === log.id;
                      return (
                        <tr
                          key={log.id}
                          onClick={() => handleSelectLogRow(log)}
                          aria-selected={isSelected}
                          className={`group cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-100/75 text-[#0F2B5B]'
                              : idx % 2 === 1
                              ? 'bg-slate-50/70 hover:bg-blue-50/60'
                              : 'bg-white hover:bg-blue-50/60'
                          }`}
                        >
                          {LOGS_COLUMNS.map((col) => {
                            const value = getLogColumnValue(log, col.key);
                            const text = String(value ?? '');
                            const expandable = [
                              'categoria',
                              'titulo',
                              'detalhes',
                              'observacoes',
                              'pontoFocal',
                              'motivoCorrecao',
                            ].includes(col.key);
                            const alignment =
                              col.align === 'right'
                                ? 'text-right'
                                : col.align === 'center'
                                ? 'text-center'
                                : '';
                            const statusStyle =
                              col.key === 'status'
                                ? `${getStatusBadgeStyle(log.status)} font-semibold`
                                : '';
                            const monoStyle = [
                              'activityId',
                              'logId',
                              'maxLogId',
                              'prioridade',
                              'data',
                              'dataCriacao',
                              'dataRef',
                            ].includes(col.key)
                              ? ' font-mono tabular-nums'
                              : '';
                            return (
                              <td
                                key={col.key}
                                onClick={
                                  expandable
                                    ? () => toggleExpandColumn(col.key)
                                    : undefined
                                }
                                className={
                                  'py-2 px-2.5 whitespace-nowrap truncate ' +
                                  alignment +
                                  ' ' +
                                  statusStyle +
                                  monoStyle +
                                  (expandable
                                    ? ' cursor-pointer hover:text-[#0F2B5B]'
                                    : '')
                                }
                                title={text}
                              >
                                {col.key === 'responsavelNome' ? (
                                  <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                                    <Pencil
                                      className={`h-3 w-3 shrink-0 transition-colors ${
                                        isSelected
                                          ? 'text-[#0F2B5B]'
                                          : 'text-slate-300 group-hover:text-[#0F2B5B]'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{text}</span>
                                  </span>
                                ) : (
                                  text || (col.key === 'detalhes' ? '-' : '')
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Rodapé integrado */}
            <footer className="px-5 sm:px-6 py-2.5 bg-slate-50/50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Exibindo{' '}
                <strong className="text-slate-700 tabular-nums">
                  {filteredLogs.length}
                </strong>{' '}
                de{' '}
                <strong className="text-slate-700 tabular-nums">{logs.length}</strong>{' '}
                registros
              </span>
              <span>
                Clique em textos longos para expandir · Arraste a borda das colunas para redimensionar
              </span>
            </footer>
          </section>
        </div>
      </div>

      {/* Modal em 2 etapas para exclusão: 1) Senha novamente -> 2) Confirmação permanente */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDeleteModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="logs-delete-modal-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeDeleteModal();
            }}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-popover-in"
          >
            {deleteStep === 'password' ? (
              <form onSubmit={handleVerifyDeletePassword} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2B5B]">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Verificação de Segurança</span>
                    </p>
                    <h2
                      id="logs-delete-modal-title"
                      className="text-lg font-bold text-slate-900"
                    >
                      Digite sua senha novamente
                    </h2>
                    <p className="text-xs text-slate-600">
                      {deleteTarget.kind === 'demand'
                        ? `Para excluir a demanda #${deleteTarget.activityId}, confirme sua senha de acesso.`
                        : `Para excluir a linha do Log #${deleteTarget.logNumber}, confirme sua senha de acesso.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    disabled={deletePasswordChecking}
                    aria-label="Fechar"
                    className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="logs-delete-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Senha *
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="logs-delete-password"
                      type="password"
                      autoFocus
                      autoComplete="current-password"
                      maxLength={128}
                      required
                      value={deletePassword}
                      onChange={(event) => {
                        setDeletePassword(event.target.value);
                        if (deletePasswordError) setDeletePasswordError(null);
                      }}
                      placeholder="Digite sua senha..."
                      aria-invalid={Boolean(deletePasswordError)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B] focus:ring-2 focus:ring-[#0F2B5B]/20"
                    />
                  </div>
                  {deletePasswordError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                    >
                      {deletePasswordError}
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    disabled={deletePasswordChecking}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={deletePasswordChecking || !deletePassword.trim()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {deletePasswordChecking ? 'Validando...' : 'Continuar'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-600 shrink-0">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <h2
                      id="logs-delete-modal-title"
                      className="text-lg font-bold text-slate-900"
                    >
                      Tem certeza que deseja excluir?
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {deleteTarget.kind === 'demand' ? (
                        <>
                          A demanda{' '}
                          <strong className="text-slate-900 font-semibold">
                            #{deleteTarget.activityId} ({deleteTarget.titulo})
                          </strong>{' '}
                          será{' '}
                          <strong className="text-red-700 font-semibold">
                            removida permanentemente, incluindo todos os seus logs
                          </strong>
                          . Esta ação não pode ser desfeita.
                        </>
                      ) : (
                        <>
                          A linha do{' '}
                          <strong className="text-slate-900 font-semibold">
                            Log #{deleteTarget.logNumber}
                          </strong>{' '}
                          (Demanda #{deleteTarget.activityId}) será{' '}
                          <strong className="text-red-700 font-semibold">
                            removida permanentemente dos logs
                          </strong>
                          . Esta ação não pode ser desfeita.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {deletePasswordError && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{deletePasswordError}</p>} <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleExecutePermanentDelete}                     disabled={deletePasswordChecking}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletePasswordChecking ? 'Excluindo...' : 'Sim, excluir permanentemente'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
};

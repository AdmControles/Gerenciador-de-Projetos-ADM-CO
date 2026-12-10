import {type FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {Check, Menu, Moon, Palette, Sun} from 'lucide-react'; import {useSharedStateSync} from './services/sharedStateSync';
import {AreasModal} from './components/AreasModal';
import {DemandDetailDrawer} from './components/DemandDetailDrawer';
import {DeveloperWorkspaceView} from './components/DeveloperWorkspaceView';
import {EntryAuthScreen} from './components/EntryAuthScreen';
import {LogsView} from './components/LogsView';
import {
  deleteCloudLog,
  deleteCloudLogsByActivity,
  fetchCloudLogs,
  storeCloudLogs,
} from './services/logsApi';
import {
  FocalAuthSession,
  PortalAuthRole,
  RoleAuthSession,
  fetchCurrentSession,
  verifyKeyUserAccess,
} from './services/accessAuth';
import {ManagementBoard} from './components/ManagementBoard';
import {RequestFormView} from './components/RequestFormView';
import {SettingsView} from './components/SettingsView';
import {Sidebar} from './components/Sidebar';
import {UserAreaOverview} from './components/UserAreaOverview';
import {
  THEME_OPTIONS,
  getThemeOption,
  loadSavedTheme,
  saveTheme,
} from './data/themes';
import {
  CreateBatchPriorityRequestPayload,
  CreateDemandPayload,
  addDeveloper,
  applyDeveloperBatchPriorities,
  createBatchPriorityChangeRequest,
  createDemand,
  deleteDemandById,
  deleteDeveloperPermanently,
  deleteLogEntryById,
  evaluatePriorityChangeRequest,
  loadBusinessAreas,
  loadDemands,
  loadDevelopers,
  loadLogs,
  loadPriorityRequests,
  saveBusinessAreas,
  updateDemandCorrectionReason,
  updateDemandDetailsById,
  updateDemandDeveloper,
  updateDemandStatus,
  updateSingleDemandPriority,
} from './services/demandsService';
import {
  BusinessArea,
  DemandItem,
  DemandKind,
  DemandLogEntry,
  DemandStatus,
  Developer,
  DeveloperId,
  PortalTab,
  PortalUserSummary,
  PriorityChangeRequest,
  ThemeId,
} from './types/portal';

const TAB_TITLES: Record<PortalTab, string> = {
  gestao: 'Gerenciador',
  cadastrar: 'Abrir Forms',
  visualizacao: 'Minhas Solicitações',
  desenvolvedor: 'Desenvolvedor',
  logs: 'Logs de Demanda',
  configuracoes: 'Configurações',
};

const PONTO_FOCAL_TABS: ReadonlySet<PortalTab> = new Set([
  'gestao',
  'cadastrar',
  'visualizacao',
]);

type PasswordProtectedTab = Extract<PortalTab, 'configuracoes'>;

const PASSWORD_PROTECTED_TAB_TITLES: Record<PasswordProtectedTab, string> = {
  configuracoes: 'Configurações',
};

export default function App() {
  const [developers, setDevelopers] = useState<Developer[]>(() =>
    loadDevelopers()
  );
  const [areas, setAreas] = useState<BusinessArea[]>(() => loadBusinessAreas());
  const [demands, setDemands] = useState<DemandItem[]>(() => loadDemands());
  const [logs, setLogs] = useState<DemandLogEntry[]>(() => loadLogs());
  const persistedLogIdsRef = useRef(new Set<string>());
  const [logsBackendReady, setLogsBackendReady] = useState(false);
  const [logsBackendError, setLogsBackendError] = useState<string | null>(null);
  const [priorityRequests, setPriorityRequests] = useState<
    PriorityChangeRequest[]
  >(() => loadPriorityRequests());

  const [authRole, setAuthRole] = useState<PortalAuthRole | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [focalUser, setFocalUser] = useState<PortalUserSummary | null>(null);
  const [groupMemberEmails, setGroupMemberEmails] = useState<string[]>([]); const sharedStateError = useSharedStateSync({authRole, authToken, focalUser, groupMemberEmails, demands, areas, developers, priorityRequests, setDemands, setAreas, setDevelopers, setPriorityRequests});

  const [activeTab, setActiveTab] = useState<PortalTab>('cadastrar');
  const [accessPromptTab, setAccessPromptTab] =
    useState<PasswordProtectedTab | null>(null);
  const [accessPassword, setAccessPassword] = useState('');
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessChecking, setAccessChecking] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [themeId, setThemeId] = useState<ThemeId>(() => loadSavedTheme());
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  const [selectedDemandId, setSelectedDemandId] = useState<string | null>(null);
  const [areasModalOpen, setAreasModalOpen] = useState(false);

  const activeTheme = useMemo(() => getThemeOption(themeId), [themeId]);

  useEffect(() => {
    let cancelled = false;
    if (!authToken) return;
    const initializeCloudLogs = async () => {
      try {
        const cloudLogs = await fetchCloudLogs(authToken);
        if (cancelled) return;

        if (cloudLogs.length > 0) {
          persistedLogIdsRef.current = new Set(cloudLogs.map((log) => log.id));
          setLogs(cloudLogs);
        } else {
          persistedLogIdsRef.current = new Set();
          setLogs([]);
        }

        setLogsBackendError(null);
        setLogsBackendReady(true);
      } catch {
        if (!cancelled) {
          setLogsBackendError(
            'Não foi possível sincronizar os Logs com o Cloudflare. Os registros não salvos permanecem neste navegador.'
          );
        }
      }
    };

    void initializeCloudLogs();
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  useEffect(() => {
    if (!logsBackendReady || !authToken) return;
    const pendingLogs = logs.filter((log) => !persistedLogIdsRef.current.has(log.id));
    if (pendingLogs.length === 0) return;

    let cancelled = false;
    const persistPendingLogs = async () => {
      try {
        await storeCloudLogs(pendingLogs, authToken);
        if (cancelled) return;
        pendingLogs.forEach((log) => persistedLogIdsRef.current.add(log.id));
        setLogsBackendError(null);
      } catch {
        if (!cancelled) {
          setLogsBackendError(
            'Não foi possível salvar os Logs no Cloudflare. Os registros permanecem neste navegador.'
          );
        }
      }
    };

    void persistPendingLogs();
    return () => {
      cancelled = true;
    };
  }, [logs, logsBackendReady, authToken]);

  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.dataset.themeMode = activeTheme.mode;
    saveTheme(themeId);
  }, [themeId, activeTheme.mode]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(event.target as Node)
      ) {
        setThemeMenuOpen(false);
      }
    };
    if (themeMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [themeMenuOpen]);

  const allowedEmailSet = useMemo(() => {
    if (authRole !== 'ponto_focal' || !focalUser) return null;
    if (groupMemberEmails.length > 0) {
      return new Set(groupMemberEmails.map((e) => e.trim().toLowerCase()));
    }
    return new Set([focalUser.email.trim().toLowerCase()]);
  }, [authRole, focalUser, groupMemberEmails]);

  const scopedDemands = useMemo(() => {
    if (authRole !== 'ponto_focal' || !allowedEmailSet) return demands;
    return demands.filter((d) => {
      const creator = (d.createdByEmail || '').trim().toLowerCase();
      const requester = (d.solicitanteEmail || '').trim().toLowerCase();
      return (
        (creator !== '' && allowedEmailSet.has(creator)) ||
        (requester !== '' && allowedEmailSet.has(requester))
      );
    });
  }, [authRole, allowedEmailSet, demands]);

  const scopedActivityIds = useMemo(
    () => new Set(scopedDemands.map((d) => d.activityId)),
    [scopedDemands]
  );

  const scopedDemandIds = useMemo(
    () => new Set(scopedDemands.map((d) => d.id)),
    [scopedDemands]
  );

  const scopedLogs = useMemo(() => {
    if (authRole !== 'ponto_focal') return logs;
    return logs.filter((l) => scopedActivityIds.has(l.activityId));
  }, [authRole, logs, scopedActivityIds]);

  const scopedPriorityRequests = useMemo(() => {
    if (authRole !== 'ponto_focal' || !allowedEmailSet) {
      return priorityRequests;
    }
    return priorityRequests.filter((req) => {
      const creator = (req.createdByEmail || '').trim().toLowerCase();
      if (creator && allowedEmailSet.has(creator)) return true;
      return req.items.some((item) => scopedDemandIds.has(item.demandId));
    });
  }, [authRole, allowedEmailSet, priorityRequests, scopedDemandIds]);

  const selectedDemand = useMemo(
    () => scopedDemands.find((d) => d.id === selectedDemandId) || null,
    [scopedDemands, selectedDemandId]
  );

  const selectedDemandLogs = useMemo(() => {
    if (!selectedDemand) return [];
    return logs.filter((l) => l.activityId === selectedDemand.activityId);
  }, [logs, selectedDemand]);

  const pendingApprovalsCount = useMemo(
    () => priorityRequests.filter((r) => r.status === 'Pendente').length,
    [priorityRequests]
  );

  const handleCreateDemand = (payload: CreateDemandPayload) => {
    const result = createDemand(demands, logs, areas, payload);
    setDemands(result.demands);
    setLogs(result.logs);
    return {created: result.created, initialLogId: result.initialLogId};
  };

  const handleUpdateStatus = (
    id: string,
    status: DemandStatus,
    motivoStatus?: string
  ) => {
    const result = updateDemandStatus(demands, logs, id, status, motivoStatus);
    setDemands(result.demands);
    setLogs(result.logs);
  };

  const handleUpdateDeveloper = (id: string, developerId: DeveloperId) => {
    const result = updateDemandDeveloper(demands, logs, id, developerId);
    setDemands(result.demands);
    setLogs(result.logs);
  };

  const handleUpdateSinglePriority = (
    demandId: string,
    newPriority: number
  ) => {
    const result = updateSingleDemandPriority(
      demands,
      logs,
      demandId,
      newPriority
    );
    setDemands(result.demands);
    setLogs(result.logs);
  };

  const handleApplyDeveloperBatchPriorities = (
    updates: Array<{
      demandId: string;
      newPriority: number;
      newStatus?: DemandStatus;
    }>
  ) => {
    const result = applyDeveloperBatchPriorities(demands, logs, updates);
    setDemands(result.demands);
    setLogs(result.logs);
  };

  const handleAddDeveloper = (payload: {
    name: string;
    role?: string;
    email?: string;
  }) => {
    const result = addDeveloper(developers, payload);
    setDevelopers(result.developers);
    return result.created;
  };

  const handleDeleteDeveloper = (
    developerId: DeveloperId,
    reassignToDeveloperId?: DeveloperId
  ) => {
    const result = deleteDeveloperPermanently(
      developers,
      demands,
      areas,
      logs,
      priorityRequests,
      developerId,
      reassignToDeveloperId
    );
    setDevelopers(result.developers);
    setDemands(result.demands);
    setAreas(result.areas);
    setLogs(result.logs);
    setPriorityRequests(result.requests);
  };

  const handleUpdateDemandDetails = (
    activityId: number,
    updates: {
      titulo: string;
      categoria: string;
      pontoFocal: string;
      tipo: DemandKind;
    }
  ) => {
    const result = updateDemandDetailsById(
      demands,
      logs,
      priorityRequests,
      activityId,
      updates
    );
    if (!result.updated) return false;
    setDemands(result.demands);
    setLogs(result.logs);
    setPriorityRequests(result.requests);
    if (logsBackendReady && authToken) {
      const updatedForActivity = result.logs.filter(
        (l) => l.activityId === activityId
      );
      if (updatedForActivity.length > 0) {
        void storeCloudLogs(updatedForActivity, authToken);
      }
    }
    return true;
  };

  const handleDeleteDemandById = (activityId: number) => {
    const result = deleteDemandById(
      demands,
      logs,
      priorityRequests,
      activityId
    );
    if (!result.deleted) return false;
    setDemands(result.demands);
    setLogs(result.logs);
    setPriorityRequests(result.requests);
    logs
      .filter((l) => l.activityId === activityId)
      .forEach((l) => persistedLogIdsRef.current.delete(l.id));
    void deleteCloudLogsByActivity(activityId, authToken);
    return true;
  };

  const handleDeleteLogRow = async (logId: string): Promise<boolean> => {
    if (!logsBackendReady || !authToken) {
      setLogsBackendError(
        'Não foi possível excluir o Log porque o banco de dados ou a sessão não estão disponíveis.'
      );
      return false;
    }

    const result = deleteLogEntryById(logs, logId);
    if (!result.deleted) return false;

    try {
      await deleteCloudLog(logId, authToken);
    } catch (error) {
      setLogsBackendError(
        error instanceof Error
          ? error.message
          : 'Falha ao excluir o Log do banco de dados.'
      );
      return false;
    }

    setLogs(result.logs);
    persistedLogIdsRef.current.delete(logId);
    setLogsBackendError(null);
    return true;
  };

  const handleUpdateCorrectionReason = (
    demandId: string,
    motivoCorrecao: string,
    motivoCorrecaoDetalhe: string
  ) => {
    const result = updateDemandCorrectionReason(
      demands,
      logs,
      demandId,
      motivoCorrecao,
      motivoCorrecaoDetalhe
    );
    setDemands(result.demands);
    setLogs(result.logs);
  };

  const handleSaveAreas = (nextAreas: BusinessArea[]) => {
    const saved = saveBusinessAreas(nextAreas);
    setAreas(saved);
  };

  const handleSubmitBatchPriorityRequest = (
    payload: CreateBatchPriorityRequestPayload
  ) => {
    const res = createBatchPriorityChangeRequest(
      priorityRequests,
      demands,
      logs,
      payload
    );
    setPriorityRequests(res.requests);
    setLogs(res.logs);
  };

  const handleEvaluatePriorityRequest = (
    requestId: string,
    decision: 'Aprovado' | 'Rejeitado',
    observacaoDev?: string
  ) => {
    const res = evaluatePriorityChangeRequest(
      priorityRequests,
      demands,
      logs,
      requestId,
      decision,
      observacaoDev
    );
    setPriorityRequests(res.requests);
    setDemands(res.demands);
    setLogs(res.logs);
  };

  const handleFocalAuthenticated = (session: FocalAuthSession) => {
    setAuthToken(session.token);
    setAuthRole('ponto_focal');
    setFocalUser(session.user);
    setGroupMemberEmails(session.groupMemberEmails);
    setActiveTab('cadastrar');
    setSidebarCollapsed(false);
  };

  const handleRoleAuthenticated = (session: RoleAuthSession) => {
    setAuthToken(session.token);
    setAuthRole(session.role);
    setFocalUser(null);
    setGroupMemberEmails([]);
    setActiveTab('cadastrar');
    setSidebarCollapsed(false);
  };

  const handleLockPortal = () => {
    setAuthRole(null);
    setAuthToken(null);
    setFocalUser(null);
    setGroupMemberEmails([]);
    setSelectedDemandId(null);
    setActiveTab('cadastrar');
    setAccessPromptTab(null);
    setAccessPassword('');
    setAccessError(null);
  };

  const handleSelectTab = (tab: PortalTab) => {
    if (!authRole) return;

    if (authRole === 'ponto_focal' && !PONTO_FOCAL_TABS.has(tab)) {
      return;
    }

    if (tab === 'configuracoes' && authRole !== 'admin') {
      setAccessPromptTab('configuracoes');
      setAccessPassword('');
      setAccessError(null);
      return;
    }

    setActiveTab(tab);
    setSidebarCollapsed(true);

    if (authRole === 'ponto_focal' && authToken) {
      void fetchCurrentSession(authToken)
        .then((session) => {
          if (session.user && session.groupMemberEmails) {
            setFocalUser(session.user);
            setGroupMemberEmails(session.groupMemberEmails);
          }
        })
        .catch(() => {
          // Mantém estado atual se houver falha momentânea
        });
    }
  };

  const closeAccessPrompt = () => {
    if (accessChecking) return;
    setAccessPromptTab(null);
    setAccessPassword('');
    setAccessError(null);
  };

  const handleAccessSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedTab = accessPromptTab;
    if (!requestedTab || accessChecking) return;

    setAccessChecking(true);
    setAccessError(null);
    try {
      const session = await verifyKeyUserAccess(accessPassword);
      setAuthToken(session.token);
      setAuthRole(session.role);
      setActiveTab(requestedTab);
      setSidebarCollapsed(true);
      setAccessPromptTab(null);
      setAccessPassword('');
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Acesso negado. A senha informada não tem permissão para Configurações.'
      );
      setAccessPassword('');
    } finally {
      setAccessChecking(false);
    }
  };

  const lightThemes = THEME_OPTIONS.filter((t) => t.mode === 'light');
  const darkThemes = THEME_OPTIONS.filter((t) => t.mode === 'dark');

  const hasSubSidebar =
    activeTab === 'visualizacao' ||
    activeTab === 'gestao' ||
    activeTab === 'desenvolvedor' ||
    activeTab === 'logs' ||
    activeTab === 'configuracoes';

  if (!authRole || !authToken) {
    return (
      <EntryAuthScreen
        onFocalAuthenticated={handleFocalAuthenticated}
        onRoleAuthenticated={handleRoleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-[125vh] md:h-[125vh] md:overflow-hidden flex flex-col md:flex-row portal-canvas">
      {logsBackendError && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[100] max-w-lg rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-lg"
        >
          {logsBackendError}
        </div>
      )}
      {sharedStateError && <div role="alert" className="fixed bottom-20 right-4 z-[100] max-w-lg rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-950 shadow-lg">Falha na sincronização dos dados compartilhados: {sharedStateError}</div>}      <Sidebar
        activeTab={activeTab}
        authRole={authRole}
        focalUser={focalUser}
        onSelectTab={handleSelectTab}
        onLockPortal={handleLockPortal}
        pendingApprovalsCount={pendingApprovalsCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col md:h-full md:overflow-hidden">
        {/* Top Bar fixa com controle de minimizar/expandir e seletor de tema (3 tons claros + 3 tons escuros) */}
        <header className="shrink-0 z-20 portal-header border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="font-medium text-slate-700 whitespace-nowrap">
                Gerenciador de Tarefas - ADM&CO
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F2B5B] truncate">
                {TAB_TITLES[activeTab]}
              </span>
            </div>
          </div>

          {/* Seletor de Tema: 3 tons Claros e 3 tons Escuros */}
          <div ref={themeMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              aria-label="Alterar tema"
              className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {activeTheme.mode === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-[#0F2B5B]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[#0F2B5B]" />
              )}
              <span className="hidden sm:inline">{activeTheme.shortLabel}</span>
              <Palette className="h-3.5 w-3.5 opacity-60 sm:hidden" />
            </button>

            {themeMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-lg shadow-xl z-40 overflow-hidden animate-popover-in">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Aparência e Tons
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {activeTheme.mode === 'dark' ? 'Escuro' : 'Claro'}
                  </span>
                </div>

                <div className="p-2.5 space-y-3">
                  <div className="space-y-1">
                    <div className="px-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <Sun className="h-3 w-3" />
                      <span>Claro (3 tons)</span>
                    </div>
                    {lightThemes.map((t) => {
                      const isSelected = themeId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setThemeId(t.id);
                            setThemeMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-[#0F2B5B] font-semibold'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-4 w-4 rounded border border-slate-300 shrink-0 flex items-center justify-end overflow-hidden"
                              style={{backgroundColor: t.previewBg}}
                            >
                              <span
                                className="w-1.5 h-full"
                                style={{backgroundColor: t.previewMenu1}}
                              />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-slate-200 pt-2.5 space-y-1">
                    <div className="px-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <Moon className="h-3 w-3" />
                      <span>Escuro (3 tons)</span>
                    </div>
                    {darkThemes.map((t) => {
                      const isSelected = themeId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setThemeId(t.id);
                            setThemeMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-[#0F2B5B] font-semibold'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-4 w-4 rounded border border-slate-400/40 shrink-0 flex items-center justify-end overflow-hidden"
                              style={{backgroundColor: t.previewBg}}
                            >
                              <span
                                className="w-1.5 h-full"
                                style={{backgroundColor: t.previewAccent}}
                              />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Conteúdo Principal com transição de tela e scroll estável */}
        <main
          className={`flex-1 min-h-0 ${
            hasSubSidebar
              ? 'flex flex-col md:overflow-hidden p-0'
              : 'overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8'
          }`}
        >
          <div
            key={activeTab}
            className={`animate-view-enter ${
              hasSubSidebar
                ? 'flex-1 min-h-0 flex flex-col md:h-full'
                : 'w-full'
            }`}
          >
            {activeTab === 'cadastrar' && (
              <RequestFormView
                developers={developers}
                areas={areas}
                currentUser={focalUser}
                onSubmitDemand={handleCreateDemand}
                onNavigateToRequests={() => setActiveTab('visualizacao')}
              />
            )}

            {activeTab === 'visualizacao' && (
              <UserAreaOverview
                demands={scopedDemands}
                developers={developers}
                priorityRequests={scopedPriorityRequests}
                currentUser={focalUser}
                onSelectDemand={(d) => setSelectedDemandId(d.id)}
              />
            )}

            {activeTab === 'gestao' && (
              <ManagementBoard
                demands={scopedDemands}
                developers={developers}
                logs={scopedLogs}
                priorityRequests={scopedPriorityRequests}
                currentUser={focalUser}
                onSelectDemand={(d) => setSelectedDemandId(d.id)}
                onSubmitBatchPriorityRequest={handleSubmitBatchPriorityRequest}
              />
            )}

            {activeTab === 'desenvolvedor' && (
              <DeveloperWorkspaceView
                demands={demands}
                developers={developers}
                areas={areas}
                priorityRequests={priorityRequests}
                onSelectDemand={(d) => setSelectedDemandId(d.id)}
                onUpdateStatus={handleUpdateStatus}
                onUpdateDeveloper={handleUpdateDeveloper}
                onUpdateSinglePriority={handleUpdateSinglePriority}
                onUpdateCorrectionReason={handleUpdateCorrectionReason}
                onApplyDeveloperBatchPriorities={
                  handleApplyDeveloperBatchPriorities
                }
                onOpenAreasModal={() => setAreasModalOpen(true)}
                onEvaluatePriorityRequest={handleEvaluatePriorityRequest}
              />
            )}

            {activeTab === 'logs' && (
              <LogsView
                logs={logs}
                demands={demands}
                developers={developers}
                areas={areas}
                authToken={authToken}
                onUpdateDemandDetails={handleUpdateDemandDetails}
                onDeleteDemandById={handleDeleteDemandById}
                onDeleteLogRow={handleDeleteLogRow}
              />
            )}

            {activeTab === 'configuracoes' && authRole === 'admin' && (
              <SettingsView
                authToken={authToken}
                developers={developers}
                demands={demands}
                onAddDeveloper={handleAddDeveloper}
                onDeleteDeveloper={handleDeleteDeveloper}
              />
            )}
          </div>
        </main>
        <footer className="shrink-0 border-t border-slate-200/80 px-4 py-2 text-right text-[10px] text-slate-500 sm:px-6" aria-label="Versão e atualização do sistema">Versão 1.7 · Publicada em 09/12/2026 às 08:54</footer>
      </div>

      <DemandDetailDrawer
        key={selectedDemand?.id || 'closed'}
        demand={selectedDemand}
        demandLogs={selectedDemandLogs}
        onClose={() => setSelectedDemandId(null)}
      />

      {areasModalOpen && (
        <AreasModal
          isOpen={areasModalOpen}
          areas={areas}
          developers={developers}
          onClose={() => setAreasModalOpen(false)}
          onSaveAreas={handleSaveAreas}
        />
      )}

      {accessPromptTab && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAccessPrompt();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-access-title"
            aria-describedby="portal-access-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeAccessPrompt();
            }}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F2B5B]">
              Acesso restrito
            </p>
            <h2 id="portal-access-title" className="mt-1 text-xl font-bold text-slate-900">
              Confirmar senha
            </h2>
            <p id="portal-access-description" className="mt-2 text-sm text-slate-600">
              Digite a senha para acessar {PASSWORD_PROTECTED_TAB_TITLES[accessPromptTab]}.
            </p>

            <form onSubmit={handleAccessSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="portal-access-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Senha
                </label>
                <input
                  id="portal-access-password"
                  type="password"
                  autoFocus
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  value={accessPassword}
                  onChange={(event) => {
                    setAccessPassword(event.target.value);
                    setAccessError(null);
                  }}
                  aria-invalid={Boolean(accessError)}
                  aria-describedby={accessError ? 'portal-access-error' : undefined}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-[#0F2B5B] focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20"
                />
                {accessError && (
                  <p
                    id="portal-access-error"
                    role="alert"
                    className="mt-2 text-sm text-red-600"
                  >
                    {accessError}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeAccessPrompt}
                  disabled={accessChecking}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={accessChecking || !accessPassword}
                  className="rounded-lg bg-[#0F2B5B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d7c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {accessChecking ? 'Verificando...' : 'Entrar'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

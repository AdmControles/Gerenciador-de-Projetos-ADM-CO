import React from 'react';
import {
  BarChart3,
  FilePlus2,
  FolderKanban,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {PortalAuthRole} from '../services/accessAuth';
import {PortalTab, PortalUserSummary} from '../types/portal';

interface SidebarProps {
  activeTab: PortalTab;
  authRole: PortalAuthRole;
  focalUser?: PortalUserSummary | null;
  onSelectTab: (tab: PortalTab) => void;
  onLockPortal: () => void;
  pendingApprovalsCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItemConfig {
  id: PortalTab;
  label: string;
  description: string;
  icon: React.ReactNode;
  meta?: string;
  featured?: boolean;
  locked?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  authRole,
  focalUser,
  onSelectTab,
  onLockPortal,
  pendingApprovalsCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const [hoverExpanded, setHoverExpanded] = React.useState(false);   const [collapseAfterMouseLeave, setCollapseAfterMouseLeave] = React.useState(false);   const isCollapsedDesktop = collapsed && !hoverExpanded;   const canSeeDeveloperGroup = authRole === 'desenvolvedor' || authRole === 'admin';

  const pontoFocalItems: NavItemConfig[] = [
    {
      id: 'cadastrar',
      label: 'Abrir Forms',
      description: 'Novo indicador ou melhoria',
      icon: <FilePlus2 className="h-4 w-4 shrink-0" />,
      featured: true,
    },
    {
      id: 'gestao',
      label: 'Gerenciador',
      description: 'Painel principal de demandas',
      icon: <FolderKanban className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'visualizacao',
      label: 'Minhas Solicitações',
      description: 'Relembre o que você pediu',
      icon: <BarChart3 className="h-4 w-4 shrink-0" />,
    },
  ];

  const developerItems: NavItemConfig[] = [
    {
      id: 'desenvolvedor',
      label: 'Desenvolvedor',
      description: 'Categorias e aprovações',
      icon: <Wrench className="h-4 w-4 shrink-0" />,
      meta:
        pendingApprovalsCount > 0
          ? `${pendingApprovalsCount} pend.`
          : undefined,
    },
    {
      id: 'logs',
      label: 'Logs de Demanda',
      description: 'Histórico, edição e exclusão',
      icon: <ScrollText className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'configuracoes',
      label: 'Configurações',
      description: 'Senhas e desenvolvedores',
      icon: <Settings className="h-4 w-4 shrink-0" />,
      locked: authRole !== 'admin',
    },
  ];

  const handleSelect = (tab: PortalTab) => {
    if (tab !== activeTab && collapsed && hoverExpanded) setCollapseAfterMouseLeave(true); onSelectTab(tab);
    onCloseMobile();
  };

  const renderNavButton = (
    item: NavItemConfig,
    isCollapsedDesktop: boolean,
    isSubdued = false
  ) => {
    const isActive = activeTab === item.id;
    const isFeatured = Boolean(item.featured);

    return (
      <button
        key={item.id}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSelect(item.id);
        }}
        title={isCollapsedDesktop ? item.label : undefined}
        className={`relative w-full flex items-center ${
          isCollapsedDesktop
            ? 'justify-center px-2 py-2.5'
            : isFeatured
            ? 'justify-between gap-2 px-3 py-2.5'
            : isSubdued
            ? 'justify-between gap-2 px-3 py-2'
            : 'justify-between gap-2 px-3 py-2.5'
        } rounded-lg text-left transition-all duration-150 ${
          isActive
            ? 'bg-[#0F2B5B] text-white shadow-sm ring-1 ring-[#0F2B5B]/20'
            : isFeatured
            ? 'bg-blue-50/70 text-[#0F2B5B] border border-slate-300 hover:bg-blue-50 shadow-2xs'
            : isSubdued
            ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <span
          className={`flex items-center ${
            isCollapsedDesktop ? 'justify-center' : 'items-start gap-3 min-w-0'
          }`}
        >
          <span
            className={`${isCollapsedDesktop ? '' : 'mt-0.5'} ${
              isActive
                ? 'text-blue-200'
                : isFeatured
                ? 'text-[#0F2B5B]'
                : isSubdued
                ? 'text-slate-400'
                : 'text-slate-500'
            }`}
          >
            {item.icon}
          </span>
          {!isCollapsedDesktop && (
            <span className="min-w-0">
              <span
                className={`block leading-tight whitespace-nowrap truncate ${
                  isFeatured
                    ? 'text-[13px] font-bold'
                    : isSubdued
                    ? 'text-xs font-medium'
                    : 'text-sm font-semibold'
                } ${isActive ? 'portal-nav-shine' : ''}`}
              >
                {item.label}
              </span>
              <span
                className={`block text-[11px] mt-0.5 truncate ${
                  isActive ? 'text-blue-100/85' : 'text-slate-500'
                }`}
              >
                {item.description}
              </span>
            </span>
          )}
        </span>
        {!isCollapsedDesktop && item.meta && (
          <span
            className={`text-xs font-mono tabular-nums shrink-0 ${
              isActive ? 'text-blue-100' : 'text-red-600 font-semibold'
            }`}
          >
            {item.meta}
          </span>
        )}
        {!isCollapsedDesktop && item.locked && (
          <Lock
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? 'text-blue-200' : 'text-slate-400'
            }`}
            aria-label="Acesso restrito"
          />
        )}
      </button>
    );
  };

  const renderGroupHeader = (
    title: string,
    isCollapsedDesktop: boolean,
    toneClass: string
  ) =>
    isCollapsedDesktop ? (
      <div className="my-2 mx-2 border-t border-slate-200/80" aria-hidden="true" />
    ) : (
      <div className="px-3 pb-1 flex items-center gap-2.5">
        <span
          className={`text-[11px] font-semibold tracking-tight whitespace-nowrap ${toneClass}`}
        >
          {title}
        </span>
        <span className="h-px flex-1 bg-slate-200/80" aria-hidden="true" />
      </div>
    );

  const renderSidebarContent = (isCollapsedDesktop: boolean) => (
    <div className="flex flex-col h-full">
      {/* Barra superior limpa da navegação */}
      <div
        className={`px-3 py-3 border-b border-slate-200 flex items-center ${
          isCollapsedDesktop ? 'justify-center' : 'justify-between gap-2'
        }`}
      >
        {!isCollapsedDesktop && (
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
            Menu
          </span>
        )}

        {/* Botão Minimizar / Expandir (Desktop/Tablet md+) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setHoverExpanded(false); setCollapseAfterMouseLeave(false); onToggleCollapse();
          }}
          title={isCollapsedDesktop ? 'Expandir menu' : 'Minimizar menu'}
          aria-label={isCollapsedDesktop ? 'Expandir menu' : 'Minimizar menu'}
          className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 hover:text-[#0F2B5B] hover:bg-slate-100 border border-slate-200 transition-colors shrink-0"
        >
          {isCollapsedDesktop ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {/* Botão fechar no mobile (< md) */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="md:hidden p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        className="p-2.5 flex-1 flex flex-col overflow-y-auto gap-4"
        aria-label="Navegação principal"
      >
        {/* Grupo 1: Ponto Focal */}
        <div className="space-y-1.5">
          {!isCollapsedDesktop &&
            renderGroupHeader(
              'Ponto Focal',
              isCollapsedDesktop,
              'text-[#0F2B5B]'
            )}
          <div className="space-y-1">
            {pontoFocalItems.map((item) =>
              renderNavButton(
                item,
                isCollapsedDesktop,
                item.id === 'visualizacao'
              )
            )}
          </div>
        </div>

        {/* Grupo 2: Desenvolvedor */}
        {canSeeDeveloperGroup && (
          <div className="pt-2 space-y-1.5">
            {renderGroupHeader(
              'Desenvolvedor',
              isCollapsedDesktop,
              'text-slate-500'
            )}
            <div className="space-y-1">
              {developerItems.map((item) =>
                renderNavButton(item, isCollapsedDesktop)
              )}
            </div>
          </div>
        )}

        {/* Rodapé com perfil ativo e troca de acesso */}
        <div className="mt-auto pt-3 border-t border-slate-200 space-y-1.5">
          {!isCollapsedDesktop && (
            <div className="px-3 py-1 flex items-start gap-2 text-[11px] text-slate-500">
              <UserCheck className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0 mt-0.5" />
              {authRole === 'ponto_focal' && focalUser ? (
                <div className="min-w-0 leading-tight">
                  <div className="truncate font-semibold text-slate-800">
                    {focalUser.name}
                  </div>
                  <div className="truncate text-[10px] text-slate-500 mt-0.5">
                    {focalUser.accessLevel === 'chefe'
                      ? `Chefe · ${focalUser.groupName}`
                      : focalUser.masterView
                      ? `ADM Master · ${focalUser.groupName}`
                      : focalUser.groupName}
                  </div>
                </div>
              ) : (
                <span className="truncate font-medium">
                  {authRole === 'ponto_focal'
                    ? 'Acesso: Ponto Focal'
                    : authRole === 'admin'
                    ? 'Acesso: KeyUser'
                    : 'Acesso: Dev'}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLockPortal();
              onCloseMobile();
            }}
            title={isCollapsedDesktop ? 'Trocar senha / Sair' : undefined}
            className={`w-full flex items-center ${
              isCollapsedDesktop ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-2'
            } rounded-lg text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50/70 transition-colors`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!isCollapsedDesktop && <span>Trocar acesso</span>}
          </button>
        </div>
      </nav>
    </div>
  );

  return (
    <>
      {/* Menu 1 fixo e levemente mais destacado que o Menu 2 */}
      <aside
        onClick={isCollapsedDesktop ? onToggleCollapse : undefined} onMouseEnter={() => { if (collapsed) setHoverExpanded(true); }} onMouseLeave={() => { if (!collapseAfterMouseLeave) return; setHoverExpanded(false); setCollapseAfterMouseLeave(false); }}
        title={isCollapsedDesktop ? 'Clique para expandir o menu' : undefined}
        className={`hidden md:flex flex-col shrink-0 portal-menu-1 border-r z-10 md:h-full transition-[width] duration-200 ease-out ${
          isCollapsedDesktop ? 'w-16 cursor-pointer' : 'w-64'
        }`}
      >
        {renderSidebarContent(isCollapsedDesktop)}
      </aside>

      {/* Gaveta deslizante no Mobile (< md) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/40"
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] portal-menu-1 h-full border-r shadow-xl z-10 animate-panel-fade">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};

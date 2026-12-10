import React, {type FormEvent, useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Crown,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  PortalAuthRole,
  createAdminGroup,
  createAdminUser,
  deleteAdminGroup,
  deleteAdminUser,
  fetchAdminDirectory,
  resetPortalPasswordsToDefault,
  updateAdminGroup,
  updateAdminUser,
  updatePortalRolePassword,
} from '../services/accessAuth';
import {
  DemandItem,
  Developer,
  DeveloperId,
  PortalAccessLevel,
  PortalAdminUserRecord,
  PortalUserGroup,
} from '../types/portal';

const AccessSwitch = ({
  checked,
  disabled = false,
  label,
  description,
  pending = false,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  description: string;
  pending?: boolean;
  onChange: () => void;
}) => (
  <div className="min-w-0 space-y-1">
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-semibold text-slate-700">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-description={description}
        title={description}
        aria-busy={pending}
        disabled={disabled}
        onClick={onChange}
        className={`inline-flex min-h-8 shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2B5B]/40 disabled:cursor-wait disabled:opacity-70 ${
          checked
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
        }`}
      >
        <span
          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
            checked ? 'bg-emerald-600' : 'bg-slate-400'
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-[left] ${
              checked ? 'left-4' : 'left-0.5'
            }`}
          />
        </span>
        <span>{pending ? 'Salvando...' : checked ? 'Sim' : 'Não'}</span>
      </button>
    </div>
    <p className="text-[10px] leading-4 text-slate-500">{description}</p>
  </div>
);

interface SettingsViewProps {
  authToken: string;
  developers: Developer[];
  demands: DemandItem[];
  onAddDeveloper: (payload: {
    name: string;
    role?: string;
    email?: string;
  }) => Developer;
  onDeleteDeveloper: (
    developerId: DeveloperId,
    reassignToDeveloperId?: DeveloperId
  ) => void;
}

type SettingsSubTab = 'users' | 'developers' | 'passwords';

interface RolePasswordConfig {
  role: PortalAuthRole;
  label: string;
  scope: string;
}

const ROLE_PASSWORD_PROFILES: RolePasswordConfig[] = [
  {
    role: 'ponto_focal',
    label: 'Ponto Focal (Senha inicial padrão)',
    scope:
      'Utilizada por novos usuários ou após reset de senha para cadastrarem a senha pessoal no próximo acesso.',
  },
  {
    role: 'desenvolvedor',
    label: 'Dev',
    scope: 'Acesso às abas operacionais do portal, exceto Configurações.',
  },
  {
    role: 'admin',
    label: 'KeyUser',
    scope:
      'Acesso privilegiado completo, incluindo gestão de usuários, hierarquia e senhas.',
  },
];

const ACCESS_LEVEL_LABELS: Record<PortalAccessLevel, string> = {
  chefe: 'Chefe',
  apoio_master: 'ADM (Apoio Master)',
  padrao: 'Usuário Padrão',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  authToken,
  developers,
  demands,
  onAddDeveloper,
  onDeleteDeveloper,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>('users');
  const [menu2Collapsed, setMenu2Collapsed] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // --- Usuários, Grupos e Hierarquia (KeyUser privilegiado) ---
  const [groups, setGroups] = useState<PortalUserGroup[]>([]);
  const [users, setUsers] = useState<PortalAdminUserRecord[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [savingAccessId, setSavingAccessId] = useState<string | null>(null);
  const [directoryError, setDirectoryError] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupsPanelExpanded, setGroupsPanelExpanded] = useState(true);
  const [menu2GroupsExpanded, setMenu2GroupsExpanded] = useState(false);
  const [expandedBranchIds, setExpandedBranchIds] = useState<Set<string>>(
    () => new Set()
  );
  const [userSearch, setUserSearch] = useState('');

  // Novo grupo
  const [newGroupFormOpen, setNewGroupFormOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');

  // Novo membro
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberGroupId, setNewMemberGroupId] = useState('');
  const [newMemberAccessLevel, setNewMemberAccessLevel] =
    useState<PortalAccessLevel>('padrao');
  const [newMemberMasterView, setNewMemberMasterView] = useState(false);
  const [newMemberManagerId, setNewMemberManagerId] = useState('');
  const [newMemberUseDefaultPass, setNewMemberUseDefaultPass] = useState(true);
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [newMemberRequireSetup, setNewMemberRequireSetup] = useState(true);
  const [memberSaving, setMemberSaving] = useState(false);

  // Visualização, reset e edição por linha
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Set<string>>(
    () => new Set()
  );
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserGroupId, setEditUserGroupId] = useState('');
  const [editUserAccessLevel, setEditUserAccessLevel] =
    useState<PortalAccessLevel>('padrao');
  const [editUserMasterView, setEditUserMasterView] = useState(false);
  const [editUserManagerId, setEditUserManagerId] = useState('');

  // Alterar senha específica do usuário
  const [passwordModalUser, setPasswordModalUser] =
    useState<PortalAdminUserRecord | null>(null);
  const [userNextPassword, setUserNextPassword] = useState('');
  const [userNextPasswordConfirm, setUserNextPasswordConfirm] = useState('');
  const [userForceSetupOnNext, setUserForceSetupOnNext] = useState(false);
  const [userPasswordVisible, setUserPasswordVisible] = useState(false);
  const [userPasswordError, setUserPasswordError] = useState('');

  // Exclusão de membro
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  // --- Desenvolvedores ---
  const [addDevOpen, setAddDevOpen] = useState(false);
  const [newDevName, setNewDevName] = useState('');
  const [newDevRole, setNewDevRole] = useState('Desenvolvedor BI');
  const [newDevEmail, setNewDevEmail] = useState('');
  const [devError, setDevError] = useState('');
  const [deletingDevId, setDeletingDevId] = useState<DeveloperId | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');

  // --- Senhas gerais do Portal ---
  const [passwordDrafts, setPasswordDrafts] = useState<
    Record<PortalAuthRole, {next: string; confirm: string; visible: boolean}>
  >({
    ponto_focal: {next: '', confirm: '', visible: false},
    desenvolvedor: {next: '', confirm: '', visible: false},
    admin: {next: '', confirm: '', visible: false},
  });
  const [passwordErrors, setPasswordErrors] = useState<
    Partial<Record<PortalAuthRole, string>>
  >({});
  const [savingRole, setSavingRole] = useState<PortalAuthRole | null>(null);
  const [customPasswordsActive, setCustomPasswordsActive] = useState(false);
  const [confirmResetPasswords, setConfirmResetPasswords] = useState(false);

  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    setDirectoryError('');
    try {
      const data = await fetchAdminDirectory(authToken);
      setGroups(data.groups);
      setUsers(data.users);
      setCustomPasswordsActive(data.hasCustomRolePasscodes);
      if (data.groups.length > 0) {
        setNewMemberGroupId((prev) =>
          prev && data.groups.some((g) => g.id === prev)
            ? prev
            : data.groups[0].id
        );
      }
      setSelectedGroupId((prev) =>
        prev && data.groups.some((g) => g.id === prev) ? prev : null
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os usuários cadastrados.'
      );
    } finally {
      setDirectoryLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const demandCountByDev = useMemo(() => {
    const map = new Map<DeveloperId, number>();
    for (const d of demands) {
      map.set(d.responsavelId, (map.get(d.responsavelId) || 0) + 1);
    }
    return map;
  }, [demands]);

  const groupStats = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        chefes: PortalAdminUserRecord[];
        masters: PortalAdminUserRecord[];
        standards: PortalAdminUserRecord[];
      }
    >();
    for (const g of groups) {
      map.set(g.id, {total: 0, chefes: [], masters: [], standards: []});
    }
    for (const u of users) {
      const entry = map.get(u.groupId) || {
        total: 0,
        chefes: [],
        masters: [],
        standards: [],
      };
      entry.total += 1;
      if (u.accessLevel === 'chefe') {
        entry.chefes.push(u);
      } else if (u.masterView) {
        entry.masters.push(u);
      } else {
        entry.standards.push(u);
      }
      map.set(u.groupId, entry);
    }
    return map;
  }, [groups, users]);

  const trimmedSearch = userSearch.trim().toLowerCase();
  const isSearchActive = trimmedSearch.length > 0;

  // Só exibe usuários quando um grupo é selecionado OU quando há busca digitada
  const shouldShowUsersTable = Boolean(selectedGroupId) || isSearchActive;

  const displayedUsers = useMemo(() => {
    if (!shouldShowUsersTable) return [];
    return users.filter((u) => {
      if (isSearchActive) {
        const matchesQuery =
          u.name.toLowerCase().includes(trimmedSearch) ||
          u.email.toLowerCase().includes(trimmedSearch) ||
          u.groupName.toLowerCase().includes(trimmedSearch);
        if (!matchesQuery) return false;
        if (selectedGroupId && u.groupId !== selectedGroupId) return false;
        return true;
      }
      return u.groupId === selectedGroupId;
    });
  }, [
    shouldShowUsersTable,
    users,
    isSearchActive,
    trimmedSearch,
    selectedGroupId,
  ]);

  const selectedGroupObj = useMemo(
    () =>
      selectedGroupId
        ? groups.find((g) => g.id === selectedGroupId) || null
        : null,
    [groups, selectedGroupId]
  );

  const selectedGroupHierarchy = useMemo(() => {
    if (!selectedGroupId) {
      return {chefes: [], masters: [], standards: []};
    }
    const stats = groupStats.get(selectedGroupId);
    return (
      stats || {
        chefes: [],
        masters: [],
        standards: [],
      }
    );
  }, [groupStats, selectedGroupId]);

  const managersInNewMemberGroup = useMemo(() => {
    return users.filter(
      (u) =>
        u.groupId === newMemberGroupId &&
        (u.accessLevel === 'chefe' || u.masterView)
    );
  }, [users, newMemberGroupId]);

  const handleSelectGroupBranch = (groupId: string) => {
    setSubTab('users');
    setEditingGroupId(null);
    setSelectedGroupId((prev) => {
      const next = prev === groupId ? null : groupId;
      setExpandedBranchIds((curr) => {
        const updated = new Set(curr);
        if (next) {
          updated.add(next);
        } else {
          updated.delete(groupId);
        }
        return updated;
      });
      return next;
    });
  };

  const handleToggleBranchExpand = (
    event: React.MouseEvent,
    groupId: string
  ) => {
    event.stopPropagation();
    setExpandedBranchIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const toggleRevealPassword = (userId: string) => {
    setRevealedPasswordIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const openAddMemberWithPrefill = (prefillText?: string) => {
    setSubTab('users');
    setAddMemberOpen(true);
    setNewGroupFormOpen(false);
    if (selectedGroupId) {
      setNewMemberGroupId(selectedGroupId);
    }
    if (prefillText) {
      if (prefillText.includes('@')) {
        setNewMemberEmail(prefillText.trim().toLowerCase());
      } else {
        setNewMemberName(prefillText.trim());
      }
    }
  };

  const handleCreateGroup = async (event: FormEvent) => {
    event.preventDefault();
    setDirectoryError('');
    setFeedbackMessage('');
    try {
      const created = await createAdminGroup(authToken, {
        name: newGroupName,
        description: newGroupDescription,
      });
      setNewGroupName('');
      setNewGroupDescription('');
      setNewGroupFormOpen(false);
      await loadDirectory();
      setSelectedGroupId(created.id);
      setExpandedBranchIds((prev) => new Set(prev).add(created.id));
      setNewMemberGroupId(created.id);
      setFeedbackMessage(`Grupo "${created.name}" criado com sucesso.`);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao criar grupo.'
      );
    }
  };

  const handleRenameGroup = async (groupId: string) => {
    setDirectoryError('');
    setFeedbackMessage('');
    try {
      const updated = await updateAdminGroup(authToken, groupId, {
        name: editingGroupName,
      });
      setEditingGroupId(null);
      await loadDirectory();
      setFeedbackMessage(`Grupo atualizado para "${updated.name}".`);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao renomear grupo.'
      );
    }
  };

  const handleToggleGroupAccess = async (group: PortalUserGroup) => {
    setDirectoryError('');
    setFeedbackMessage('');
    const savingId = `group:${group.id}`;
    setSavingAccessId(savingId);
    try {
      const updated = await updateAdminGroup(authToken, group.id, {
        name: group.name,
        description: group.description,
        accessEnabled: !group.accessEnabled,
      });
      setGroups((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setUsers((current) =>
        current.map((item) =>
          item.groupId === updated.id
            ? { ...item, groupAccessEnabled: updated.accessEnabled }
            : item
        )
      );
      setFeedbackMessage(
        ''
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao alterar acesso do grupo.'
      );
    } finally {
      setSavingAccessId(null);
    }
  };

  const handleRemoveGroup = async (group: PortalUserGroup) => {
    setDirectoryError('');
    setFeedbackMessage('');
    try {
      await deleteAdminGroup(authToken, group.id);
      if (selectedGroupId === group.id) {
        setSelectedGroupId(null);
      }
      await loadDirectory();
      setFeedbackMessage(`Grupo "${group.name}" removido.`);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao excluir grupo.'
      );
    }
  };

  const handleCreateMember = async (event: FormEvent) => {
    event.preventDefault();
    if (memberSaving) return;
    setDirectoryError('');
    setFeedbackMessage('');
    setMemberSaving(true);
    try {
      const created = await createAdminUser(authToken, {
        email: newMemberEmail,
        name: newMemberName,
        groupId: newMemberGroupId,
        accessLevel: newMemberAccessLevel,
        masterView:
          newMemberAccessLevel === 'chefe' ||
          newMemberAccessLevel === 'apoio_master'
            ? true
            : newMemberMasterView,
        managerId:
          newMemberAccessLevel === 'chefe'
            ? undefined
            : newMemberManagerId || managersInNewMemberGroup[0]?.id,
        password: newMemberUseDefaultPass ? undefined : newMemberPassword,
        useDefaultInitialPassword: newMemberUseDefaultPass,
        requiresPasswordSetup: newMemberRequireSetup,
      });
      setNewMemberEmail('');
      setNewMemberName('');
      setNewMemberAccessLevel('padrao');
      setNewMemberMasterView(false);
      setNewMemberManagerId('');
      setNewMemberUseDefaultPass(true);
      setNewMemberPassword('');
      setNewMemberRequireSetup(true);
      setAddMemberOpen(false);
      await loadDirectory();
      setSelectedGroupId(created.groupId);
      setExpandedBranchIds((prev) => new Set(prev).add(created.groupId));
      setFeedbackMessage(
        `Membro "${created.name}" (${created.email}) cadastrado em ${created.groupName}.`
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao cadastrar membro.'
      );
    } finally {
      setMemberSaving(false);
    }
  };

  const startEditUser = (user: PortalAdminUserRecord) => {
    setEditingUserId(user.id);
    setEditUserName(user.name);
    setEditUserEmail(user.email);
    setEditUserGroupId(user.groupId);
    setEditUserAccessLevel(user.accessLevel);
    setEditUserMasterView(user.masterView);
    setEditUserManagerId(user.managerId || '');
    setDeletingUserId(null);
    setDirectoryError('');
  };

  const handleSaveEditUser = async (userId: string) => {
    setDirectoryError('');
    setFeedbackMessage('');
    try {
      const updated = await updateAdminUser(authToken, userId, {
        name: editUserName,
        email: editUserEmail,
        groupId: editUserGroupId,
        accessLevel: editUserAccessLevel,
        masterView:
          editUserAccessLevel === 'chefe' ||
          editUserAccessLevel === 'apoio_master'
            ? true
            : editUserMasterView,
        managerId:
          editUserAccessLevel === 'chefe' ? null : editUserManagerId || null,
      });
      setEditingUserId(null);
      await loadDirectory();
      setFeedbackMessage(`Dados de "${updated.name}" atualizados.`);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao atualizar membro.'
      );
    }
  };

  const handleToggleMasterView = async (user: PortalAdminUserRecord) => {
    if (user.accessLevel === 'chefe') return;
    setDirectoryError('');
    setFeedbackMessage('');
    const nextMaster = !user.masterView;
    const nextAccessLevel: PortalAccessLevel = nextMaster
      ? 'apoio_master'
      : 'padrao';
    const savingId = `master:${user.id}`;
    setSavingAccessId(savingId);
    try {
      const updated = await updateAdminUser(authToken, user.id, {
        accessLevel: nextAccessLevel,
        masterView: nextMaster,
      });
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setFeedbackMessage(
        nextMaster
          ? ''
          : ''
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error
          ? err.message
          : 'Não foi possível alterar a visualização master.'
      );
    } finally {
      setSavingAccessId(null);
    }
  };

  const handleToggleUserAccess = async (user: PortalAdminUserRecord) => {
    setDirectoryError('');
    setFeedbackMessage('');
    const savingId = `user:${user.id}`;
    setSavingAccessId(savingId);
    try {
      const updated = await updateAdminUser(authToken, user.id, {
        accessEnabled: !user.accessEnabled,
      });
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setFeedbackMessage(
        ''
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error
          ? err.message
          : 'Erro ao alterar acesso do usuário.'
      );
    } finally {
      setSavingAccessId(null);
    }
  };

  const handleQuickResetUserPassword = async (
    user: PortalAdminUserRecord
  ) => {
    if (resettingUserId) return;
    setDirectoryError('');
    setFeedbackMessage('');
    setResettingUserId(user.id);
    try {
      const updated = await updateAdminUser(authToken, user.id, {
        resetToDefaultInitial: true,
      });
      await loadDirectory();
      setFeedbackMessage(
        `Senha de "${updated.name}" resetada para a senha padrão. No próximo acesso, o usuário deverá cadastrar uma nova senha pessoal.`
      );
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao resetar senha do usuário.'
      );
    } finally {
      setResettingUserId(null);
    }
  };

  const openUserPasswordModal = (user: PortalAdminUserRecord) => {
    setPasswordModalUser(user);
    setUserNextPassword('');
    setUserNextPasswordConfirm('');
    setUserForceSetupOnNext(false);
    setUserPasswordVisible(false);
    setUserPasswordError('');
  };

  const handleSaveUserPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!passwordModalUser) return;
    setUserPasswordError('');
    const cleanNext = userNextPassword.trim();
    const cleanConfirm = userNextPasswordConfirm.trim();
    if (cleanNext.length < 4) {
      setUserPasswordError('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }
    if (cleanNext !== cleanConfirm) {
      setUserPasswordError('A confirmação não confere com a nova senha.');
      return;
    }

    try {
      const updated = await updateAdminUser(authToken, passwordModalUser.id, {
        password: cleanNext,
        requiresPasswordSetup: userForceSetupOnNext,
      });
      setPasswordModalUser(null);
      await loadDirectory();
      setFeedbackMessage(`Senha de "${updated.name}" atualizada.`);
    } catch (err) {
      setUserPasswordError(
        err instanceof Error ? err.message : 'Erro ao alterar senha.'
      );
    }
  };

  const handleResetUserToInitialFromModal = async () => {
    if (!passwordModalUser) return;
    setUserPasswordError('');
    try {
      const updated = await updateAdminUser(authToken, passwordModalUser.id, {
        resetToDefaultInitial: true,
      });
      setPasswordModalUser(null);
      await loadDirectory();
      setFeedbackMessage(
        `Senha de "${updated.name}" resetada para a senha padrão. No próximo acesso, o usuário deverá criar outra senha.`
      );
    } catch (err) {
      setUserPasswordError(
        err instanceof Error ? err.message : 'Erro ao resetar senha.'
      );
    }
  };

  const handleConfirmDeleteUser = async (user: PortalAdminUserRecord) => {
    setDirectoryError('');
    setFeedbackMessage('');
    try {
      await deleteAdminUser(authToken, user.id);
      setDeletingUserId(null);
      await loadDirectory();
      setFeedbackMessage(`Membro "${user.name}" removido do portal.`);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Erro ao remover membro.'
      );
    }
  };

  // --- Desenvolvedores handlers ---
  const handleAddDevSubmit = (e: FormEvent) => {
    e.preventDefault();
    setDevError('');
    setFeedbackMessage('');

    const cleanName = newDevName.trim();
    if (cleanName.length < 2) {
      setDevError('Informe o nome completo do desenvolvedor.');
      return;
    }

    if (
      developers.some((d) => d.name.toLowerCase() === cleanName.toLowerCase())
    ) {
      setDevError('Já existe um desenvolvedor cadastrado com esse nome.');
      return;
    }

    const created = onAddDeveloper({
      name: cleanName,
      role: newDevRole,
      email: newDevEmail,
    });
    setNewDevName('');
    setNewDevRole('Desenvolvedor BI');
    setNewDevEmail('');
    setAddDevOpen(false);
    setFeedbackMessage(`Desenvolvedor "${created.name}" adicionado com sucesso.`);
  };

  const handleStartDeleteDev = (devId: DeveloperId) => {
    const firstOther = developers.find((d) => d.id !== devId);
    setDeletingDevId(devId);
    setReassignTargetId(firstOther?.id || '');
    setDevError('');
    setFeedbackMessage('');
  };

  const handleConfirmDeleteDev = (dev: Developer) => {
    if (developers.length <= 1) {
      setDevError('É necessário manter ao menos um desenvolvedor cadastrado.');
      return;
    }
    const targetReassign =
      reassignTargetId === '__DELETE_DEMANDS__' ? undefined : reassignTargetId;
    onDeleteDeveloper(dev.id, targetReassign);
    setDeletingDevId(null);
    setFeedbackMessage(
      `Desenvolvedor "${dev.name}" excluído permanentemente.`
    );
  };

  // --- Senhas do Portal handlers ---
  const handlePasswordInputChange = (
    role: PortalAuthRole,
    field: 'next' | 'confirm',
    value: string
  ) => {
    setPasswordDrafts((prev) => ({
      ...prev,
      [role]: {...prev[role], [field]: value},
    }));
    if (passwordErrors[role]) {
      setPasswordErrors((prev) => ({...prev, [role]: undefined}));
    }
  };

  const handleTogglePasswordVisible = (role: PortalAuthRole) => {
    setPasswordDrafts((prev) => ({
      ...prev,
      [role]: {...prev[role], visible: !prev[role].visible},
    }));
  };

  const handleSaveRolePassword = async (
    event: FormEvent<HTMLFormElement>,
    profile: RolePasswordConfig
  ) => {
    event.preventDefault();
    if (savingRole) return;

    const draft = passwordDrafts[profile.role];
    const next = draft.next.trim();
    const confirm = draft.confirm.trim();

    setFeedbackMessage('');
    setPasswordErrors((prev) => ({...prev, [profile.role]: undefined}));

    if (next.length < 4) {
      setPasswordErrors((prev) => ({
        ...prev,
        [profile.role]: 'A nova senha deve ter pelo menos 4 caracteres.',
      }));
      return;
    }

    if (next !== confirm) {
      setPasswordErrors((prev) => ({
        ...prev,
        [profile.role]: 'A confirmação não confere com a nova senha.',
      }));
      return;
    }

    setSavingRole(profile.role);
    try {
      const res = await updatePortalRolePassword(authToken, profile.role, next);
      setPasswordDrafts((prev) => ({
        ...prev,
        [profile.role]: {next: '', confirm: '', visible: false},
      }));
      setCustomPasswordsActive(res.hasCustomRolePasscodes);
      setFeedbackMessage(
        `Senha do perfil ${profile.label} atualizada com sucesso.`
      );
    } catch (error) {
      setPasswordErrors((prev) => ({
        ...prev,
        [profile.role]:
          error instanceof Error
            ? error.message
            : 'Não foi possível atualizar a senha.',
      }));
    } finally {
      setSavingRole(null);
    }
  };

  const handleResetAllPasswords = async () => {
    try {
      const res = await resetPortalPasswordsToDefault(authToken);
      setCustomPasswordsActive(res.hasCustomRolePasscodes);
      setConfirmResetPasswords(false);
      setPasswordErrors({});
      setPasswordDrafts({
        ponto_focal: {next: '', confirm: '', visible: false},
        desenvolvedor: {next: '', confirm: '', visible: false},
        admin: {next: '', confirm: '', visible: false},
      });
      setFeedbackMessage(
        'Senhas padrão do portal restauradas com sucesso.'
      );
    } catch (error) {
      setDirectoryError(
        error instanceof Error
          ? error.message
          : 'Erro ao restaurar senhas padrão.'
      );
    }
  };

  return (
    <div className="flex flex-col md:flex-row flex-1 min-h-0 md:h-full">
      {/* Menu 2 · Configurações */}
      <aside
        aria-label="Menu de Configurações"
        onClick={menu2Collapsed ? () => setMenu2Collapsed(false) : undefined}
        title={menu2Collapsed ? 'Clique para expandir o menu' : undefined}
        className={`portal-menu-2 border-b md:border-b-0 md:border-r shrink-0 md:h-full flex flex-col transition-[width] duration-200 ease-out ${
          menu2Collapsed ? 'w-full md:w-14 cursor-pointer' : 'w-full md:w-72'
        }`}
      >
        <div
          className={`px-3 py-2.5 border-b border-slate-200 flex items-center ${
            menu2Collapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!menu2Collapsed && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F2B5B] px-1">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Configurações</span>
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenu2Collapsed((prev) => !prev);
            }}
            title={
              menu2Collapsed
                ? 'Expandir menu de configurações'
                : 'Minimizar menu de configurações'
            }
            aria-label={
              menu2Collapsed
                ? 'Expandir menu de configurações'
                : 'Minimizar menu de configurações'
            }
            className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 hover:text-[#0F2B5B] hover:bg-slate-100 border border-slate-200 transition-colors shrink-0"
          >
            {menu2Collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {!menu2Collapsed && (
          <div className="p-2.5 flex-1 overflow-y-auto portal-scroll-panel space-y-3.5">
            {/* Opções principais do Menu 2 */}
            <nav aria-label="Seções de Configuração" className="space-y-1">
              <button
                type="button"
                onClick={() => setSubTab('users')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left border transition-colors ${
                  subTab === 'users'
                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Configurar Usuários</span>
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    subTab === 'users' ? 'text-blue-200' : 'text-slate-400'
                  }`}
                >
                  {users.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubTab('developers')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left border transition-colors ${
                  subTab === 'developers'
                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Code2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Configurar Desenvolvedores</span>
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    subTab === 'developers' ? 'text-blue-200' : 'text-slate-400'
                  }`}
                >
                  {developers.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubTab('passwords')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left border transition-colors ${
                  subTab === 'passwords'
                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Senhas do Portal</span>
                </span>
              </button>
            </nav>

            {/* Ramificação & Filtro rápido de Usuários no Menu 2 */}
            {subTab === 'users' && (
              <>
                <div className="pt-2.5 border-t border-slate-200">
                  <label
                    htmlFor="settings-menu2-user-search"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Localizar usuário cadastrado
                  </label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="settings-menu2-user-search"
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Nome ou e-mail..."
                      className="w-full pl-7 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                    />
                    {userSearch && (
                      <button
                        type="button"
                        onClick={() => setUserSearch('')}
                        aria-label="Limpar busca de usuário"
                        className="p-0.5 text-slate-400 hover:text-slate-700 rounded absolute right-1.5 top-1/2 -translate-y-1/2"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Árvore / Ramificação de Grupos (inicia minimizada) */}
                <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setMenu2GroupsExpanded((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-[#0F2B5B] hover:bg-slate-100 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Folder className="h-3.5 w-3.5 text-[#0F2B5B]" />
                      <span>Grupos ({groups.length})</span>
                    </span>
                    {menu2GroupsExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>

                  {menu2GroupsExpanded && (
                    <div className="space-y-1">
                      {groups.map((group) => {
                        const isSelected = selectedGroupId === group.id;
                        const isBranchOpen = expandedBranchIds.has(group.id);
                        const stats = groupStats.get(group.id) || {
                          total: 0,
                          chefes: [],
                          masters: [],
                          standards: [],
                        };

                        return (
                          <div key={group.id} className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleToggleBranchExpand(e, group.id)
                                }
                                aria-label={
                                  isBranchOpen
                                    ? `Recolher hierarquia de ${group.name}`
                                    : `Expandir hierarquia de ${group.name}`
                                }
                                className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0"
                              >
                                {isBranchOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectGroupBranch(group.id)
                                }
                                title={
                                  isSelected
                                    ? 'Clique para minimizar este grupo'
                                    : 'Clique para abrir este grupo'
                                }
                                className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-left border transition-colors ${
                                  isSelected
                                    ? 'bg-[#0F2B5B] text-white border-[#0F2B5B] font-semibold'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  {isSelected || isBranchOpen ? (
                                    <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-85" />
                                  ) : (
                                    <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                  )}
                                  <span className="truncate">{group.name}</span>
                                </span>
                                <span
                                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                                    isSelected
                                      ? 'text-blue-200'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {stats.total}
                                </span>
                              </button>
                            </div>

                            {isBranchOpen && (
                              <div className="ml-6 pl-2.5 border-l border-slate-200 space-y-1 py-1 text-[11px] text-slate-600">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <Crown className="h-3 w-3 text-[#0F2B5B] shrink-0" />
                                    <span className="truncate">
                                      Chefe:{' '}
                                      {stats.chefes.length > 0
                                        ? stats.chefes
                                            .map((c) => c.name.split(' ')[0])
                                            .join(', ')
                                        : '—'}
                                    </span>
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1">
                                    <Shield className="h-3 w-3 text-emerald-700 shrink-0" />
                                    <span>ADM Master</span>
                                  </span>
                                  <span className="font-mono tabular-nums text-slate-500">
                                    {stats.masters.length}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1">
                                    <User className="h-3 w-3 text-slate-500 shrink-0" />
                                    <span>Padrão</span>
                                  </span>
                                  <span className="font-mono tabular-nums text-slate-500">
                                    {stats.standards.length}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </aside>

      {/* Conteúdo Principal em Quadrante Único */}
      <div className="flex-1 min-w-0 md:h-full md:overflow-y-auto portal-scroll-panel p-4 sm:p-6 lg:p-8">
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Cabeçalho Unificado do Quadrante */}
          <header className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F2B5B]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Acesso KeyUser</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  {subTab === 'users' && (
                    <>
                      Configurar Usuários
                      {selectedGroupObj ? ` · ${selectedGroupObj.name}` : ''}
                      {isSearchActive ? ` · Filtro: "${userSearch.trim()}"` : ''}
                    </>
                  )}
                  {subTab === 'developers' &&
                    `Configurar Desenvolvedores (${developers.length})`}
                  {subTab === 'passwords' && 'Senhas do Portal'}
                </h1>
                {subTab === 'users' && (
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {groups.length}{' '}
                    {groups.length === 1 ? 'grupo' : 'grupos'}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    {users.length}{' '}
                    {users.length === 1 ? 'usuário' : 'usuários'}
                  </span>
                )}
              </div>
            </div>

            {/* Ações contextuais no cabeçalho único */}
            {subTab === 'users' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNewGroupFormOpen((prev) => !prev);
                    setAddMemberOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Novo Grupo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMemberOpen((prev) => !prev);
                    setNewGroupFormOpen(false);
                    if (selectedGroupId) {
                      setNewMemberGroupId(selectedGroupId);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Adicionar Membro
                </button>
              </div>
            )}

            {subTab === 'developers' && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddDevOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {addDevOpen ? 'Fechar Cadastro' : 'Adicionar Desenvolvedor'}
                </button>
              </div>
            )}

            {subTab === 'passwords' && customPasswordsActive && (
              <div className="flex items-center gap-2 shrink-0">
                {confirmResetPasswords ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-600 font-medium">
                      Restaurar senhas padrão?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmResetPasswords(false)}
                      className="px-2.5 py-1 font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResetAllPasswords()}
                      className="px-2.5 py-1 font-semibold text-white bg-[#0F2B5B] rounded-md hover:bg-[#173B7A]"
                    >
                      Confirmar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetPasswords(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar padrão
                  </button>
                )}
              </div>
            )}
          </header>

          {/* Mensagens integradas no mesmo quadrante */}
          {feedbackMessage && (
            <div className="px-5 sm:px-6 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-900">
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

          {directoryError && (
            <div
              role="alert"
              className="px-5 sm:px-6 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-xs text-red-800"
            >
              <span>{directoryError}</span>
              <button
                type="button"
                onClick={() => setDirectoryError('')}
                className="font-semibold text-red-900 hover:underline shrink-0"
              >
                Fechar
              </button>
            </div>
          )}

          {/* SEÇÃO 1: CONFIGURAR USUÁRIOS */}
          {subTab === 'users' && (
            <div>
              {/* Formulário integrado: Novo Grupo */}
              {newGroupFormOpen && (
                <form
                  onSubmit={handleCreateGroup}
                  className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-200 space-y-3 animate-panel-fade"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Criar Novo Grupo (ex.: Grupo Tairine, Grupo Marisa)
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewGroupFormOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nome do Grupo *
                      </label>
                      <input
                        type="text"
                        required
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="Ex: Grupo Marisa"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Descrição (opcional)
                      </label>
                      <input
                        type="text"
                        value={newGroupDescription}
                        onChange={(e) => setNewGroupDescription(e.target.value)}
                        placeholder="Área ou equipe atendida"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setNewGroupFormOpen(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
                    >
                      Criar Grupo
                    </button>
                  </div>
                </form>
              )}

              {/* Formulário integrado: Adicionar Novo Membro */}
              {addMemberOpen && (
                <form
                  onSubmit={handleCreateMember}
                  className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-200 space-y-4 animate-panel-fade"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Cadastrar Novo Membro no Portal
                    </span>
                    <button
                      type="button"
                      onClick={() => setAddMemberOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        E-mail Corporativo *
                      </label>
                      <input
                        type="email"
                        required
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        placeholder="usuario@mbrf.com"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nome Completo
                      </label>
                      <input
                        type="text"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Automático pelo e-mail se vazio"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Grupo *
                      </label>
                      <select
                        value={newMemberGroupId}
                        onChange={(e) => setNewMemberGroupId(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      >
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Tipo de Acesso *
                      </label>
                      <select
                        value={newMemberAccessLevel}
                        onChange={(e) => {
                          const nextLevel = e.target
                            .value as PortalAccessLevel;
                          setNewMemberAccessLevel(nextLevel);
                          setNewMemberMasterView(
                            nextLevel === 'chefe' ||
                              nextLevel === 'apoio_master'
                          );
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      >
                        <option value="padrao">Usuário Padrão</option>
                        <option value="apoio_master">ADM (Apoio Master)</option>
                        <option value="chefe">Chefe do Grupo</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
                    {newMemberAccessLevel !== 'chefe' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Hierarquia (Superior no Grupo)
                        </label>
                        <select
                          value={newMemberManagerId}
                          onChange={(e) =>
                            setNewMemberManagerId(e.target.value)
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                        >
                          <option value="">Chefe automático do grupo</option>
                          {managersInNewMemberGroup.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({ACCESS_LEVEL_LABELS[m.accessLevel]})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Senha Inicial
                      </label>
                      {newMemberUseDefaultPass ? (
                        <div className="h-9 px-3 flex items-center justify-between text-xs bg-white border border-slate-300 rounded-lg text-slate-600">
                          <span>Senha inicial padrão do Ponto Focal</span>
                          <button
                            type="button"
                            onClick={() => setNewMemberUseDefaultPass(false)}
                            className="text-[#0F2B5B] font-semibold hover:underline ml-2"
                          >
                            Personalizar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            required
                            minLength={4}
                            value={newMemberPassword}
                            onChange={(e) =>
                              setNewMemberPassword(e.target.value)
                            }
                            placeholder="Mínimo 4 caracteres"
                            className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setNewMemberUseDefaultPass(true);
                              setNewMemberPassword('');
                            }}
                            className="h-9 px-2.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                          >
                            Padrão
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {newMemberAccessLevel === 'padrao' && (
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newMemberMasterView}
                            onChange={(e) =>
                              setNewMemberMasterView(e.target.checked)
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F2B5B]"
                          />
                          <span>Ativar Visualização Master</span>
                        </label>
                      )}
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newMemberRequireSetup}
                          onChange={(e) =>
                            setNewMemberRequireSetup(e.target.checked)
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F2B5B]"
                        />
                        <span>Pedir cadastro de senha pessoal no 1º acesso</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setAddMemberOpen(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={memberSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] disabled:opacity-60"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {memberSaving ? 'Salvando...' : 'Salvar Membro'}
                    </button>
                  </div>
                </form>
              )}

              {/* Faixa de Filtro Rápido para localizar usuário no mesmo quadrante */}
              <div className="px-5 sm:px-6 py-3 bg-slate-50/50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filtrar por nome ou e-mail para verificar cadastro..."
                    className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                  />
                  {userSearch && (
                    <button
                      type="button"
                      onClick={() => setUserSearch('')}
                      aria-label="Limpar filtro"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  {shouldShowUsersTable ? (
                    <>
                      <span className="font-mono tabular-nums text-slate-500">
                        {displayedUsers.length}{' '}
                        {displayedUsers.length === 1
                          ? 'usuário exibido'
                          : 'usuários exibidos'}
                      </span>
                      {selectedGroupObj && (
                        <button
                          type="button"
                          onClick={() => setSelectedGroupId(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Minimizar grupo</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span>
                      Digite um nome/e-mail acima ou expanda os grupos abaixo.
                    </span>
                  )}
                </div>
              </div>

              {/* Estado inicial limpo: Grupos abaixo iniciam minimizados */}
              {!shouldShowUsersTable ? (
                <div className="divide-y divide-slate-200">
                  <button
                    type="button"
                    onClick={() => setGroupsPanelExpanded((prev) => !prev)}
                    className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-slate-100 text-[#0F2B5B] shrink-0">
                        <Users className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            Grupos ({groups.length})
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500">
                            {users.length}{' '}
                            {users.length === 1 ? 'membro' : 'membros'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {groupsPanelExpanded
                            ? 'Clique em um grupo para visualizar ou gerenciar seus membros.'
                            : 'Grupos minimizados. Clique aqui para expandir e escolher um grupo.'}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg shrink-0">
                      {groupsPanelExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Minimizar</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>Expandir</span>
                        </>
                      )}
                    </span>
                  </button>

                  {groupsPanelExpanded && (
                    <>
                      {directoryLoading ? (
                        <div className="px-6 py-10 text-center text-xs text-slate-500">
                          Carregando grupos e hierarquias...
                        </div>
                      ) : groups.length === 0 ? (
                        <div className="px-6 py-10 text-center space-y-2">
                          <p className="text-sm font-semibold text-slate-800">
                            Nenhum grupo cadastrado ainda
                          </p>
                          <p className="text-xs text-slate-500">
                            Clique em Novo Grupo para iniciar a estrutura de acessos.
                          </p>
                        </div>
                      ) : (
                        groups.map((group) => {
                          const stats = groupStats.get(group.id) || {
                            total: 0,
                            chefes: [],
                            masters: [],
                            standards: [],
                          };
                          return (
                            <button
                              key={group.id}
                              type="button"
                              onClick={() => handleSelectGroupBranch(group.id)}
                              className="w-full px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors group"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="mt-0.5 p-2 rounded-lg bg-slate-100 text-[#0F2B5B] group-hover:bg-[#0F2B5B] group-hover:text-white transition-colors shrink-0">
                                  <Folder className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-slate-900">
                                      {group.name}
                                    </span>
                                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                                      {stats.total}{' '}
                                      {stats.total === 1 ? 'membro' : 'membros'}
                                    </span>
                                  </div>
                                  {group.description && (
                                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                                      {group.description}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] text-slate-600">
                                    <span className="inline-flex items-center gap-1">
                                      <Crown className="h-3 w-3 text-[#0F2B5B]" />
                                      <span>
                                        Chefe:{' '}
                                        {stats.chefes.length > 0
                                          ? stats.chefes
                                              .map((c) => c.name)
                                              .join(', ')
                                          : 'Não definido'}
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <Shield className="h-3 w-3 text-emerald-700" />
                                      <span>
                                        ADM Master: {stats.masters.length}
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <User className="h-3 w-3 text-slate-500" />
                                      <span>
                                        Padrão: {stats.standards.length}
                                      </span>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2B5B] shrink-0">
                                <span>Abrir grupo</span>
                                <ChevronRight className="h-4 w-4" />
                              </span>
                            </button>
                          );
                        })
                      )}
                    </>
                  )}
                </div>
              ) : (
                /* Visualização focada: apenas o grupo selecionado ou resultado da busca */
                <div>
                  {/* Barra destacada do Grupo selecionado com ação clara de minimizar */}
                  {selectedGroupObj && (
                    <>
                      <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedGroupId(null)}
                          className="inline-flex items-center gap-2.5 text-left group min-w-0"
                          title="Clique para minimizar este grupo"
                        >
                          <span className="p-1.5 rounded-lg bg-[#0F2B5B] text-white shrink-0">
                            <FolderOpen className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900 group-hover:text-[#0F2B5B] truncate">
                              {selectedGroupObj.name}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedGroupId(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Minimizar grupo</span>
                        </button>
                      </div>

                      {/* Faixa de Hierarquia & Ações do Grupo selecionado */}
                      <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 border-b border-slate-200/80 grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F2B5B]">
                            <Crown className="h-3.5 w-3.5" />
                            <span>Chefe(s)</span>
                          </div>
                          <p className="text-xs text-slate-800 font-medium">
                            {selectedGroupHierarchy.chefes.length > 0
                              ? selectedGroupHierarchy.chefes
                                  .map((c) => c.name)
                                  .join(', ')
                              : 'Nenhum chefe definido'}
                          </p>
                        </div>

                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                            <Shield className="h-3.5 w-3.5" />
                            <span>ADM · Apoio Master</span>
                          </div>
                          <p className="text-xs text-slate-800 font-medium">
                            {selectedGroupHierarchy.masters.length > 0
                              ? selectedGroupHierarchy.masters
                                  .map((m) => m.name)
                                  .join(', ')
                              : 'Nenhum apoio master ativo'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              <User className="h-3.5 w-3.5" />
                              <span>Usuários Padrão</span>
                            </div>
                            <p className="text-xs text-slate-700">
                              {selectedGroupHierarchy.standards.length}{' '}
                              {selectedGroupHierarchy.standards.length === 1
                                ? 'membro (visão individual)'
                                : 'membros (visão individual)'}
                            </p>
                          </div>

                          <AccessSwitch
                            checked={selectedGroupObj.accessEnabled}
                            label="Acesso do grupo"
                            description="Controla se todos os usuários do grupo podem entrar no portal."
                            disabled={savingAccessId === 'group:' + selectedGroupObj.id}
                            pending={savingAccessId === 'group:' + selectedGroupObj.id}
                            onChange={() => void handleToggleGroupAccess(selectedGroupObj)}
                          />
                          <div className="flex items-center gap-1 shrink-0">
                          {editingGroupId === selectedGroupObj.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingGroupName}
                                onChange={(e) =>
                                  setEditingGroupName(e.target.value)
                                }
                                className="h-7 w-32 px-2 text-xs bg-white border border-slate-300 rounded"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRenameGroup(selectedGroupObj.id)
                                }
                                className="h-7 px-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded"
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingGroupId(null)}
                                className="h-7 px-1.5 text-xs text-slate-600 hover:text-slate-900"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGroupId(selectedGroupObj.id);
                                  setEditingGroupName(selectedGroupObj.name);
                                }}
                                title="Renomear grupo"
                                className="p-1.5 text-slate-500 hover:text-[#0F2B5B] hover:bg-white rounded-md border border-transparent hover:border-slate-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRemoveGroup(selectedGroupObj)
                                }
                                title="Excluir grupo vazio"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Tabela integrada dentro do mesmo quadrante */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#0F3470] text-white">
                          <th className="py-2.5 px-4 font-semibold">
                            Usuário / E-mail
                          </th>
                          <th className="py-2.5 px-3 font-semibold">Grupo</th>
                          <th className="py-2.5 px-3 font-semibold">
                            Tipo de Acesso
                          </th>
                          <th className="py-2.5 px-3 font-semibold">
                            Hierarquia & Master
                          </th>
                          <th className="py-2.5 px-3 font-semibold">
                            Senha & Reset
                          </th>
                          <th className="py-2.5 px-4 font-semibold text-right">
                            Ações
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {directoryLoading ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 text-center text-slate-500"
                            >
                              Carregando usuários cadastrados...
                            </td>
                          </tr>
                        ) : displayedUsers.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 px-6 text-center space-y-3"
                            >
                              <p className="text-slate-700 font-medium">
                                {isSearchActive
                                  ? `Nenhum usuário cadastrado encontrado para "${userSearch.trim()}".`
                                  : 'Nenhum membro cadastrado neste grupo.'}
                              </p>
                              <div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAddMemberWithPrefill(
                                      isSearchActive
                                        ? userSearch.trim()
                                        : undefined
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  {isSearchActive
                                    ? `Cadastrar "${userSearch.trim()}"`
                                    : 'Adicionar primeiro membro'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          displayedUsers.map((user, idx) => {
                            const isEditing = editingUserId === user.id;
                            const isRevealed = revealedPasswordIds.has(user.id);
                            const isDeleting = deletingUserId === user.id;
                            const isResetting = resettingUserId === user.id;
                            const groupSuperiors = users.filter(
                              (other) =>
                                other.id !== user.id &&
                                other.groupId ===
                                  (isEditing
                                    ? editUserGroupId
                                    : user.groupId) &&
                                (other.accessLevel === 'chefe' ||
                                  other.masterView)
                            );

                            return (
                              <React.Fragment key={user.id}>
                                <tr
                                  className={
                                    idx % 2 === 1
                                      ? 'bg-slate-50/70'
                                      : 'bg-white'
                                  }
                                >
                                  <td className="py-2.5 px-4 align-top">
                                    {isEditing ? (
                                      <div className="space-y-1.5">
                                        <input
                                          type="text"
                                          value={editUserName}
                                          onChange={(e) =>
                                            setEditUserName(e.target.value)
                                          }
                                          className="w-full h-7 px-2 text-xs bg-white border border-slate-300 rounded"
                                        />
                                        <input
                                          type="email"
                                          value={editUserEmail}
                                          onChange={(e) =>
                                            setEditUserEmail(e.target.value)
                                          }
                                          className="w-full h-7 px-2 text-xs font-mono bg-white border border-slate-300 rounded"
                                        />
                                      </div>
                                    ) : (
                                      <div>
                                        <div className="font-semibold text-slate-900">
                                          {user.name}
                                        </div>
                                        <div className="font-mono text-[11px] text-slate-500">
                                          {user.email}
                                        </div>
                                        {user.requiresPasswordSetup && (
                                          <span className="inline-block mt-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                                            1º acesso · aguardando nova senha
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 align-top">
                                    {isEditing ? (
                                      <select
                                        value={editUserGroupId}
                                        onChange={(e) =>
                                          setEditUserGroupId(e.target.value)
                                        }
                                        className="h-7 px-2 text-xs bg-white border border-slate-300 rounded"
                                      >
                                        {groups.map((g) => (
                                          <option key={g.id} value={g.id}>
                                            {g.name}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className="font-medium text-slate-800">
                                        {user.groupName}
                                      </span>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 align-top">
                                    {isEditing ? (
                                      <select
                                        value={editUserAccessLevel}
                                        onChange={(e) => {
                                          const val = e.target
                                            .value as PortalAccessLevel;
                                          setEditUserAccessLevel(val);
                                          if (
                                            val === 'chefe' ||
                                            val === 'apoio_master'
                                          ) {
                                            setEditUserMasterView(true);
                                          } else {
                                            setEditUserMasterView(false);
                                          }
                                        }}
                                        className="h-7 px-2 text-xs bg-white border border-slate-300 rounded"
                                      >
                                        <option value="chefe">Chefe</option>
                                        <option value="apoio_master">
                                          ADM (Apoio Master)
                                        </option>
                                        <option value="padrao">
                                          Usuário Padrão
                                        </option>
                                      </select>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                          user.accessLevel === 'chefe'
                                            ? 'bg-blue-50 text-[#0F2B5B] border-blue-200'
                                            : user.masterView
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : 'bg-slate-100 text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        {user.accessLevel === 'chefe' && (
                                          <Crown className="h-3 w-3" />
                                        )}
                                        {user.accessLevel !== 'chefe' &&
                                          user.masterView && (
                                            <Shield className="h-3 w-3" />
                                          )}
                                        <span>
                                          {ACCESS_LEVEL_LABELS[user.accessLevel]}
                                        </span>
                                      </span>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 align-top">
                                    {isEditing ? (
                                      <div className="space-y-1.5">
                                        {editUserAccessLevel !== 'chefe' ? (
                                          <select
                                            value={editUserManagerId}
                                            onChange={(e) =>
                                              setEditUserManagerId(
                                                e.target.value
                                              )
                                            }
                                            className="h-7 w-full px-2 text-xs bg-white border border-slate-300 rounded"
                                          >
                                            <option value="">
                                              Chefe automático do grupo
                                            </option>
                                            {groupSuperiors.map((sup) => (
                                              <option
                                                key={sup.id}
                                                value={sup.id}
                                              >
                                                Reporta a {sup.name}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <span className="text-[11px] text-slate-600">
                                            Lidera o grupo
                                          </span>
                                        )}
                                        {editUserAccessLevel === 'padrao' && (
                                          <label className="flex items-center gap-1.5 text-[11px] text-slate-700">
                                            <input
                                              type="checkbox"
                                              checked={editUserMasterView}
                                              onChange={(e) =>
                                                setEditUserMasterView(
                                                  e.target.checked
                                                )
                                              }
                                              className="h-3.5 w-3.5 rounded"
                                            />
                                            <span>Visualização Master</span>
                                          </label>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="space-y-1.5">
                                        <div className="text-[11px] text-slate-600">
                                          {user.accessLevel === 'chefe'
                                            ? 'Chefe do grupo · Vê tudo do time'
                                            : user.managerName
                                            ? `Reporta a ${user.managerName}`
                                            : 'Membro do grupo'}
                                        </div>
                                        {user.accessLevel !== 'chefe' && (
                                          <AccessSwitch
                                            checked={user.masterView}
                                            label="Visualização Master"
                                            description="Permite gerenciar as demandas de todo o grupo."
                                            disabled={savingAccessId === 'master:' + user.id}
                                            pending={savingAccessId === 'master:' + user.id}
                                            onChange={() => void handleToggleMasterView(user)}
                                          />
                                        )}
                                        
                                          <div className="flex flex-col items-start gap-1">                                             <AccessSwitch
                                            checked={user.accessEnabled}
                                            label="Acesso individual"
                                            description="Permite o login deste usuário; o grupo também precisa estar ativo."
                                            disabled={savingAccessId === 'user:' + user.id}
                                            pending={savingAccessId === 'user:' + user.id}
                                            onChange={() => void handleToggleUserAccess(user)}
                                          />                                             <span className="text-[11px] text-slate-600">                                               Acesso efetivo: {user.accessEnabled && user.groupAccessEnabled ? 'Sim' : 'Não'}                                             </span>                                           </div>
                                          
                                      </div>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 align-top">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[11px] text-slate-800">
                                        {isRevealed
                                          ? (user.usesDefaultInitialPassword
                                            ? 'Senha inicial padrão'
                                            : 'Senha cadastrada')
                                          : '••••••••'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleRevealPassword(user.id)
                                        }
                                        aria-label={
                                          isRevealed
                                            ? 'Ocultar status da senha'
                                            : 'Ver status da senha'
                                        }
                                        title={
                                          isRevealed
                                            ? 'Ocultar status da senha'
                                            : 'Revelar status da senha'
                                        }
                                        className="p-1 text-slate-400 hover:text-[#0F2B5B] rounded"
                                      >
                                        {isRevealed ? (
                                          <EyeOff className="h-3.5 w-3.5" />
                                        ) : (
                                          <Eye className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isResetting}
                                        onClick={() =>
                                          void handleQuickResetUserPassword(
                                            user
                                          )
                                        }
                                        title="Voltar para a senha padrão e exigir cadastro de nova senha no próximo login"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                                      >
                                        <RotateCcw className="h-3 w-3" />
                                        {isResetting
                                          ? 'Resetando...'
                                          : 'Resetar senha'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openUserPasswordModal(user)
                                        }
                                        className="text-[11px] font-semibold text-[#0F2B5B] hover:underline"
                                      >
                                        Mudar
                                      </button>
                                    </div>
                                  </td>

                                  <td className="py-2.5 px-4 align-top text-right whitespace-nowrap">
                                    {isEditing ? (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleSaveEditUser(user.id)
                                          }
                                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F2B5B] rounded hover:bg-[#173B7A]"
                                        >
                                          Salvar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingUserId(null)}
                                          className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => startEditUser(user)}
                                          title="Editar membro e hierarquia"
                                          className="p-1.5 text-slate-500 hover:text-[#0F2B5B] hover:bg-slate-100 rounded-md"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeletingUserId(
                                              isDeleting ? null : user.id
                                            )
                                          }
                                          title="Remover membro"
                                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>

                                {isDeleting && (
                                  <tr className="bg-red-50/70">
                                    <td colSpan={6} className="px-5 py-3">
                                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                                        <div className="flex items-center gap-2 text-red-900">
                                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                                          <span>
                                            Confirmar remoção de{' '}
                                            <strong>{user.name}</strong> (
                                            {user.email})?
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setDeletingUserId(null)
                                            }
                                            className="px-3 py-1 font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                                          >
                                            Cancelar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleConfirmDeleteUser(user)
                                            }
                                            className="px-3 py-1 font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
                                          >
                                            Remover Membro
                                          </button>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEÇÃO 2: CONFIGURAR DESENVOLVEDORES */}
          {subTab === 'developers' && (
            <div>
              {addDevOpen && (
                <form
                  onSubmit={handleAddDevSubmit}
                  className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-200 space-y-3 animate-panel-fade"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Adicionar Novo Desenvolvedor
                    </span>
                    <button
                      type="button"
                      onClick={() => setAddDevOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nome Completo *
                      </label>
                      <input
                        type="text"
                        value={newDevName}
                        onChange={(e) => {
                          setNewDevName(e.target.value);
                          if (devError) setDevError('');
                        }}
                        placeholder="Ex: Lucas Almeida"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Cargo / Função
                      </label>
                      <input
                        type="text"
                        value={newDevRole}
                        onChange={(e) => setNewDevRole(e.target.value)}
                        placeholder="Desenvolvedor BI"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        E-mail Corporativo
                      </label>
                      <input
                        type="email"
                        value={newDevEmail}
                        onChange={(e) => setNewDevEmail(e.target.value)}
                        placeholder="lucas.almeida@empresa.com"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                      />
                    </div>
                  </div>

                  {devError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                      {devError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddDevOpen(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Salvar Desenvolvedor
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-200">
                {developers.map((dev) => {
                  const linkedCount = demandCountByDev.get(dev.id) || 0;
                  const isConfirming = deletingDevId === dev.id;
                  const otherDevs = developers.filter((d) => d.id !== dev.id);

                  return (
                    <div
                      key={dev.id}
                      className="px-5 sm:px-6 py-4 space-y-3 bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            {dev.name}
                          </div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{dev.role}</span>
                            <span>·</span>
                            <span className="font-mono">{dev.email}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {linkedCount}{' '}
                              {linkedCount === 1 ? 'demanda' : 'demandas'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={developers.length <= 1}
                          onClick={() => handleStartDeleteDev(dev.id)}
                          title={
                            developers.length <= 1
                              ? 'Mantenha ao menos 1 desenvolvedor cadastrado'
                              : `Excluir ${dev.name} permanentemente`
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir Permanentemente
                        </button>
                      </div>

                      {isConfirming && (
                        <div className="bg-red-50/70 border border-red-200 rounded-lg p-3.5 space-y-3">
                          <div className="flex items-start gap-2 text-xs text-red-900">
                            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">
                                Confirmar exclusão permanente de {dev.name}?
                              </p>
                              <p className="text-red-800 mt-0.5">
                                Esta ação remove o desenvolvedor definitivamente do portal.
                              </p>
                            </div>
                          </div>

                          {linkedCount > 0 && (
                            <div>
                              <label className="block text-[11px] font-semibold text-red-900 mb-1">
                                O que fazer com as {linkedCount}{' '}
                                {linkedCount === 1 ? 'demanda' : 'demandas'} de{' '}
                                {dev.name}?
                              </label>
                              <select
                                value={reassignTargetId}
                                onChange={(e) =>
                                  setReassignTargetId(e.target.value)
                                }
                                className="w-full px-3 py-2 text-xs bg-white border border-red-300 rounded-lg focus:outline-none focus:border-red-600"
                              >
                                {otherDevs.map((other) => (
                                  <option key={other.id} value={other.id}>
                                    Transferir para {other.name}
                                  </option>
                                ))}
                                <option value="__DELETE_DEMANDS__">
                                  Excluir essas demandas junto com o desenvolvedor
                                </option>
                              </select>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDeletingDevId(null)}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteDev(dev)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700"
                            >
                              Confirmar Exclusão Permanente
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SEÇÃO 3: SENHAS GERAIS DO PORTAL */}
          {subTab === 'passwords' && (
            <div className="divide-y divide-slate-200">
              {ROLE_PASSWORD_PROFILES.map((profile) => {
                const draft = passwordDrafts[profile.role];
                const errorMsg = passwordErrors[profile.role];
                const isSaving = savingRole === profile.role;

                return (
                  <form
                    key={profile.role}
                    onSubmit={(e) => handleSaveRolePassword(e, profile)}
                    className="px-5 sm:px-6 py-5 space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="min-w-0 lg:max-w-sm">
                        <h3 className="text-sm font-bold text-slate-900">
                          {profile.label}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {profile.scope}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 flex-1 lg:justify-end">
                        <div className="w-full sm:w-48">
                          <label
                            htmlFor={`pwd-next-${profile.role}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Nova senha
                          </label>
                          <div className="relative">
                            <input
                              id={`pwd-next-${profile.role}`}
                              type={draft.visible ? 'text' : 'password'}
                              autoComplete="new-password"
                              maxLength={128}
                              value={draft.next}
                              onChange={(e) =>
                                handlePasswordInputChange(
                                  profile.role,
                                  'next',
                                  e.target.value
                                )
                              }
                              placeholder="Mín. 4 caracteres"
                              className="h-9 w-full pl-3 pr-8 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleTogglePasswordVisible(profile.role)
                              }
                              aria-label={
                                draft.visible ? 'Ocultar senha' : 'Mostrar senha'
                              }
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            >
                              {draft.visible ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="w-full sm:w-48">
                          <label
                            htmlFor={`pwd-confirm-${profile.role}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Confirmar senha
                          </label>
                          <input
                            id={`pwd-confirm-${profile.role}`}
                            type={draft.visible ? 'text' : 'password'}
                            autoComplete="new-password"
                            maxLength={128}
                            value={draft.confirm}
                            onChange={(e) =>
                              handlePasswordInputChange(
                                profile.role,
                                'confirm',
                                e.target.value
                              )
                            }
                            placeholder="Repita a nova senha"
                            className="h-9 w-full px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={
                            isSaving ||
                            !draft.next.trim() ||
                            !draft.confirm.trim()
                          }
                          className="h-9 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {isSaving ? 'Salvando...' : 'Atualizar Senha'}
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <p
                        role="alert"
                        className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                      >
                        {errorMsg}
                      </p>
                    )}
                  </form>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Modal Privilegiado para Mudar ou Resetar Senha de um Usuário */}
      {passwordModalUser && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setPasswordModalUser(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-user-password-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F2B5B]">
                  Alterar Senha de Usuário
                </p>
                <h2
                  id="modal-user-password-title"
                  className="text-lg font-bold text-slate-900 mt-0.5"
                >
                  {passwordModalUser.name}
                </h2>
                <p className="text-xs font-mono text-slate-500">
                  {passwordModalUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUserPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nova senha *
                </label>
                <div className="relative">
                  <input
                    type={userPasswordVisible ? 'text' : 'password'}
                    autoFocus
                    required
                    minLength={4}
                    value={userNextPassword}
                    onChange={(e) => setUserNextPassword(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full h-9 pl-3 pr-9 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                  />
                  <button
                    type="button"
                    onClick={() => setUserPasswordVisible((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {userPasswordVisible ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmar nova senha *
                </label>
                <input
                  type={userPasswordVisible ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={userNextPasswordConfirm}
                  onChange={(e) => setUserNextPasswordConfirm(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={userForceSetupOnNext}
                  onChange={(e) => setUserForceSetupOnNext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300"
                />
                <span>
                  Exigir que o usuário cadastre uma senha pessoal no próximo login
                </span>
              </label>

              {userPasswordError && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                >
                  {userPasswordError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => void handleResetUserToInitialFromModal()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg"
                >
                  <RotateCcw className="h-3 w-3" />
                  Resetar p/ senha padrão
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPasswordModalUser(null)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
                  >
                    Salvar Senha
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

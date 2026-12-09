export type PortalTab =
  | 'cadastrar'
  | 'visualizacao'
  | 'gestao'
  | 'desenvolvedor'
  | 'logs'
  | 'configuracoes';

export type UserAccessRole = 'gestor' | 'desenvolvedor';

export type ThemeMode = 'light' | 'dark';

export type ThemeId =
  | 'claro-gelo'
  | 'claro-marfim'
  | 'claro-azulado'
  | 'escuro-grafite'
  | 'escuro-noite'
  | 'escuro-carbono';

export type DemandKind = 'Novo' | 'Melhoria' | 'Manutenção';

export type DemandStatus =
  accessEnabled: boolean;
  | 'Não Iniciado'
  | 'Em Desenvolvimento'
  | 'Pausado'
  | 'Bloqueado TI'
  | 'Bloqueado ADM'
  | 'Em Validação'
  | 'Concluído'
  | 'Cancelado';

export type DeveloperId = string;

export interface Developer {
  id: DeveloperId;
  name: string;
  shortName: string;
  hierarchyOrder: number;
  role: string;
  email: string;
}

export interface BusinessArea {
  id: string;
  name: string;
  defaultDeveloperId?: DeveloperId;
}

export interface PanelCatalogItem {
  title: string;
  category: string;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  sizeBytes: number;
  type: string;
  categoryTag?: 'Racional / Memória de Cálculo' | 'Evidência / Esboço';
}

export interface NewIndicatorFormDetails {
  fontesSelecionadas: string[];
  fontesTabelasBricks: string;
  regrasCalculoMetricas: string;
  necessitaAbaDownload: 'Sim' | 'Não';
  visoesSelecionadas?: string[];
  visoesAberturasGraficos?: string;
  filtrosNecessarios: string;
  possuiModeloExemplo: 'Sim' | 'Não';
  modeloLinkOuNome: string;
  modeloWorkspace: string;
  modeloDonoContato: string;
  oQueSeraReaproveitado: string;
}

export interface ImprovementMaintenanceFormDetails {
  subtipo: 'Melhoria' | 'Manutenção';
  descricaoDetalhada: string;
}

export interface DemandItem {
  id: string;
  activityId: number;
  protocolo: string;
  tipo: DemandKind;
  motivoCorrecao: string;
  motivoCorrecaoDetalhe?: string;
  solicitante: string;
  solicitanteEmail: string;
  createdByEmail?: string;
  createdByName?: string;
  pontoFocal: string;
  gestorAprovador: string;
  areaId: string;
  areaNome: string;
  responsavelId: DeveloperId;
  responsavelNome: string;
  categoria: string;
  titulo: string;
  isExistingPanel: boolean;
  prioridade: number; // 0 = P0 (somente Manutenção/Correção), 1 = P1, 2 = P2...
  diasPrevistos: number;
  dataCriacao: string; // DD/MM/YYYY
  createdAtIso: string;
  dataAlteracaoStatus?: string; // DD/MM/YY HH:mm
  statusUpdatedAtIso?: string;
  dataConclusao: string; // DD/MM/YYYY or ''
  status: DemandStatus;
  tempoDecorrido: string;
  possuiForms: boolean;
  anexos: AttachmentMeta[];
  novoIndicadorDetails?: NewIndicatorFormDetails;
  melhoriaManutencaoDetails?: ImprovementMaintenanceFormDetails;
}

export interface DemandLogEntry {
  id: string;
  activityId: number;
  logId: number;
  acao: string;
  status: DemandStatus;
  data: string; // DD/MM/YYYY HH:mm:ss
  timestampIso: string;
  categoria: string;
  tipo: DemandKind;
  titulo: string;
  pontoFocal: string;
  detalhes: string;
  observacoes: string;
  motivo?: string; motivoCorrecao?: string;
  diasPrevistos: number;
  prioridade: string; // P0, P1, P2...
  responsavelId: DeveloperId;
  responsavelNome: string;
  dataInicial?: string;
  dataCriacao?: string;
  wasValid?: number;
  dezDias?: string;
  wasBlock?: number;
  dataRef?: string;
  activityIdTxt?: string;
  maxLogId?: number;
  statusAtual?: DemandStatus;
  statusGrupo?: string;
  ordemPrioridade?: number;
  dataConclusaoRef?: string;
  dataConclusao?: string;
  possuiForms?: string;
}

export type PriorityApprovalStatus = 'Pendente' | 'Aprovado' | 'Rejeitado';

export interface PriorityAdjustmentItem {
  demandId: string;
  activityId: number;
  demandProtocolo: string;
  demandTitulo: string;
  pontoFocal: string;
  categoria: string;
  tipo: DemandKind;
  gestorAprovadorDesignado: string;
  prioridadeAtual: number;
  prioridadeSolicitada: number;
  statusAtual?: DemandStatus;
  statusSolicitado?: DemandStatus;
}

export interface PriorityChangeRequest {
  id: string;
  responsavelId: DeveloperId;
  responsavelNome: string;
  solicitadoPor: string;
  createdByEmail?: string;
  justificativa: string;
  printName: string;
  printDataUrl: string;
  status: PriorityApprovalStatus;
  criadoEm: string;
  avaliadoEm?: string;
  observacaoDev?: string;
  items: PriorityAdjustmentItem[];
}

export type PortalAccessLevel = 'chefe' | 'apoio_master' | 'padrao';

export interface PortalUserGroup {
  accessEnabled: boolean;
  
  id: string;
  name: string;
  description?: string;
  createdAtIso: string;
}

export interface PortalUserSummary {
  accessEnabled: boolean;
  groupAccessEnabled: boolean;
  id: string;
  email: string;
  name: string;
  groupId: string;
  groupName: string;
  accessLevel: PortalAccessLevel;
  masterView: boolean;
  managerId?: string;
  managerName?: string;
  requiresPasswordSetup: boolean;
  createdAtIso: string;
}

export interface PortalAdminUserRecord extends PortalUserSummary {
  currentPasswordDisplay: string;
  usesDefaultInitialPassword: boolean;
}

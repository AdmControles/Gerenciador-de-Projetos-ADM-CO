import React, {useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderGit2,
  Info,
  Layers,
  Paperclip,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import {PANEL_CATEGORIES, findCatalogPanel} from '../data/panelCatalog';
import {CreateDemandPayload, formatPriorityCode} from '../services/demandsService';
import {
  AttachmentMeta,
  BusinessArea,
  DemandItem,
  DemandKind,
  Developer,
  DeveloperId,
  PanelCatalogItem,
  PortalUserSummary,
} from '../types/portal';
import {PanelTitleCombobox} from './PanelTitleCombobox';

interface RequestFormViewProps {
  developers: Developer[];
  areas: BusinessArea[];
  currentUser?: PortalUserSummary | null;
  onSubmitDemand: (payload: CreateDemandPayload) => {
    created: DemandItem;
    initialLogId: number;
  };
  onNavigateToRequests: () => void;
}

type FormCategoryTab = 'Novo' | 'MelhoriaManutencao';
type WizardStep = 1 | 2 | 3 | 4;
type SpecSectionId =
  | 'origem'
  | 'regras'
  | 'filtros'
  | 'modelo'
  | 'reaproveitamento';

const STEPS: Array<{step: WizardStep; title: string}> = [
  {step: 1, title: 'Solicitante e Responsáveis'},
  {step: 2, title: 'Painel e Categoria'},
  {step: 3, title: 'Especificação'},
  {step: 4, title: 'Anexos e Envio'},
];

const SPEC_SECTION_ORDER: SpecSectionId[] = [
  'origem',
  'regras',
  'filtros',
  'modelo',
  'reaproveitamento',
];

export const RequestFormView: React.FC<RequestFormViewProps> = ({
  developers,
  areas,
  currentUser,
  onSubmitDemand,
  onNavigateToRequests,
}) => {
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WizardStep>(1);

  const [formTab, setFormTab] = useState<FormCategoryTab>('Novo');
  const [subtipoMelhoria, setSubtipoMelhoria] = useState<'Melhoria' | 'Manutenção'>('Melhoria');

  // Etapa Solicitante e Responsáveis
  const [solicitante, setSolicitante] = useState(() => currentUser?.name || '');
  const [solicitanteEmail, setSolicitanteEmail] = useState(
    () => currentUser?.email || ''
  );
  const [areaId, setAreaId] = useState(areas[0]?.id || '');
  const [pontoFocal, setPontoFocal] = useState('');
  const [gestorAprovador, setGestorAprovador] = useState('');
  const [responsavelId, setResponsavelId] = useState<DeveloperId | ''>('');

  // Etapa Painel e Categoria
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [isExistingPanel, setIsExistingPanel] = useState(false);

  // Etapa Especificação (Novo Indicador) — acordeão progressivo
  const [expandedSpecSections, setExpandedSpecSections] = useState<
    SpecSectionId[]
  >(['origem']);
  const [fontesTabelasBricks, setFontesTabelasBricks] = useState('');
  const [regrasCalculoMetricas, setRegrasCalculoMetricas] = useState('');
  const [necessitaAbaDownload, setNecessitaAbaDownload] = useState<'Sim' | 'Não' | ''>('');
  const [filtrosNecessarios, setFiltrosNecessarios] = useState('');
  const [possuiModeloExemplo, setPossuiModeloExemplo] = useState<'Sim' | 'Não' | ''>('');
  const [modeloLinkOuNome, setModeloLinkOuNome] = useState('');
  const [modeloWorkspace, setModeloWorkspace] = useState('');
  const [modeloDonoContato, setModeloDonoContato] = useState('');
  const [oQueSeraReaproveitado, setOQueSeraReaproveitado] = useState('');

  // Etapa Especificação (Melhoria ou Manutenção)
  const [motivoResumo, setMotivoResumo] = useState('');
  const [descricaoDetalhada, setDescricaoDetalhada] = useState('');

  // Etapa Anexos
  const [anexos, setAnexos] = useState<AttachmentMeta[]>([]);

  // Validação visual de campos obrigatórios
  const [missingFields, setMissingFields] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState('');
  const [createdProtocol, setCreatedProtocol] = useState<{
    activityId: number;
    initialLogId: number;
    protocolo: string;
    devName: string;
    prioridade: number;
    titulo: string;
  } | null>(null);

  const clearMissing = (field: string) => {
    setMissingFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const hasError = (field: string) => missingFields.has(field);

  const fieldRingClass = (field: string) =>
    hasError(field)
      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/30 focus:border-red-600 focus:ring-red-200'
      : 'border-slate-300 bg-white focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]';

  const handlePanelChange = (
    nextTitle: string,
    matched: PanelCatalogItem | undefined
  ) => {
    setTitulo(nextTitle);
    clearMissing('titulo');
    const catalogMatch = matched || findCatalogPanel(nextTitle);
    if (catalogMatch) {
      setIsExistingPanel(true);
      setCategoria(catalogMatch.category || '');
      clearMissing('categoria');
    } else {
      setIsExistingPanel(false);
    }
  };

  const toggleSpecSection = (section: SpecSectionId) => {
    setExpandedSpecSections((prev) =>
      prev.includes(section)
        ? prev.filter((s) => s !== section)
        : [...prev, section]
    );
  };

  const isSectionComplete = (section: SpecSectionId): boolean => {
    switch (section) {
      case 'origem':
        return Boolean(fontesTabelasBricks.trim());
      case 'regras':
        return Boolean(regrasCalculoMetricas.trim());
      case 'filtros':
        return Boolean(filtrosNecessarios.trim() && necessitaAbaDownload);
      case 'modelo':
        if (!possuiModeloExemplo) return false;
        if (possuiModeloExemplo === 'Não') return true;
        return Boolean(
          modeloLinkOuNome.trim() &&
            modeloWorkspace.trim() &&
            modeloDonoContato.trim()
        );
      case 'reaproveitamento':
        if (possuiModeloExemplo === 'Não') return true;
        return Boolean(oQueSeraReaproveitado.trim());
    }
  };

  // Quando o usuário termina de preencher uma seção, expande automaticamente a próxima (sem botão manual)
  const autoAdvanceAccordionIfComplete = (
    section: SpecSectionId,
    completedNow: boolean
  ) => {
    if (!completedNow) return;
    const idx = SPEC_SECTION_ORDER.indexOf(section);
    const nextSection = SPEC_SECTION_ORDER[idx + 1];
    if (nextSection && !expandedSpecSections.includes(nextSection)) {
      setExpandedSpecSections([nextSection]);
    }
  };

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    categoryTag: 'Racional / Memória de Cálculo' | 'Evidência / Esboço'
  ) => {
    const files = e.target.files;
    if (!files) return;
    const maxFiles = 6;
    const nextList: AttachmentMeta[] = [...anexos];

    for (let i = 0; i < files.length; i++) {
      if (nextList.length >= maxFiles) break;
      const file = files[i];
      nextList.push({
        id: `att-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name,
        sizeBytes: file.size,
        type: file.type || 'application/octet-stream',
        categoryTag,
      });
    }
    setAnexos(nextList);
    e.target.value = '';
  };

  const removeAttachment = (id: string) => {
    setAnexos((prev) => prev.filter((a) => a.id !== id));
  };

  const validateStep = (
    step: WizardStep
  ): {error: string | null; missing: Set<string>; sectionsToOpen: SpecSectionId[]} => {
    const missing = new Set<string>();
    const sectionsToOpen: SpecSectionId[] = [];

    if (step === 1) {
      if (!solicitante.trim() || solicitante.trim().split(/\s+/).length < 2) {
        missing.add('solicitante');
      }
      if (!areaId) missing.add('areaId');
      if (!pontoFocal.trim()) missing.add('pontoFocal');
      if (
        !gestorAprovador.trim() ||
        gestorAprovador.trim().split(/\s+/).length < 2
      ) {
        missing.add('gestorAprovador');
      }
      if (!responsavelId) missing.add('responsavelId');

      if (missing.size > 0) {
        return {
          error:
            'Sinalizamos em vermelho os campos obrigatórios pendentes de preenchimento.',
          missing,
          sectionsToOpen,
        };
      }
      return {error: null, missing, sectionsToOpen};
    }

    if (step === 2) {
      if (!titulo.trim()) missing.add('titulo');
      if (!categoria.trim()) missing.add('categoria');

      if (missing.size > 0) {
        return {
          error:
            'Informe ou selecione o título e a categoria do painel antes de avançar.',
          missing,
          sectionsToOpen,
        };
      }
      return {error: null, missing, sectionsToOpen};
    }

    if (step === 3) {
      if (formTab === 'Novo') {
        if (!fontesTabelasBricks.trim()) {
          missing.add('fontesTabelasBricks');
          sectionsToOpen.push('origem');
        }
        if (!regrasCalculoMetricas.trim()) {
          missing.add('regrasCalculoMetricas');
          sectionsToOpen.push('regras');
        }
        if (!filtrosNecessarios.trim()) {
          missing.add('filtrosNecessarios');
          if (!sectionsToOpen.includes('filtros')) sectionsToOpen.push('filtros');
        }
        if (!necessitaAbaDownload) {
          missing.add('necessitaAbaDownload');
          if (!sectionsToOpen.includes('filtros')) sectionsToOpen.push('filtros');
        }
        if (!possuiModeloExemplo) {
          missing.add('possuiModeloExemplo');
          sectionsToOpen.push('modelo');
        } else if (possuiModeloExemplo === 'Sim') {
          if (!modeloLinkOuNome.trim()) {
            missing.add('modeloLinkOuNome');
            if (!sectionsToOpen.includes('modelo')) sectionsToOpen.push('modelo');
          }
          if (!modeloWorkspace.trim()) {
            missing.add('modeloWorkspace');
            if (!sectionsToOpen.includes('modelo')) sectionsToOpen.push('modelo');
          }
          if (!modeloDonoContato.trim()) {
            missing.add('modeloDonoContato');
            if (!sectionsToOpen.includes('modelo')) sectionsToOpen.push('modelo');
          }
          if (!oQueSeraReaproveitado.trim()) {
            missing.add('oQueSeraReaproveitado');
            sectionsToOpen.push('reaproveitamento');
          }
        }

        if (missing.size > 0) {
          return {
            error:
              'Preencha os campos obrigatórios de especificação do Novo Indicador sinalizados em vermelho.',
            missing,
            sectionsToOpen,
          };
        }
      } else {
        if (!descricaoDetalhada.trim()) {
          missing.add('descricaoDetalhada');
          return {
            error:
              'Descreva de forma detalhada a sua solicitação de melhoria ou manutenção.',
            missing,
            sectionsToOpen,
          };
        }
      }
      return {error: null, missing, sectionsToOpen};
    }

    return {error: null, missing, sectionsToOpen};
  };

  const handleNextStep = () => {
    setErrorMessage('');
    const result = validateStep(currentStep);
    if (result.error) {
      setMissingFields(result.missing);
      if (result.sectionsToOpen.length > 0) {
        setExpandedSpecSections(result.sectionsToOpen);
      }
      setErrorMessage(result.error);
      return;
    }
    setMissingFields(new Set());
    const nextStep = Math.min(4, currentStep + 1) as WizardStep;
    setCurrentStep(nextStep);
    if (nextStep > maxUnlockedStep) {
      setMaxUnlockedStep(nextStep);
    }
  };

  const handlePrevStep = () => {
    setErrorMessage('');
    setMissingFields(new Set());
    setCurrentStep((prev) => Math.max(1, prev - 1) as WizardStep);
  };

  const handleStepClick = (targetStep: WizardStep) => {
    if (targetStep <= maxUnlockedStep) {
      setErrorMessage('');
      setMissingFields(new Set());
      setCurrentStep(targetStep);
    }
  };

  const resetForm = () => {
    setCurrentStep(1);
    setMaxUnlockedStep(1);
    setSolicitante(currentUser?.name || '');
    setSolicitanteEmail(currentUser?.email || '');
    setPontoFocal('');
    setGestorAprovador('');
    setResponsavelId('');
    setTitulo('');
    setCategoria('');
    setIsExistingPanel(false);
    setExpandedSpecSections(['origem']);
    setFontesTabelasBricks('');
    setRegrasCalculoMetricas('');
    setNecessitaAbaDownload('');
    setFiltrosNecessarios('');
    setPossuiModeloExemplo('');
    setModeloLinkOuNome('');
    setModeloWorkspace('');
    setModeloDonoContato('');
    setOQueSeraReaproveitado('');
    setMotivoResumo('');
    setDescricaoDetalhada('');
    setAnexos([]);
    setMissingFields(new Set());
    setErrorMessage('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setCreatedProtocol(null);

    for (const s of [1, 2, 3] as WizardStep[]) {
      const result = validateStep(s);
      if (result.error) {
        setCurrentStep(s);
        setMissingFields(result.missing);
        if (result.sectionsToOpen.length > 0) {
          setExpandedSpecSections(result.sectionsToOpen);
        }
        setErrorMessage(result.error);
        return;
      }
    }

    if (!responsavelId) return;

    if (formTab === 'Novo') {
      const {created, initialLogId} = onSubmitDemand({
        tipo: 'Novo',
        motivoCorrecao: '-',
        solicitante,
        solicitanteEmail,
        createdByEmail: currentUser?.email || solicitanteEmail,
        createdByName: currentUser?.name || solicitante,
        pontoFocal: pontoFocal.trim(),
        gestorAprovador: gestorAprovador.trim(),
        areaId,
        responsavelId,
        categoria,
        titulo,
        isExistingPanel,
        anexos,
        novoIndicadorDetails: {
          fontesSelecionadas: [],
          fontesTabelasBricks,
          regrasCalculoMetricas,
          necessitaAbaDownload: necessitaAbaDownload as 'Sim' | 'Não',
          filtrosNecessarios,
          possuiModeloExemplo: possuiModeloExemplo as 'Sim' | 'Não',
          modeloLinkOuNome:
            possuiModeloExemplo === 'Sim' ? modeloLinkOuNome.trim() : '',
          modeloWorkspace:
            possuiModeloExemplo === 'Sim' ? modeloWorkspace.trim() : '',
          modeloDonoContato:
            possuiModeloExemplo === 'Sim' ? modeloDonoContato.trim() : '',
          oQueSeraReaproveitado:
            possuiModeloExemplo === 'Sim'
              ? oQueSeraReaproveitado.trim()
              : oQueSeraReaproveitado.trim() || 'Não se aplica (sem modelo prévio)',
        },
      });

      setCreatedProtocol({
        activityId: created.activityId,
        initialLogId,
        protocolo: created.protocolo,
        devName: created.responsavelNome,
        prioridade: created.prioridade,
        titulo: created.titulo,
      });
      resetForm();
      return;
    }

    const kind: DemandKind = subtipoMelhoria;
    const {created, initialLogId} = onSubmitDemand({
      tipo: kind,
      motivoCorrecao:
        motivoResumo.trim() || descricaoDetalhada.trim().slice(0, 120),
      solicitante,
      solicitanteEmail,
      createdByEmail: currentUser?.email || solicitanteEmail,
      createdByName: currentUser?.name || solicitante,
      pontoFocal: pontoFocal.trim(),
      gestorAprovador: gestorAprovador.trim(),
      areaId,
      responsavelId,
      categoria,
      titulo,
      isExistingPanel,
      anexos,
      melhoriaManutencaoDetails: {
        subtipo: subtipoMelhoria,
        descricaoDetalhada,
      },
    });

    setCreatedProtocol({
      activityId: created.activityId,
      initialLogId,
      protocolo: created.protocolo,
      devName: created.responsavelNome,
      prioridade: created.prioridade,
      titulo: created.titulo,
    });
    resetForm();
  };

  const racionalAnexos = anexos.filter(
    (a) => a.categoryTag === 'Racional / Memória de Cálculo'
  );
  const evidenciaAnexos = anexos.filter(
    (a) => a.categoryTag !== 'Racional / Memória de Cálculo'
  );

  const renderMissingHint = (field: string, customText?: string) =>
    hasError(field) ? (
      <p className="text-xs font-medium text-red-600 mt-1 flex items-center gap-1">
        <AlertCircle className="h-3 w-3 shrink-0" />
        <span>{customText || 'Campo obrigatório não preenchido.'}</span>
      </p>
    ) : null;

  return (
    <div className="w-full max-w-5xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm mb-4">
      {/* Cabeçalho e Etapas ancorados no topo com fundo sutil */}
      <div className="bg-slate-50 border-b border-slate-200 rounded-t-xl px-6 py-5 space-y-4">
        <p className="text-sm text-slate-600">
          Preencha etapa por etapa para solicitar um novo indicador, melhoria ou manutenção.
        </p>

        {/* Indicador de Etapas integrado ao cabeçalho */}
        <nav
          aria-label="Etapas do cadastro"
          className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200/80"
        >
          {STEPS.map((item) => {
            const isCurrent = currentStep === item.step;
            const isCompleted =
              item.step < maxUnlockedStep || item.step < currentStep;
            const isAccessible = item.step <= maxUnlockedStep;
            return (
              <button
                key={item.step}
                type="button"
                disabled={!isAccessible}
                onClick={() => handleStepClick(item.step)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                  isCurrent
                    ? 'border-[#0F2B5B] bg-[#0F2B5B] text-white shadow-xs'
                    : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/70'
                    : isAccessible
                    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    : 'border-slate-200 bg-slate-100/80 text-slate-400 cursor-not-allowed'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded flex items-center justify-center shrink-0 ${
                    isCurrent
                      ? 'bg-white text-[#0F2B5B]'
                      : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {isCompleted && !isCurrent ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-2 w-2 fill-current" />
                  )}
                </span>
                <span className="text-xs font-semibold truncate">{item.title}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Corpo do formulário ancorado */}
      <div className="p-6 sm:p-7 space-y-5">
        {/* Confirmação de envio */}
        {createdProtocol && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-900">
                  Demanda cadastrada com sucesso · Activity ID{' '}
                  <span className="font-mono">#{createdProtocol.activityId}</span>{' '}
                  · Log ID{' '}
                  <span className="font-mono">{createdProtocol.initialLogId}</span>
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Painel "{createdProtocol.titulo}" encaminhado para{' '}
                  <strong>{createdProtocol.devName}</strong> na prioridade{' '}
                  <span className="font-mono font-semibold">
                    {formatPriorityCode(createdProtocol.prioridade)}
                  </span>
                  .
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateToRequests}
              className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              Ir para Minhas Solicitações
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="bg-red-50 border border-red-300 rounded-lg p-3.5 flex items-center gap-2.5 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* ETAPA: SOLICITANTE E RESPONSÁVEIS */}
          {currentStep === 1 && (
            <section className="space-y-5">
              <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nome do Solicitante *
                </label>
                <input
                  type="text"
                  value={solicitante}
                  onChange={(e) => {
                    setSolicitante(e.target.value);
                    clearMissing('solicitante');
                  }}
                  placeholder="EX: João Silva"
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('solicitante')}`}
                />
                {renderMissingHint(
                  'solicitante',
                  'Informe nome e sobrenome (EX: João Silva).'
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  E-mail Corporativo
                </label>
                <input
                  type="email"
                  value={solicitanteEmail}
                  onChange={(e) => setSolicitanteEmail(e.target.value)}
                  placeholder="joao.silva@empresa.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Área de Negócio *
                </label>
                <select
                  value={areaId}
                  onChange={(e) => {
                    setAreaId(e.target.value);
                    clearMissing('areaId');
                  }}
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('areaId')}`}
                >
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
                {renderMissingHint('areaId')}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ponto Focal para Validação *
                </label>
                <input
                  type="text"
                  value={pontoFocal}
                  onChange={(e) => {
                    setPontoFocal(e.target.value);
                    clearMissing('pontoFocal');
                  }}
                  placeholder="EX: Maria Oliveira"
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('pontoFocal')}`}
                />
                {renderMissingHint('pontoFocal')}
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gestor Aprovador (Coordenador ou Gerente da Área) *
                </label>
                <input
                  type="text"
                  value={gestorAprovador}
                  onChange={(e) => {
                    setGestorAprovador(e.target.value);
                    clearMissing('gestorAprovador');
                  }}
                  placeholder="EX: Carlos Pereira"
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('gestorAprovador')}`}
                />
                {renderMissingHint(
                  'gestorAprovador',
                  'Informe nome e sobrenome do coordenador ou gerente aprovador.'
                )}
                <p className="text-xs text-slate-500 mt-1">
                  Informe o nome e sobrenome do coordenador ou gerente que aprova a criação desta solicitação.
                </p>
              </div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5">
              <label className="block text-xs font-semibold text-slate-700 mb-2.5">
                Escolha o Desenvolvedor Responsável *
              </label>
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg ${
                  hasError('responsavelId')
                    ? 'p-2 border border-red-400 bg-red-50/40'
                    : ''
                }`}
              >
                {developers.map((dev) => {
                  const isSelected = responsavelId === dev.id;
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => {
                        setResponsavelId(dev.id);
                        clearMissing('responsavelId');
                      }}
                      className={`text-center px-4 py-3 rounded-lg border text-sm font-semibold transition-colors ${
                        isSelected
                          ? 'border-[#0F2B5B] bg-[#0F2B5B] text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {dev.name}
                    </button>
                  );
                })}
              </div>
              {renderMissingHint(
                'responsavelId',
                'Selecione um desenvolvedor responsável.'
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
              >
                Continuar para Painel e Categoria
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* ETAPA: PAINEL E CATEGORIA */}
        {currentStep === 2 && (
          <section className="space-y-5">
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Título do Painel / Indicador *
                </label>
                <div
                  className={
                    hasError('titulo')
                      ? 'rounded-lg ring-2 ring-red-200 border border-red-500'
                      : ''
                  }
                >
                  <PanelTitleCombobox
                    value={titulo}
                    allowNewTitle={true}
                    onChange={handlePanelChange}
                    placeholder="Digite o título do painel ou selecione um existente..."
                  />
                </div>
                {renderMissingHint('titulo')}
                {titulo.trim() && (
                  <p className="text-xs text-slate-500 mt-1.5">
                    {isExistingPanel
                      ? 'Painel localizado no catálogo oficial · Categoria vinculada automaticamente.'
                      : 'Novo título de painel · Selecione ou confirme a categoria ao lado.'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Categoria do Painel *
                </label>
                {isExistingPanel && categoria ? (
                  <input
                    type="text"
                    value={categoria}
                    readOnly
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-300 rounded-lg text-slate-800 font-medium cursor-not-allowed"
                  />
                ) : (
                  <select
                    value={categoria}
                    onChange={(e) => {
                      setCategoria(e.target.value);
                      clearMissing('categoria');
                    }}
                    className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('categoria')}`}
                  >
                    <option value="">Selecione a categoria...</option>
                    {Array.from(
                      new Set([
                        ...PANEL_CATEGORIES,
                        ...areas.map((a) => a.name.trim()).filter(Boolean),
                      ])
                    )
                      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                  </select>
                )}
                {renderMissingHint('categoria')}
              </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handlePrevStep}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
              >
                Continuar para Especificação
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* ETAPA: ESPECIFICAÇÃO */}
        {currentStep === 3 && (
          <section className="space-y-5">
            {/* Seleção centralizada do tipo de demanda nesta etapa: Novo, Melhoria ou Manutenção */}
            <div className="max-w-4xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormTab('Novo');
                    setErrorMessage('');
                    setMissingFields(new Set());
                  }}
                  className={`p-3.5 rounded-lg border text-left transition-colors ${
                    formTab === 'Novo'
                      ? 'border-[#0F2B5B] bg-blue-50/70 ring-1 ring-[#0F2B5B]'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">
                    Novo
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Criação de um novo indicador ou painel com especificação técnica completa.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormTab('MelhoriaManutencao');
                    setSubtipoMelhoria('Melhoria');
                    setErrorMessage('');
                    setMissingFields(new Set());
                  }}
                  className={`p-3.5 rounded-lg border text-left transition-colors ${
                    formTab === 'MelhoriaManutencao' &&
                    subtipoMelhoria === 'Melhoria'
                      ? 'border-[#0F2B5B] bg-blue-50/70 ring-1 ring-[#0F2B5B]'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">
                    Melhoria
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Novos gráficos, novas telas, novas aberturas ou alteração do padrão visual.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormTab('MelhoriaManutencao');
                    setSubtipoMelhoria('Manutenção');
                    setErrorMessage('');
                    setMissingFields(new Set());
                  }}
                  className={`p-3.5 rounded-lg border text-left transition-colors ${
                    formTab === 'MelhoriaManutencao' &&
                    subtipoMelhoria === 'Manutenção'
                      ? 'border-[#0F2B5B] bg-blue-50/70 ring-1 ring-[#0F2B5B]'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">
                    Manutenção (Correção)
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Divergência de valores, regionais incorretas ou números não condizentes (inicia como P00).
                  </div>
                </button>
              </div>
            </div>

            {formTab === 'Novo' ? (
              <>
                <div className="flex justify-end">
                  <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                    {
                      SPEC_SECTION_ORDER.filter((s) => isSectionComplete(s))
                        .length
                    }{' '}
                    / {SPEC_SECTION_ORDER.length} blocos completos
                  </span>
                </div>

                {/* Alerta de importância visualmente destacado */}
                <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 flex items-start gap-3">
                  <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-950 leading-relaxed">
                    Etapa essencial para evitar retrabalho: informe{' '}
                    <mark className="bg-amber-200/70 text-amber-950 px-1 rounded font-semibold">
                      qual a transação e a tabela dos dados
                    </mark>
                    ,{' '}
                    <mark className="bg-amber-200/70 text-amber-950 px-1 rounded font-semibold">
                      como a conta é feita
                    </mark>{' '}
                    e{' '}
                    <mark className="bg-amber-200/70 text-amber-950 px-1 rounded font-semibold">
                      quem libera acesso ao modelo
                    </mark>
                    .
                  </p>
                </div>

                <div className="space-y-3">
                  {/* BLOCO: ORIGEM DOS DADOS (Sem checkboxes, pergunta direta) */}
                  <AccordionBlock
                    title="Origem dos Dados"
                    subtitle="Transação e tabela responsável pelos dados"
                    icon={<Layers className="h-4 w-4 text-[#0F2B5B]" />}
                    expanded={expandedSpecSections.includes('origem')}
                    completed={isSectionComplete('origem')}
                    hasError={hasError('fontesTabelasBricks')}
                    onToggle={() => toggleSpecSection('origem')}
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Qual a Transação e a Tabela responsável pelos dados *
                      </label>
                      <textarea
                        rows={3}
                        value={fontesTabelasBricks}
                        onChange={(e) => {
                          setFontesTabelasBricks(e.target.value);
                          clearMissing('fontesTabelasBricks');
                        }}
                        onBlur={() =>
                          autoAdvanceAccordionIfComplete(
                            'origem',
                            Boolean(fontesTabelasBricks.trim())
                          )
                        }
                        placeholder="Ex: Transação SAP MB51, tabela MSEG/MKPF, esquema gold.estoque no Databricks..."
                        className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('fontesTabelasBricks')}`}
                      />
                      {renderMissingHint('fontesTabelasBricks')}
                    </div>
                  </AccordionBlock>

                  {/* BLOCO: REGRA DE NEGÓCIO E CÁLCULO */}
                  <AccordionBlock
                    title="Regra de Negócio e Cálculo"
                    subtitle="Fórmulas, numeradores, denominadores, exceções e metas"
                    icon={<Calculator className="h-4 w-4 text-[#0F2B5B]" />}
                    expanded={expandedSpecSections.includes('regras')}
                    completed={isSectionComplete('regras')}
                    hasError={hasError('regrasCalculoMetricas')}
                    onToggle={() => toggleSpecSection('regras')}
                  >
                    <p className="text-xs text-slate-600">
                      Descreva passo a passo a conta de cada indicador e o que deve ser desconsiderado. Na última etapa você também poderá anexar a planilha com o{' '}
                      <strong className="text-slate-900">
                        Racional / Memória de Cálculo
                      </strong>
                      .
                    </p>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Funcionamento detalhado do indicador (regras de cálculo, métricas e funcionalidades) *
                      </label>
                      <textarea
                        rows={4}
                        value={regrasCalculoMetricas}
                        onChange={(e) => {
                          setRegrasCalculoMetricas(e.target.value);
                          clearMissing('regrasCalculoMetricas');
                        }}
                        onBlur={() =>
                          autoAdvanceAccordionIfComplete(
                            'regras',
                            Boolean(regrasCalculoMetricas.trim())
                          )
                        }
                        placeholder="Ex: % Aderência = (Pedidos entregues no prazo / Total de pedidos faturados) * 100. Desconsiderar pedidos cancelados..."
                        className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('regrasCalculoMetricas')}`}
                      />
                      {renderMissingHint('regrasCalculoMetricas')}
                    </div>
                  </AccordionBlock>

                  {/* BLOCO: FILTROS ESPECÍFICOS E ABA DOWNLOAD */}
                  <AccordionBlock
                    title="Filtros Específicos e Aba de Download"
                    subtitle="Filtros adicionais além dos padrão e necessidade de exportação"
                    icon={<Filter className="h-4 w-4 text-[#0F2B5B]" />}
                    expanded={expandedSpecSections.includes('filtros')}
                    completed={isSectionComplete('filtros')}
                    hasError={
                      hasError('filtrosNecessarios') ||
                      hasError('necessitaAbaDownload')
                    }
                    onToggle={() => toggleSpecSection('filtros')}
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Tirando os filtros padrão (ano, mês, regional e unidade), deseja algum filtro específico? *
                      </label>
                      <input
                        type="text"
                        value={filtrosNecessarios}
                        onChange={(e) => {
                          setFiltrosNecessarios(e.target.value);
                          clearMissing('filtrosNecessarios');
                        }}
                        placeholder="Ex: Centro de Custo, Tipo de Movimento, Fornecedor, Status... (ou escreva 'Somente os padrão')"
                        className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('filtrosNecessarios')}`}
                      />
                      {renderMissingHint('filtrosNecessarios')}
                    </div>

                    <div
                      className={`pt-2 rounded-lg ${
                        hasError('necessitaAbaDownload')
                          ? 'p-3 border border-red-400 bg-red-50/40'
                          : ''
                      }`}
                    >
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        O indicador necessita de uma aba de download de dados? *
                      </label>
                      <div className="flex items-center gap-5">
                        {(['Sim', 'Não'] as const).map((opt) => (
                          <label
                            key={opt}
                            className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer"
                          >
                            <input
                              type="radio"
                              name="abaDownload"
                              value={opt}
                              checked={necessitaAbaDownload === opt}
                              onChange={() => {
                                setNecessitaAbaDownload(opt);
                                clearMissing('necessitaAbaDownload');
                                autoAdvanceAccordionIfComplete(
                                  'filtros',
                                  Boolean(filtrosNecessarios.trim())
                                );
                              }}
                              className="h-4 w-4 text-[#0F2B5B] border-slate-300 focus:ring-[#0F2B5B]"
                            />
                            {opt}
                          </label>
                        ))}
                      </div>
                      {renderMissingHint(
                        'necessitaAbaDownload',
                        'Selecione Sim ou Não para a aba de download.'
                      )}
                    </div>
                  </AccordionBlock>

                  {/* BLOCO EXCLUSIVO: MODELO DE REFERÊNCIA E ACESSO */}
                  <AccordionBlock
                    title="Modelo de Referência e Solicitação de Acesso"
                    subtitle="Link, workspace e dono/contato do modelo caso exista"
                    icon={<FolderGit2 className="h-4 w-4 text-[#0F2B5B]" />}
                    expanded={expandedSpecSections.includes('modelo')}
                    completed={isSectionComplete('modelo')}
                    hasError={
                      hasError('possuiModeloExemplo') ||
                      hasError('modeloLinkOuNome') ||
                      hasError('modeloWorkspace') ||
                      hasError('modeloDonoContato')
                    }
                    onToggle={() => toggleSpecSection('modelo')}
                  >
                    <p className="text-xs text-slate-600">
                      Existe algum painel, relatório ou protótipo já desenvolvido que sirva como exemplo? Se sim, informe onde ele está e{' '}
                      <mark className="bg-amber-100 text-slate-900 px-1 rounded font-medium">
                        quem é o dono ou contato para que o desenvolvedor possa pedir acesso
                      </mark>
                      .
                    </p>

                    <div
                      className={`flex flex-wrap items-center gap-3 rounded-lg ${
                        hasError('possuiModeloExemplo')
                          ? 'p-2 border border-red-400 bg-red-50/40'
                          : ''
                      }`}
                    >
                      {(['Sim', 'Não'] as const).map((opt) => (
                        <label
                          key={opt}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            possuiModeloExemplo === opt
                              ? 'border-[#0F2B5B] bg-[#0F2B5B] text-white'
                              : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="radio"
                            name="possuiModeloExemplo"
                            value={opt}
                            checked={possuiModeloExemplo === opt}
                            onChange={() => {
                              setPossuiModeloExemplo(opt);
                              clearMissing('possuiModeloExemplo');
                              if (opt === 'Não') {
                                clearMissing('modeloLinkOuNome');
                                clearMissing('modeloWorkspace');
                                clearMissing('modeloDonoContato');
                                clearMissing('oQueSeraReaproveitado');
                              }
                            }}
                            className="sr-only"
                          />
                          {opt === 'Sim'
                            ? 'Sim, existe um modelo de referência'
                            : 'Não possui modelo prévio'}
                        </label>
                      ))}
                    </div>
                    {renderMissingHint(
                      'possuiModeloExemplo',
                      'Informe se possui modelo de exemplo.'
                    )}

                    {possuiModeloExemplo === 'Sim' && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Link ou Nome do Modelo *
                          </label>
                          <input
                            type="text"
                            value={modeloLinkOuNome}
                            onChange={(e) => {
                              setModeloLinkOuNome(e.target.value);
                              clearMissing('modeloLinkOuNome');
                            }}
                            placeholder="Cole o link do Power BI / arquivo"
                            className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none ${fieldRingClass('modeloLinkOuNome')}`}
                          />
                          {renderMissingHint('modeloLinkOuNome')}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Workspace do Modelo *
                          </label>
                          <input
                            type="text"
                            value={modeloWorkspace}
                            onChange={(e) => {
                              setModeloWorkspace(e.target.value);
                              clearMissing('modeloWorkspace');
                            }}
                            placeholder="Ex: WS_Controladoria_BR"
                            className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none ${fieldRingClass('modeloWorkspace')}`}
                          />
                          {renderMissingHint('modeloWorkspace')}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Dono do Modelo / Contato para Acesso *
                          </label>
                          <input
                            type="text"
                            value={modeloDonoContato}
                            onChange={(e) => {
                              setModeloDonoContato(e.target.value);
                              clearMissing('modeloDonoContato');
                            }}
                            onBlur={() =>
                              autoAdvanceAccordionIfComplete(
                                'modelo',
                                Boolean(
                                  modeloLinkOuNome.trim() &&
                                    modeloWorkspace.trim() &&
                                    modeloDonoContato.trim()
                                )
                              )
                            }
                            placeholder="Nome ou e-mail de quem libera acesso"
                            className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none ${fieldRingClass('modeloDonoContato')}`}
                          />
                          {renderMissingHint('modeloDonoContato')}
                        </div>
                      </div>
                    )}
                  </AccordionBlock>

                  {/* BLOCO EXCLUSIVO EMPILHADO ABAIXO: REAPROVEITAMENTO */}
                  <AccordionBlock
                    title="O que será reaproveitado do modelo"
                    subtitle={
                      possuiModeloExemplo === 'Sim'
                        ? 'Obrigatório: gráficos, medidas e visões mantidos'
                        : 'Opcional quando não há modelo prévio'
                    }
                    icon={<Sliders className="h-4 w-4 text-[#0F2B5B]" />}
                    expanded={expandedSpecSections.includes('reaproveitamento')}
                    completed={isSectionComplete('reaproveitamento')}
                    hasError={hasError('oQueSeraReaproveitado')}
                    onToggle={() => toggleSpecSection('reaproveitamento')}
                  >
                    <p className="text-xs text-slate-500">
                      Descreva exclusivamente quais páginas, gráficos, filtros ou regras do modelo de referência devem ser preservados ou adaptados no novo painel.
                    </p>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Gráficos, medidas e visões mantidos{' '}
                        {possuiModeloExemplo === 'Sim' ? '*' : '(opcional)'}
                      </label>
                      <textarea
                        rows={3}
                        value={oQueSeraReaproveitado}
                        onChange={(e) => {
                          setOQueSeraReaproveitado(e.target.value);
                          clearMissing('oQueSeraReaproveitado');
                        }}
                        placeholder="Ex: Manter os 4 cards do topo e o gráfico de evolução mensal; substituir apenas a matriz final por visão de centro de custo..."
                        className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('oQueSeraReaproveitado')}`}
                      />
                      {renderMissingHint('oQueSeraReaproveitado')}
                    </div>
                  </AccordionBlock>
                </div>
              </>
            ) : (
              <>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Motivo resumido (exibido na lista de gestão de projetos)
                  </label>
                  <input
                    type="text"
                    value={motivoResumo}
                    onChange={(e) => setMotivoResumo(e.target.value)}
                    placeholder="Ex: Divergência na regional Sul ou inclusão de visão mensal"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Descreva de forma detalhada sua solicitação *
                  </label>
                  <textarea
                    rows={4}
                    value={descricaoDetalhada}
                    onChange={(e) => {
                      setDescricaoDetalhada(e.target.value);
                      clearMissing('descricaoDetalhada');
                    }}
                    placeholder="Informe passos para reproduzir, regra esperada, filtros afetados ou novas aberturas desejadas..."
                    className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none ${fieldRingClass('descricaoDetalhada')}`}
                  />
                  {renderMissingHint('descricaoDetalhada')}
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handlePrevStep}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
              >
                Continuar para Anexos e Envio
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* ETAPA: ANEXOS E ENVIO */}
        {currentStep === 4 && (
          <section className="space-y-6">

            {/* Bloco dedicado ao Racional / Memória de Cálculo */}
            <div className="bg-blue-50/60 border border-blue-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0F2B5B]">
                    <FileSpreadsheet className="h-4 w-4 shrink-0" />
                    Racional / Memória de Cálculo ("Caminho das Pedras")
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Anexe a <strong>planilha base, de-para ou memória de cálculo</strong> mostrando como a área chega no número final hoje. Isso garante que o indicador em BI bata 100% com a sua apuração.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] hover:bg-[#173B7A] rounded-lg cursor-pointer transition-colors whitespace-nowrap self-start shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Anexar Racional (Excel / Doc)
                  <input
                    type="file"
                    multiple
                    accept=".xlsx,.xls,.csv,.pdf,.doc,.docx,.txt"
                    onChange={(e) =>
                      handleFileSelect(e, 'Racional / Memória de Cálculo')
                    }
                    className="hidden"
                  />
                </label>
              </div>

              {racionalAnexos.length > 0 ? (
                <ul className="divide-y divide-blue-200/70 border border-blue-200 rounded-lg bg-white">
                  {racionalAnexos.map((file) => (
                    <li
                      key={file.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-800 truncate">
                        <FileSpreadsheet className="h-4 w-4 text-[#0F2B5B] shrink-0" />
                        <span className="truncate font-medium">{file.name}</span>
                        <span className="text-slate-400 font-mono tabular-nums shrink-0">
                          {(file.sizeBytes / 1024).toFixed(0)} KB
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(file.id)}
                        aria-label={`Remover ${file.name}`}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="border border-dashed border-blue-300 bg-white/70 rounded-lg p-3 text-xs text-slate-600 flex items-center gap-2">
                  <Paperclip className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0" />
                  Nenhuma planilha ou arquivo de racional anexado ainda.
                </div>
              )}
            </div>

            {/* Bloco complementar de Evidências, Prints ou Esboços */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">
                    Evidências, Prints ou Esboços Visuais ({evidenciaAnexos.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {formTab === 'Novo'
                      ? 'Layouts de tela, desenhos ou referências visuais (opcional).'
                      : 'Prints do erro, divergência encontrada ou modelo visual.'}
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors whitespace-nowrap">
                  <Upload className="h-3.5 w-3.5" />
                  Anexar Evidência / Print
                  <input
                    type="file"
                    multiple
                    onChange={(e) => handleFileSelect(e, 'Evidência / Esboço')}
                    className="hidden"
                  />
                </label>
              </div>

              {evidenciaAnexos.length > 0 ? (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {evidenciaAnexos.map((file) => (
                    <li
                      key={file.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-800 truncate">
                        <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="truncate font-medium">{file.name}</span>
                        <span className="text-slate-400 font-mono tabular-nums shrink-0">
                          {(file.sizeBytes / 1024).toFixed(0)} KB
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(file.id)}
                        aria-label={`Remover ${file.name}`}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="border border-dashed border-slate-300 rounded-lg p-3.5 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                  Nenhuma evidência ou esboço visual anexado.
                </div>
              )}
            </div>



            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handlePrevStep}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Reiniciar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] transition-colors whitespace-nowrap"
                >
                  Enviar Solicitação ao Desenvolvedor
                </button>
              </div>
            </div>
          </section>
        )}
        </form>
      </div>
    </div>
  );
};

interface AccordionBlockProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  expanded: boolean;
  completed: boolean;
  hasError: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const AccordionBlock: React.FC<AccordionBlockProps> = ({
  title,
  subtitle,
  icon,
  expanded,
  completed,
  hasError,
  onToggle,
  children,
}) => (
  <div
    className={`rounded-lg border transition-colors ${
      hasError
        ? 'border-red-400 bg-red-50/20'
        : expanded
        ? 'border-[#0F2B5B]/40 bg-white shadow-xs'
        : completed
        ? 'border-emerald-200 bg-emerald-50/30'
        : 'border-slate-200 bg-slate-50/40'
    }`}
  >
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-[#0F2B5B] shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
        )}
        <span className="shrink-0">{icon}</span>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900 truncate">
            {title}
          </div>
          {!expanded && (
            <div className="text-[11px] text-slate-500 truncate">{subtitle}</div>
          )}
        </div>
      </div>

      <span
        className={`text-[11px] font-semibold shrink-0 ${
          hasError
            ? 'text-red-600'
            : completed
            ? 'text-emerald-700'
            : 'text-slate-400'
        }`}
      >
        {hasError ? 'Pendente' : completed ? 'Preenchido' : 'Aguardando'}
      </span>
    </button>

    {expanded && (
      <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-4">
        {children}
      </div>
    )}
  </div>
);

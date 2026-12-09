import React, {useMemo, useState} from 'react';
import {AlertTriangle, Lock, ShieldCheck, Upload, X} from 'lucide-react';
import {
  CreateBatchPriorityRequestPayload,
  formatPriorityCode,
  isDemandClosed,
} from '../services/demandsService';
import {
  DemandItem,
  DemandStatus,
  Developer,
  PriorityAdjustmentItem,
  UserAccessRole,
} from '../types/portal';

interface AdjustPriorityModalProps {
  developer: Developer;
  demands: DemandItem[];
  accessRole: UserAccessRole;
  onClose: () => void;
  onApplyAsDeveloper: (
    updates: Array<{
      demandId: string;
      newPriority: number;
      newStatus?: DemandStatus;
    }>
  ) => void;
  onSubmitAsGestor: (payload: CreateBatchPriorityRequestPayload) => void;
}

const MODAL_STATUSES: DemandStatus[] = [
  'Não Iniciado',
  'Em Desenvolvimento',
  'Pausado',
  'Bloqueado TI',
  'Bloqueado ADM',
  'Em Validação',
  'Concluído',
  'Cancelado',
];

export const AdjustPriorityModal: React.FC<AdjustPriorityModalProps> = ({
  developer,
  demands,
  accessRole,
  onClose,
  onApplyAsDeveloper,
  onSubmitAsGestor,
}) => {
  const isDevMode = accessRole === 'desenvolvedor';

  const sortedDemands = useMemo(
    () => [...demands].sort((a, b) => a.prioridade - b.prioridade),
    [demands]
  );

  const [editedPriorities, setEditedPriorities] = useState<
    Record<string, number>
  >(() => {
    const initial: Record<string, number> = {};
    sortedDemands.forEach((d) => {
      initial[d.id] = d.prioridade;
    });
    return initial;
  });

  const [editedStatuses, setEditedStatuses] = useState<
    Record<string, DemandStatus>
  >(() => {
    const initial: Record<string, DemandStatus> = {};
    sortedDemands.forEach((d) => {
      initial[d.id] = d.status;
    });
    return initial;
  });

  // Campos simples do Gestor: apenas Nome e Sobrenome + Anexo do OK
  const [solicitadoPor, setSolicitadoPor] = useState('');
  const [printName, setPrintName] = useState('');
  const [printDataUrl, setPrintDataUrl] = useState('');
  const [error, setError] = useState('');

  const maxRank = Math.max(1, sortedDemands.length);
  const rankOptions = useMemo(
    () => Array.from({length: maxRank}, (_, idx) => idx + 1),
    [maxRank]
  );

  const duplicateRanks = useMemo(() => {
    const counts = new Map<number, number>();
    for (const d of sortedDemands) {
      const nextStatus = editedStatuses[d.id] ?? d.status;
      if (isDemandClosed(nextStatus)) continue;
      const val = editedPriorities[d.id] ?? d.prioridade;
      if (val >= 1) {
        counts.set(val, (counts.get(val) || 0) + 1);
      }
    }
    const dups = new Set<number>();
    for (const [rank, count] of counts.entries()) {
      if (count > 1) dups.add(rank);
    }
    return dups;
  }, [sortedDemands, editedPriorities, editedStatuses]);

  const changedItems: PriorityAdjustmentItem[] = useMemo(() => {
    const list: PriorityAdjustmentItem[] = [];
    for (const d of sortedDemands) {
      const nextP = editedPriorities[d.id] ?? d.prioridade;
      const nextStatus = editedStatuses[d.id] ?? d.status;
      if (nextP !== d.prioridade || nextStatus !== d.status) {
        list.push({
          demandId: d.id,
          activityId: d.activityId,
          demandProtocolo: d.protocolo,
          demandTitulo: d.titulo,
          pontoFocal: d.pontoFocal,
          categoria: d.categoria,
          tipo: d.tipo,
          gestorAprovadorDesignado: d.gestorAprovador || 'Gestor da Área',
          prioridadeAtual: d.prioridade,
          prioridadeSolicitada: nextP,
          statusAtual: d.status,
          statusSolicitado: nextStatus,
        });
      }
    }
    return list;
  }, [sortedDemands, editedPriorities, editedStatuses]);

  const handlePrintUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setPrintName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPrintDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (sortedDemands.length === 0) {
      setError('Não há demandas na fila deste desenvolvedor.');
      return;
    }

    if (duplicateRanks.size > 0) {
      const dupLabels = Array.from(duplicateRanks)
        .sort((a, b) => a - b)
        .map((r) => formatPriorityCode(r))
        .join(', ');
      setError(`Prioridades duplicadas (${dupLabels}). Ajuste antes de salvar.`);
      return;
    }

    if (changedItems.length === 0) {
      setError('Altere ao menos uma prioridade ou status antes de confirmar.');
      return;
    }

    const invalidP0 = sortedDemands.find((d) => {
      const nextStatus = editedStatuses[d.id] ?? d.status;
      if (isDemandClosed(nextStatus)) return false;
      const val = editedPriorities[d.id] ?? d.prioridade;
      return val === 0 && d.tipo !== 'Manutenção';
    });
    if (invalidP0) {
      setError(
        `"${invalidP0.titulo}" é ${invalidP0.tipo} e não pode receber P00 (apenas Correção).`
      );
      return;
    }

    if (
      !isDevMode &&
      changedItems.some(
        (item) =>
          item.statusSolicitado !== item.statusAtual &&
          item.statusSolicitado !== 'Cancelado'
      )
    ) {
      setError('O solicitante pode solicitar somente o cancelamento.');
      return;
    }

    if (isDevMode) {
      onApplyAsDeveloper(
        sortedDemands.map((d) => ({
          demandId: d.id,
          newPriority: editedPriorities[d.id] ?? d.prioridade,
          newStatus: editedStatuses[d.id] ?? d.status,
        }))
      );
      onClose();
      return;
    }

    if (!solicitadoPor.trim() || solicitadoPor.trim().split(/\s+/).length < 2) {
      setError('Informe Nome e Sobrenome.');
      return;
    }

    if (!printDataUrl) {
      setError('Anexe o OK para enviar.');
      return;
    }

    onSubmitAsGestor({
      responsavelId: developer.id,
      responsavelNome: developer.name,
      solicitadoPor: solicitadoPor.trim(),
      justificativa: '',
      printName,
      printDataUrl,
      items: changedItems,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-6xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2">
            {isDevMode ? (
              <ShieldCheck className="h-4 w-4 text-[#0F2B5B]" />
            ) : (
              <Lock className="h-4 w-4 text-[#0F2B5B]" />
            )}
            <h3 className="text-sm font-bold text-slate-900">
              Ajustar Prioridade e Status · {developer.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {duplicateRanks.size > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-lg px-3.5 py-2 flex items-center gap-2 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  Prioridade repetida:{' '}
                  <strong className="font-mono">
                    {Array.from(duplicateRanks)
                      .sort((a, b) => a - b)
                      .map((r) => formatPriorityCode(r))
                      .join(', ')}
                  </strong>
                </span>
              </div>
            )}

            {/* Tabela sem quebra de linha com scroll horizontal limpo */}
            {sortedDemands.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                Nenhuma demanda na fila de {developer.name}.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-max min-w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0F3470] text-white">
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">
                        Ponto Focal
                      </th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">
                        Demanda
                      </th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">
                        Categoria
                      </th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">
                        Prioridade
                      </th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sortedDemands.map((row) => {
                      const currentVal = editedPriorities[row.id] ?? row.prioridade;
                      const currentStatus = editedStatuses[row.id] ?? row.status;
                      const isRowClosed = isDemandClosed(currentStatus);
                      const isDup =
                        !isRowClosed &&
                        currentVal >= 1 &&
                        duplicateRanks.has(currentVal);
                      const isPrioChanged = currentVal !== row.prioridade;
                      const isStatusChanged = currentStatus !== row.status;
                      const isChanged = isPrioChanged || isStatusChanged;
                      const allowsP0 = row.tipo === 'Manutenção';
                      const statusOptions: DemandStatus[] = isDevMode
                        ? MODAL_STATUSES
                        : row.status === 'Cancelado'
                        ? ['Cancelado']
                        : [row.status, 'Cancelado'];

                      return (
                        <tr
                          key={row.id}
                          className={
                            isDup
                              ? 'bg-red-50/70'
                              : currentStatus === 'Cancelado'
                              ? 'bg-red-50/40'
                              : isChanged
                              ? 'bg-blue-50/50'
                              : 'bg-white'
                          }
                        >
                          <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                            {row.pontoFocal}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            <span className="font-mono text-[#0F2B5B] mr-1.5">
                              #{row.activityId}
                            </span>
                            {row.titulo}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {row.categoria}
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            <select
                              value={currentVal}
                              disabled={isRowClosed}
                              onChange={(e) =>
                                setEditedPriorities((prev) => ({
                                  ...prev,
                                  [row.id]: Number(e.target.value),
                                }))
                              }
                              aria-label={`Prioridade de ${row.titulo}`}
                              className={`min-w-[84px] px-2 py-1.5 text-xs font-mono font-bold rounded border focus:outline-none disabled:opacity-50 ${
                                isDup
                                  ? 'border-red-400 bg-red-50 text-red-900'
                                  : isPrioChanged
                                  ? 'border-[#0F2B5B] bg-white text-[#0F2B5B]'
                                  : 'border-slate-300 bg-white text-slate-900'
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
                          <td className="py-2 px-2 whitespace-nowrap">
                            <select
                              value={currentStatus}
                              onChange={(e) =>
                                setEditedStatuses((prev) => ({
                                  ...prev,
                                  [row.id]: e.target.value as DemandStatus,
                                }))
                              }
                              aria-label={`Status de ${row.titulo}`}
                              className={`min-w-[168px] px-2 py-1.5 text-xs font-semibold rounded border focus:outline-none ${
                                currentStatus === 'Cancelado'
                                  ? 'border-red-400 bg-red-50 text-red-800'
                                  : isStatusChanged
                                  ? 'border-[#0F2B5B] bg-blue-50/40 text-[#0F2B5B]'
                                  : 'border-slate-300 bg-white text-slate-800'
                              }`}
                            >
                              {statusOptions.map((st) => (
                                <option key={st} value={st}>
                                  {!isDevMode && st === 'Cancelado' ? 'Cancelar?' : st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Apenas Nome e Sobrenome + Anexo do OK no modo Gestor */}
            {!isDevMode && sortedDemands.length > 0 && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome e Sobrenome *
                  </label>
                  <input
                    type="text"
                    value={solicitadoPor}
                    onChange={(e) => setSolicitadoPor(e.target.value)}
                    placeholder="EX: João Silva"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2B5B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Anexo do OK *
                  </label>
                  <label className="flex items-center justify-center gap-2 border border-dashed border-slate-300 rounded-lg p-3 cursor-pointer bg-slate-50/50 hover:bg-slate-100/70 transition-colors text-xs font-medium text-slate-700">
                    <Upload className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">
                      {printName ? printName : 'Anexar print ou arquivo com o OK'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handlePrintUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                {error}
              </p>
            )}
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {changedItems.length}{' '}
              {changedItems.length === 1 ? 'alteração' : 'alterações'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sortedDemands.length === 0 || duplicateRanks.size > 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                {isDevMode ? 'Salvar' : 'Enviar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

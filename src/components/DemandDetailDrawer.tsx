import React, {useEffect, useMemo} from 'react';
import {X} from 'lucide-react';
import {formatPriorityCode} from '../services/demandsService';
import {DemandItem, DemandLogEntry} from '../types/portal';

interface DemandDetailDrawerProps {
  demand: DemandItem | null;
  demandLogs: DemandLogEntry[];
  onClose: () => void;
}

export const DemandDetailDrawer: React.FC<DemandDetailDrawerProps> = ({
  demand,
  demandLogs,
  onClose,
}) => {
  useEffect(() => {
    if (!demand) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [demand, onClose]);

  const sortedLogs = useMemo(
    () => [...demandLogs].sort((a, b) => b.logId - a.logId),
    [demandLogs]
  );

  if (!demand) return null;

  const motivoCorrecao =
    demand.tipo === 'Manutenção'
      ? [
          demand.motivoCorrecao === '-' ? '' : demand.motivoCorrecao,
          demand.motivoCorrecaoDetalhe,
        ]
          .filter(Boolean)
          .join(' — ')
      : '';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end animate-panel-fade"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        aria-label="Logs de Registro"
        className="bg-white w-full max-w-lg h-full overflow-y-auto border-l border-slate-200 shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-bold text-[#0F2B5B]">
                Activity #{demand.activityId}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatPriorityCode(demand.prioridade)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans text-slate-700">{demand.status}</span>
            </div>
            <h2 className="text-sm font-bold text-slate-900 mt-1 break-words">
              {demand.titulo}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Logs de Registro ({sortedLogs.length})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {motivoCorrecao && (
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Motivo da correção
            </p>
            <p className="mt-1 text-xs text-slate-800 leading-relaxed">
              {motivoCorrecao}
            </p>
          </div>
        )}

        <div className="flex-1 px-5 py-3">
          {sortedLogs.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Nenhum registro de log encontrado para esta demanda.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {sortedLogs.map((log) => {
                const isBlocked =
                  log.status === 'Bloqueado ADM' ||
                  log.status === 'Bloqueado TI';

                const motivoMarker = ' · Motivo: ';
                const motivoIdx = log.observacoes
                  ? log.observacoes.indexOf(motivoMarker)
                  : -1;
                const obsMain =
                  motivoIdx >= 0
                    ? log.observacoes.slice(0, motivoIdx) + ' ·'
                    : log.observacoes;
                const obsMotivo =
                  motivoIdx >= 0
                    ? log.observacoes.slice(motivoIdx + motivoMarker.length)
                    : '';

                return (
                  <div key={log.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0 truncate">
                        <span className="text-slate-600">Alterado para: </span>
                        <span
                          className={
                            isBlocked
                              ? 'text-red-600 font-bold'
                              : 'text-slate-900 font-bold'
                          }
                        >
                          {log.status}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                        Horário: {log.data}
                      </span>
                    </div>

                    {obsMain && (
                      <div className="text-xs text-slate-700 leading-relaxed space-y-0.5">
                        <p>{obsMain}</p>
                        {obsMotivo && (
                          <p className="text-slate-800">
                            <span className="font-semibold">Motivo:</span>{' '}
                            {obsMotivo}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
                      <span>Dev: {log.responsavelNome}</span>
                      <span className="font-mono tabular-nums">
                        Log #{log.logId} · {log.prioridade}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

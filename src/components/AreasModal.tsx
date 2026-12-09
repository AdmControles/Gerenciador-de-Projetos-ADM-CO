import React, {useEffect, useState} from 'react';
import {Building2, Plus, Trash2, X} from 'lucide-react';
import {BusinessArea, Developer} from '../types/portal';

interface AreasModalProps {
  isOpen: boolean;
  areas: BusinessArea[];
  developers: Developer[];
  onClose: () => void;
  onSaveAreas: (areas: BusinessArea[]) => void;
}

export const AreasModal: React.FC<AreasModalProps> = ({
  isOpen,
  areas,
  developers,
  onClose,
  onSaveAreas,
}) => {
  const [draftAreas, setDraftAreas] = useState<BusinessArea[]>(areas);
  const [newAreaName, setNewAreaName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddArea = () => {
    const trimmed = newAreaName.trim();
    if (!trimmed) return;
    const id = trimmed
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (draftAreas.some((a) => a.id === id)) return;

    setDraftAreas((prev) => [
      ...prev,
      {
        id: id || `cat-${Date.now()}`,
        name: trimmed,
        defaultDeveloperId: developers[0]?.id,
      },
    ]);
    setNewAreaName('');
  };

  const handleUpdateAreaName = (id: string, name: string) => {
    setDraftAreas((prev) =>
      prev.map((a) => (a.id === id ? {...a, name} : a))
    );
  };

  const handleRemoveArea = (id: string) => {
    if (draftAreas.length <= 1) return;
    setDraftAreas((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSave = () => {
    const cleaned = draftAreas.filter((a) => a.name.trim().length > 0);
    if (cleaned.length > 0) {
      onSaveAreas(cleaned);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-popover-in"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#0F2B5B]" />
            <h2 id="category-modal-title" className="text-sm font-bold text-slate-900">
              Adicionar ou alterar Categoria
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600">
            Adicione novas categorias ou edite os nomes das categorias existentes no portal.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddArea();
                }
              }}
              placeholder="Nome da nova categoria..."
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
            />
            <button
              type="button"
              onClick={handleAddArea}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {draftAreas.map((area) => (
              <div
                key={area.id}
                className="px-3 py-2 flex items-center justify-between gap-3 bg-white"
              >
                <input
                  type="text"
                  value={area.name}
                  onChange={(e) => handleUpdateAreaName(area.id, e.target.value)}
                  className="flex-1 text-sm text-slate-800 bg-transparent border border-transparent hover:border-slate-200 focus:border-[#0F2B5B] rounded px-2 py-1 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveArea(area.id)}
                  disabled={draftAreas.length <= 1}
                  aria-label={`Remover ${area.name}`}
                  className="text-slate-400 hover:text-red-600 disabled:opacity-30 p-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173B7A]"
          >
            Salvar Categorias
          </button>
        </div>
      </div>
    </div>
  );
};

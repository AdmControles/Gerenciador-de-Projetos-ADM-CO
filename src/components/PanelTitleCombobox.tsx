import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Search, Sparkles} from 'lucide-react';
import {PANEL_CATALOG} from '../data/panelCatalog';
import {PanelCatalogItem} from '../types/portal';

interface PanelTitleComboboxProps {
  value: string;
  allowNewTitle: boolean;
  onChange: (title: string, matchedPanel: PanelCatalogItem | undefined) => void;
  placeholder?: string;
}

export const PanelTitleCombobox: React.FC<PanelTitleComboboxProps> = ({
  value,
  allowNewTitle,
  onChange,
  placeholder = 'Buscar painel existente ou digitar título...',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PANEL_CATALOG.slice(0, 60);
    return PANEL_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    ).slice(0, 60);
  }, [query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PANEL_CATALOG.find((item) => item.title.toLowerCase() === q);
  }, [query]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setQuery(nextVal);
    setOpen(true);
    const match = PANEL_CATALOG.find(
      (item) => item.title.toLowerCase() === nextVal.trim().toLowerCase()
    );
    if (allowNewTitle) {
      onChange(nextVal, match);
    } else if (match) {
      onChange(match.title, match);
    } else if (!nextVal.trim()) {
      onChange('', undefined);
    }
  };

  const handleSelectItem = (item: PanelCatalogItem) => {
    setQuery(item.title);
    onChange(item.title, item);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={handleInputChange}
          placeholder={placeholder}
          className="w-full pl-9 pr-9 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
        />
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="Abrir lista de painéis"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-72 overflow-y-auto">
          {allowNewTitle && query.trim() && !exactMatch && (
            <button
              type="button"
              onClick={() => {
                onChange(query.trim(), undefined);
                setOpen(false);
              }}
              className="w-full px-3.5 py-2.5 text-left text-sm bg-blue-50/70 hover:bg-blue-50 border-b border-slate-200 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 text-[#0F2B5B] font-medium truncate">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Cadastrar novo título: "{query.trim()}"
              </span>
              <span className="text-xs text-slate-500 shrink-0">Novo</span>
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-500">
              {allowNewTitle
                ? 'Nenhum painel existente encontrado. Continue digitando para cadastrar um novo título.'
                : 'Nenhum painel encontrado na base cadastrada.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const isSelected =
                  item.title.toLowerCase() === value.trim().toLowerCase();
                return (
                  <li key={`${item.title}-${item.category}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 text-sm transition-colors ${
                        isSelected
                          ? 'bg-slate-100 text-[#0F2B5B] font-medium'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="truncate flex items-center gap-2">
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-[#0F2B5B] shrink-0" />
                        )}
                        <span className="truncate">{item.title}</span>
                      </span>
                      <span className="text-xs text-slate-500 shrink-0">
                        {item.category || 'Sem categoria'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

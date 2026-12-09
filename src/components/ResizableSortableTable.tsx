import React, {useCallback, useMemo, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, ArrowUpDown} from 'lucide-react';

export interface TableColumnConfig {
  key: string;
  label: string;
  initialWidth: number;
  minWidth?: number;
  expandedWidth?: number;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface SortState {
  key: string;
  direction: 'asc' | 'desc';
}

export function useInteractiveTable(
  columns: TableColumnConfig[],
  defaultSort: SortState | null = null
) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [customWidths, setCustomWidths] = useState<Record<string, number> | null>(
    null
  );
  const [expandedColKey, setExpandedColKey] = useState<string | null>(null);
  const [sortState, setSortState] = useState<SortState | null>(defaultSort);
  const justResizedRef = useRef(false);

  const percentWidths = useMemo(() => {
    const total = columns.reduce((acc, col) => acc + col.initialWidth, 0) || 100;
    const map: Record<string, number> = {};
    columns.forEach((col) => {
      map[col.key] = (col.initialWidth / total) * 100;
    });
    return map;
  }, [columns]);

  const measureCurrentWidths = useCallback((): Record<string, number> => {
    const measured: Record<string, number> = {};
    if (tableRef.current) {
      const ths = tableRef.current.querySelectorAll<HTMLElement>(
        'thead th[data-col-key]'
      );
      ths.forEach((th) => {
        const key = th.dataset.colKey;
        if (key) {
          measured[key] = Math.round(th.getBoundingClientRect().width);
        }
      });
    }
    columns.forEach((col) => {
      if (!measured[col.key]) {
        measured[col.key] = customWidths?.[col.key] ?? col.initialWidth;
      }
    });
    return measured;
  }, [columns, customWidths]);

  const toggleSort = useCallback((key: string) => {
    if (justResizedRef.current) {
      justResizedRef.current = false;
      return;
    }
    setSortState((prev) => {
      if (!prev || prev.key !== key) {
        return {key, direction: 'asc'};
      }
      if (prev.direction === 'asc') {
        return {key, direction: 'desc'};
      }
      return null;
    });
  }, []);

  const toggleExpandColumn = useCallback(
    (key: string, targetWidth?: number) => {
      if (expandedColKey === key && customWidths) {
        setExpandedColKey(null);
        setCustomWidths(null);
        return;
      }
      const colCfg = columns.find((c) => c.key === key);
      const baseWidths = customWidths ?? measureCurrentWidths();
      const currentW = baseWidths[key] || colCfg?.initialWidth || 140;
      const desiredW =
        targetWidth ?? colCfg?.expandedWidth ?? Math.max(currentW + 140, 320);

      setCustomWidths({
        ...baseWidths,
        [key]: Math.max(currentW + 80, desiredW),
      });
      setExpandedColKey(key);
    },
    [columns, customWidths, expandedColKey, measureCurrentWidths]
  );

  const resetWidths = useCallback(() => {
    setCustomWidths(null);
    setExpandedColKey(null);
  }, []);

  const startResize = useCallback(
    (key: string, minWidth: number, event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const baseWidths = customWidths ?? measureCurrentWidths();
      const startX = event.clientX;
      const startWidth = baseWidths[key] || 100;
      let moved = false;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const delta = moveEvent.clientX - startX;
        if (Math.abs(delta) > 2) moved = true;
        const nextWidth = Math.max(minWidth, Math.min(720, startWidth + delta));
        setCustomWidths((prev) => ({
          ...(prev ?? baseWidths),
          [key]: nextWidth,
        }));
      };

      const handleMouseUp = () => {
        if (moved) {
          setExpandedColKey(null);
          justResizedRef.current = true;
          setTimeout(() => {
            justResizedRef.current = false;
          }, 50);
        }
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = '';
      };

      document.body.style.cursor = 'col-resize';
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [customWidths, measureCurrentWidths]
  );

  const isCustomSized = customWidths !== null;

  const getColStyle = useCallback(
    (key: string): React.CSSProperties => {
      if (customWidths && customWidths[key] !== undefined) {
        return {width: `${customWidths[key]}px`};
      }
      return {width: `${percentWidths[key] ?? 10}%`};
    },
    [customWidths, percentWidths]
  );

  return {
    tableRef,
    isCustomSized,
    expandedColKey,
    sortState,
    toggleSort,
    toggleExpandColumn,
    resetWidths,
    startResize,
    getColStyle,
  };
}

export function sortRowsByColumn<T>(
  rows: T[],
  sortState: SortState | null,
  getValue: (row: T, key: string) => string | number
): T[] {
  if (!sortState) return rows;
  const {key, direction} = sortState;
  const factor = direction === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    const valA = getValue(a, key);
    const valB = getValue(b, key);

    if (typeof valA === 'number' && typeof valB === 'number') {
      return (valA - valB) * factor;
    }
    return (
      String(valA || '').localeCompare(String(valB || ''), 'pt-BR', {
        numeric: true,
        sensitivity: 'base',
      }) * factor
    );
  });
}

interface InteractiveThProps {
  col: TableColumnConfig;
  sortState: SortState | null;
  onToggleSort: (key: string) => void;
  onStartResize: (key: string, minWidth: number, e: React.MouseEvent) => void;
  onDoubleClickResize?: (key: string) => void;
  className?: string;
}

export const InteractiveTh: React.FC<InteractiveThProps> = ({
  col,
  sortState,
  onToggleSort,
  onStartResize,
  onDoubleClickResize,
  className = '',
}) => {
  const isSortable = col.sortable !== false;
  const isActive = sortState?.key === col.key;
  const alignClass =
    col.align === 'center'
      ? 'justify-center text-center'
      : col.align === 'right'
      ? 'justify-end text-right'
      : 'justify-start text-left';

  return (
    <th
      data-col-key={col.key}
      className={`relative py-1.5 px-2 text-[11px] font-semibold whitespace-nowrap select-none border-r border-blue-900/35 last:border-r-0 ${className}`}
    >
      {isSortable ? (
        <button
          type="button"
          onClick={() => onToggleSort(col.key)}
          title={`Classificar por ${col.label}`}
          className={`w-full flex items-center gap-1 ${alignClass} hover:text-blue-200 transition-colors cursor-pointer overflow-hidden`}
        >
          <span className="truncate">{col.label}</span>
          <span className="shrink-0 opacity-75">
            {isActive ? (
              sortState.direction === 'asc' ? (
                <ArrowUp className="h-3 w-3 text-blue-200" />
              ) : (
                <ArrowDown className="h-3 w-3 text-blue-200" />
              )
            ) : (
              <ArrowUpDown className="h-2.5 w-2.5 opacity-45" />
            )}
          </span>
        </button>
      ) : (
        <div className={`flex items-center ${alignClass} overflow-hidden`}>
          <span className="truncate">{col.label}</span>
        </div>
      )}

      {/* Alça de redimensionamento de coluna (arraste ou duplo clique para abrir) */}
      <div
        role="separator"
        aria-orientation="vertical"
        title="Arraste ou dê duplo clique para ajustar a largura"
        onMouseDown={(e) => onStartResize(col.key, col.minWidth || 44, e)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onDoubleClickResize?.(col.key);
        }}
        onClick={(e) => e.stopPropagation()}
        className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-blue-300/70 active:bg-blue-400 transition-colors"
      />
    </th>
  );
};

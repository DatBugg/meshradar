import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import { useI18n } from '../i18n';

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  actions: PaletteAction[];
  onClose: () => void;
}

export function CommandPalette({ open, actions, onClose }: CommandPaletteProps) {
  const { locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      setQuery('');
      setActiveIndex(0);
      if (!dlg.open) dlg.showModal();
      setTimeout(() => inputRef.current?.focus(), 10);
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Mandatory light-dismiss backdrop fallback when native closedby="any" is unavailable
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleClick = (event: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dlg) return;
      const rect = dlg.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dlg.close();
    };
    dlg.addEventListener('click', handleClick);
    return () => dlg.removeEventListener('click', handleClick);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-inner">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2
            id={titleId}
            style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Command size={15} color="var(--accent-primary)" aria-hidden="true" />
            {locale === 'es' ? 'Paleta Rápida de Comandos' : 'Quick Command Palette'}
          </h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => dialogRef.current?.close()}
            aria-label={locale === 'es' ? 'Cerrar comandos' : 'Close commands'}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            aria-hidden="true"
            style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }}
          />
          <label htmlFor="cmd-palette-search" className="visually-hidden">
            {locale === 'es' ? 'Buscar comando o nodo' : 'Search command or node'}
          </label>
          <input
            ref={inputRef}
            id="cmd-palette-search"
            type="search"
            className="input"
            style={{ width: '100%', paddingInlineStart: '2rem' }}
            placeholder={
              locale === 'es'
                ? 'Escribí una acción, vista o nombre de nodo...'
                : 'Type an action, workspace tab, or mesh node...'
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                const chosen = filtered[activeIndex];
                dialogRef.current?.close();
                chosen.run();
              }
            }}
          />
        </div>

        <div className="cmd-list" role="listbox" aria-label="Commands">
          {filtered.length === 0 ? (
            <div className="empty-state" style={{ padding: '1.2rem' }}>
              {locale === 'es' ? 'Sin resultados.' : 'No matching commands.'}
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className="cmd-item"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  dialogRef.current?.close();
                  item.run();
                }}
              >
                <span>
                  <span className="node-id" style={{ marginRight: 8 }}>
                    [{item.category}]
                  </span>
                  {item.label}
                </span>
                {item.shortcut && <span className="kbd-hint">{item.shortcut}</span>}
              </button>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}

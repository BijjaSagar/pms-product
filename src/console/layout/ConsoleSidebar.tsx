import { useEffect } from 'react';
import * as Lucide from 'lucide-react';
import { CONSOLE_NAMES, consoleNav } from './consoleNav';
import type { ConsoleView } from './consoleNav';
import type { UserRoleKey } from '../../shared/services/authApi';

/**
 * The console's own navigation: a fixed rail from the large breakpoint up, a drawer below it. It is
 * separate from the hotel sidebar, which belongs to one property.
 */
export function ConsoleSidebar({
  role,
  active,
  onNavigate,
  open,
  onClose,
  onOpenThemes,
  badges = {},
}: {
  role: Exclude<UserRoleKey, 'STAFF' | 'POS'>;
  active: ConsoleView;
  onNavigate: (view: ConsoleView) => void;
  open: boolean;
  onClose: () => void;
  onOpenThemes: () => void;
  /** A count shown beside a menu item, such as the properties waiting for review. Zero shows nothing. */
  badges?: Partial<Record<ConsoleView, number>>;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open ? <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={onClose} aria-hidden="true" /> : null}
      <aside
        aria-label="Console navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-none flex-col border-r border-border bg-sidebar transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 pb-4 pt-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true">
              <Lucide.Crown size={16} />
            </span>
            <div className="min-w-0">
              <p className="font-brand truncate text-disp2 font-semibold leading-none text-ink">Hotel PMX</p>
              <p className="mt-1 text-label font-medium text-ink-secondary">{CONSOLE_NAMES[role].console}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-subtle hover:text-ink lg:hidden"
          >
            <Lucide.X size={16} />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label="Primary">
          <ul className="flex flex-col gap-0.5">
            {consoleNav(role).map(({ id, label, hint, icon: Icon }) => {
              // Adding a property is part of Properties.
              const selected = id === active || (id === 'properties' && active === 'new-property');
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(id)}
                    aria-current={selected ? 'page' : undefined}
                    className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      selected ? 'bg-primary/10 text-primary' : 'text-ink hover:bg-subtle'
                    }`}
                  >
                    <Icon size={16} className={`flex-none ${selected ? 'text-primary' : 'text-ink-secondary'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-medium">{label}</span>
                      <span className="block truncate text-micro text-ink-secondary">{hint}</span>
                    </span>
                    {(badges[id] ?? 0) > 0 ? (
                      <span className="tnum flex h-5 min-w-5 flex-none items-center justify-center rounded-md bg-primary px-2 text-micro font-semibold text-primary-foreground" aria-label={`${badges[id]} waiting`}>
                        {badges[id]}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={onOpenThemes}
            className="flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-label font-medium text-ink transition-colors hover:bg-subtle"
          >
            <Lucide.Palette size={16} className="text-primary" aria-hidden="true" />
            Theme colors
          </button>
        </div>
      </aside>
    </>
  );
}

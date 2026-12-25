import { useEffect } from 'react';
import * as Lucide from 'lucide-react';
import { CONSOLE_NAMES, consoleNav } from './consoleNav';
import type { ConsoleView } from './consoleNav';
import type { UserRoleKey } from '../../shared/services/authApi';
import { RailBrand } from '../../shared/components/layout/Rail';
import { Button } from '../../shared/components/ui/primitives';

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
        className={`pms-rail fixed inset-y-0 left-0 z-50 flex w-(--rail-w) flex-none flex-col transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <RailBrand
          subtitle={CONSOLE_NAMES[role].console}
          trailing={(
            <Button variant="bare" onClick={onClose} aria-label="Close menu" className="pms-icon-quiet lg:hidden">
              <Lucide.X size={16} />
            </Button>
          )}
        />

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="Primary">
          <ul className="flex flex-col gap-0.5">
            {consoleNav(role).map(({ id, label, icon: Icon }) => {
              // Adding a property is part of Properties.
              const selected = id === active || (id === 'properties' && active === 'new-property');
              return (
                <li key={id}>
                  <Button variant="bare"
                    onClick={() => onNavigate(id)}
                    aria-current={selected ? 'page' : undefined}
                    className="pms-nav-item"
                  >
                    <Icon size={18} className="flex-none" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {(badges[id] ?? 0) > 0 ? (
                      <span className="tnum flex h-5 min-w-5 flex-none items-center justify-center rounded-pill bg-primary px-2 text-label font-semibold text-primary-foreground" aria-label={`${badges[id]} waiting`}>
                        {badges[id]}
                      </span>
                    ) : null}
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border p-2">
          <Button variant="bare"
            onClick={onOpenThemes}
            className="pms-nav-item"
          >
            <Lucide.Palette size={18} aria-hidden="true" />
            Theme colours
          </Button>
        </div>
      </aside>
    </>
  );
}

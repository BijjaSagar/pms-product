import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { ErrorBoundary, AppCrashFallback, PanelCrashFallback } from '../../../shared/components/feedback/ErrorBoundary';
import { Toaster } from '../../../shared/components/feedback/Toaster';
import { ProfileMenu } from '../../../shared/components/layout/ProfileMenu';
import { SettingsBreadcrumb } from '../../../shared/components/layout/SettingsLayout';
import { IconButton } from '../../../shared/components/ui/primitives';
import { FullscreenToggle } from '../../../shared/components/layout/FullscreenToggle';
import { ChangePasswordDialog } from '../../../shared/features/auth/ChangePasswordDialog';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { useDismiss } from '../../../shared/hooks/useDismiss';
import { displayError } from '../../../shared/services/errors';
import { platformSettingsApi } from '../../../shared/services/platformSettingsApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { ThemeSwatcher } from '../../../shared/theme/ThemeSwatcher';
import { toast } from '../../../shared/utils/toast';
import { CONSOLE_NAMES } from '../../layout/consoleNav';
import { AreaPanel } from './PlatformSettingsPanels';
import { DepartmentsPanel } from './DepartmentsPanel';
import { SETTINGS_AREAS, isSettingsArea } from './settingsAreas';

export interface ShellNavGroup {
  title: string;
  items: Array<{ id: string; label: string; icon: Lucide.LucideIcon }>;
}

/** The last group of the one sidebar: what only the platform sets. */
const PLATFORM_GROUP: ShellNavGroup = { title: 'Platform Settings', items: SETTINGS_AREAS };

/** The property's departments and their permissions: the Super Super Admin's and its Relationship Manager's to set. */
const DEPARTMENTS_ID = 'departments';
const ACCESS_GROUP: ShellNavGroup = { title: 'Access', items: [{ id: DEPARTMENTS_ID, label: 'Departments', icon: Lucide.Network }] };

/**
 * What a Super Super Admin or a Relationship Manager gets when they open a property: every Property Settings section,
 * all editable, in a single sidebar. The Super Super Admin also gets the platform settings only they hold (OTA
 * channels and WhatsApp; `platformSettings`). Neither runs the hotel, so there are no reservations, guests, stays or
 * finance here. "Back to console" returns to their console.
 */
function Shell({
  propertyId,
  platformSettings,
  settingsGroups,
  renderSettings,
}: {
  propertyId: string;
  /** Adds the Platform Settings group (OTA channels, WhatsApp): the Super Super Admin's alone. */
  platformSettings: boolean;
  settingsGroups: ShellNavGroup[];
  renderSettings: (section: string, select: (section: string) => void) => ReactNode;
}) {
  const { me, logout, switchProperty } = useAuth();
  const groups = platformSettings ? [...settingsGroups, ACCESS_GROUP, PLATFORM_GROUP] : [...settingsGroups, ACCESS_GROUP];
  const names = CONSOLE_NAMES[me?.user.role === 'RM' ? 'RM' : 'SUPER_ADMIN'];
  const [active, setActive] = useState<string>(() => settingsGroups[0]?.items[0]?.id ?? SETTINGS_AREAS[0]!.id);
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [swatcherOpen, setSwatcherOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const dismissRef = useDismiss(closeMenu);

  // Only the Super Super Admin may read the platform settings; for anyone else the server refuses them.
  const summary = useApiResource(() => (platformSettings ? platformSettingsApi.summary(propertyId) : Promise.resolve(null)), [propertyId, platformSettings]);
  const propertyName = me?.user.propertyMemberships.find((m) => m.propertyId === propertyId)?.property.name ?? summary.data?.propertyName ?? 'Property';
  const currentLabel = groups.flatMap((group) => group.items).find((item) => item.id === active)?.label ?? 'Property settings';
  const select = (id: string) => {
    setActive(id);
    setNavOpen(false);
  };

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);

  const backToConsole = () =>
    void switchProperty(null).catch((cause: unknown) => toast('Could not leave the property', { detail: displayError(cause), tone: 'danger' }));
  const platformArea = platformSettings && isSettingsArea(active);

  return (
    <div className="pms-app-shell flex h-dvh min-h-0 bg-page text-ink">
      <a href="#platform-property-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[70] focus:rounded-control focus:border focus:px-4 focus:py-2 focus:text-body focus:font-semibold bg-surface border-border text-ink">
        Skip to main content
      </a>

      {navOpen ? <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" /> : null}
      <aside
        aria-label="Property settings navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-none flex-col border-r border-border bg-sidebar transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="border-b border-border px-4 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm" aria-hidden="true">
              <Lucide.Crown size={18} />
            </span>
            <div className="min-w-0">
              <p className="font-brand truncate text-disp2 font-bold leading-none tracking-tight text-ink">Hotel PMX</p>
              <p className="mt-1 text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">{names.console}</p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 rounded-lg bg-muted-surface px-3 py-2 text-label font-semibold text-ink">
            <Lucide.Building2 size={14} className="flex-none text-primary" aria-hidden="true" />
            <span className="truncate" title={propertyName}>{propertyName}</span>
          </p>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3" aria-label="Property settings">
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.title}>
                <p className="px-3 pb-1.5 text-micro font-bold uppercase tracking-[0.14em] text-ink-muted">{group.title}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map(({ id, label, icon: Icon }) => {
                    const selected = id === active;
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => select(id)}
                          aria-current={selected ? 'page' : undefined}
                          className={`relative flex min-h-[40px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-body transition-colors ${selected ? 'bg-primary/10 font-semibold text-primary' : 'font-medium text-ink-secondary hover:bg-muted-surface hover:text-ink'}`}
                        >
                          {selected ? <span className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full bg-primary" aria-hidden="true" /> : null}
                          <Icon size={16} strokeWidth={selected ? 2.3 : 1.9} className={`flex-none ${selected ? 'text-primary' : 'text-ink-muted'}`} aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="flex flex-col gap-0.5 border-t border-border p-3">
          <button type="button" onClick={backToConsole} className="flex min-h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-label font-semibold text-ink transition-colors hover:bg-muted-surface">
            <Lucide.ArrowLeft size={16} className="text-primary" aria-hidden="true" />
            Back to console
          </button>
          <button type="button" onClick={() => setSwatcherOpen(true)} className="flex min-h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-label font-semibold text-ink transition-colors hover:bg-muted-surface">
            <Lucide.Palette size={16} className="text-primary" aria-hidden="true" />
            Theme colors
          </button>
        </div>
      </aside>

      <div className="pms-app-column flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <header className="relative z-30 flex-none border-b border-border backdrop-blur-xl" style={{ background: 'color-mix(in srgb, var(--color-surface) 88%, transparent)', boxShadow: 'var(--shadow-sm)' }}>
          <div className="flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <IconButton onClick={() => setNavOpen(true)} aria-label="Open menu" className="flex-none lg:hidden">
                <Lucide.Menu size={20} />
              </IconButton>
              <h1 className="truncate text-title font-bold tracking-tight text-ink">
                {currentLabel}
                <span className="font-medium text-ink-muted"> · {propertyName}</span>
              </h1>
            </div>
            <div className="flex flex-none items-center gap-2 sm:gap-2.5">
              <FullscreenToggle />
              <ProfileMenu
                open={menuOpen}
                onToggle={() => setMenuOpen((open) => !open)}
                containerRef={menuOpen ? dismissRef : undefined}
                fullName={me?.user.fullName ?? names.role}
                email={me?.user.email ?? null}
                roleName={names.role}
                propertyName={propertyName}
                otherProperties={[]}
                onThemes={() => {
                  closeMenu();
                  setSwatcherOpen(true);
                }}
                onChangePassword={() => {
                  closeMenu();
                  setPasswordOpen(true);
                }}
                leave={{ label: 'Back to console', onSelect: () => { closeMenu(); backToConsole(); } }}
                onSwitchProperty={closeMenu}
                onSignOut={() => {
                  closeMenu();
                  void logout().catch((cause: unknown) => toast('Sign out failed', { detail: displayError(cause), tone: 'danger' }));
                }}
              />
            </div>
          </div>
        </header>

        <div data-app-scroll className="pms-app-scroll flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto">
          <main id="platform-property-main" tabIndex={-1} key={active} className="pms-animate-fade-in mx-auto w-full max-w-[1600px] flex-1 bg-page px-4 py-4 lg:px-6 lg:py-6 2xl:max-w-[1760px]">
            {active === DEPARTMENTS_ID ? (
              <div className="pms-page">
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <SettingsBreadcrumb group={ACCESS_GROUP.title} item={currentLabel} />
                  <DepartmentsPanel propertyId={propertyId} />
                </div>
              </div>
            ) : platformArea ? (
              // The same frame as the hotel's Settings screen: breadcrumb, then the section's own header and cards.
              <div className="pms-page">
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <SettingsBreadcrumb group={PLATFORM_GROUP.title} item={currentLabel} />
                  <AreaPanel area={active} propertyId={propertyId} summary={summary.data} error={summary.error} onRetry={summary.refresh} />
                </div>
              </div>
            ) : (
              renderSettings(active, select)
            )}
          </main>
          <footer className="border-t border-border bg-surface px-4 py-3.5 lg:px-6">
            <p className="tnum mx-auto w-full max-w-[1600px] text-label font-normal text-ink-secondary 2xl:max-w-[1760px]">Hotel PMX · {names.console} · Property settings</p>
          </footer>
        </div>
      </div>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ErrorBoundary resetKeys={[swatcherOpen]} onReset={() => setSwatcherOpen(false)} fallback={(reset) => <PanelCrashFallback reset={reset} onClose={() => setSwatcherOpen(false)} />}>
        <ThemeSwatcher open={swatcherOpen} onClose={() => setSwatcherOpen(false)} />
      </ErrorBoundary>
      <Toaster />
    </div>
  );
}

/**
 * `settingsGroups` and `renderSettings` are the hotel's Settings sections and screen, handed in by the app because
 * the console never imports the hotel side.
 */
export function PlatformPropertyShell(props: {
  propertyId: string;
  platformSettings: boolean;
  settingsGroups: ShellNavGroup[];
  renderSettings: (section: string, select: (section: string) => void) => ReactNode;
}) {
  return (
    <ErrorBoundary fallback={(reset) => <AppCrashFallback reset={reset} />}>
      <Shell {...props} />
    </ErrorBoundary>
  );
}

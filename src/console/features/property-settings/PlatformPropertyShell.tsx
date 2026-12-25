import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { ErrorBoundary, AppCrashFallback, PanelCrashFallback } from '../../../shared/components/feedback/ErrorBoundary';
import { Toaster } from '../../../shared/components/feedback/Toaster';
import { AppFooter, RailBrand, RailGroupLabel, SkipLink } from '../../../shared/components/layout/Rail';
import { ProfileMenu } from '../../../shared/components/layout/ProfileMenu';
import { Button, IconButton } from '../../../shared/components/ui/primitives';
import { FullscreenToggle } from '../../../shared/components/layout/FullscreenToggle';
import { ChangePasswordDialog } from '../../../shared/features/auth/ChangePasswordDialog';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { useDismiss } from '../../../shared/hooks/useDismiss';
import { displayError } from '../../../shared/services/errors';
import { platformSettingsApi } from '../../../shared/services/platformSettingsApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { pathOf, useAddress, useKeptScroll, useLanding, usePageTitle, useSection } from '../../../shared/navigation/address';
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
const PLATFORM_GROUP: ShellNavGroup = { title: 'Platform settings', items: SETTINGS_AREAS };

/** Where the sections live in the address: /property-settings/<section>. */
const HOME = 'property-settings';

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
  const { parts } = useAddress();
  const sections = groups.flatMap((group) => group.items);
  const [active, setActive] = useSection(sections[0]!.id, sections.map((item) => item.id));
  const scrollRef = useRef<HTMLDivElement>(null);
  useLanding(pathOf(HOME), parts[0] === HOME);
  useKeptScroll(scrollRef);
  usePageTitle(sections.find((item) => item.id === active)!.label);
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [swatcherOpen, setSwatcherOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const dismissRef = useDismiss(closeMenu);

  // Only the Super Super Admin may read the platform settings; for anyone else the server refuses them.
  const summary = useApiResource(() => (platformSettings ? platformSettingsApi.summary(propertyId) : Promise.resolve(null)), [propertyId, platformSettings]);
  const propertyName = me?.user.propertyMemberships.find((m) => m.propertyId === propertyId)?.property.name ?? summary.data?.propertyName ?? 'Property';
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
      <SkipLink to="platform-property-main" />

      {navOpen ? <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" /> : null}
      <aside
        aria-label="Property settings navigation"
        className={`pms-rail fixed inset-y-0 left-0 z-50 flex w-(--rail-w) flex-none flex-col transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <RailBrand subtitle={names.console} />

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="Property settings">
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <div key={group.title}>
                <RailGroupLabel>{group.title}</RailGroupLabel>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map(({ id, label, icon: Icon }) => {
                    const selected = id === active;
                    return (
                      <li key={id}>
                        <Button variant="bare"
                          onClick={() => select(id)}
                          aria-current={selected ? 'page' : undefined}
                          className="pms-nav-item"
                        >
                          <Icon size={18} className="flex-none" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{label}</span>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="flex flex-col gap-0.5 border-t border-border p-2">
          <Button variant="bare" onClick={backToConsole} className="pms-nav-item">
            <Lucide.ArrowLeft size={18} aria-hidden="true" />
            Back to console
          </Button>
          <Button variant="bare" onClick={() => setSwatcherOpen(true)} className="pms-nav-item">
            <Lucide.Palette size={18} aria-hidden="true" />
            Theme colours
          </Button>
        </div>
      </aside>

      <div className="pms-app-column flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <header className="relative z-30 flex-none border-b border-hairline bg-surface">
          <div className="flex h-(--bar-h) w-full items-center justify-between gap-2 px-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <IconButton onClick={() => setNavOpen(true)} aria-label="Open menu" className="flex-none lg:hidden">
                <Lucide.Menu size={20} />
              </IconButton>
              <p className="truncate text-title font-semibold text-ink">{propertyName}</p>
            </div>
            <div className="flex flex-none items-center gap-2">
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

        <div ref={scrollRef} data-app-scroll className="pms-app-scroll flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto">
          <main id="platform-property-main" tabIndex={-1} key={active} className="pms-animate-fade-in mx-auto w-full flex-1 bg-page p-3 sm:p-4">
            {active === DEPARTMENTS_ID ? (
              <div className="pms-page">
                <div className="pms-page">
                  <DepartmentsPanel propertyId={propertyId} />
                </div>
              </div>
            ) : platformArea ? (
              // The same frame as the hotel's Settings screen: breadcrumb, then the section's own header and cards.
              <div className="pms-page">
                <div className="pms-page">
                  <AreaPanel area={active} propertyId={propertyId} summary={summary.data} error={summary.error} onRetry={summary.refresh} />
                </div>
              </div>
            ) : (
              renderSettings(active, select)
            )}
          </main>
          <AppFooter>Hotel PMX · {names.console} · Property settings</AppFooter>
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

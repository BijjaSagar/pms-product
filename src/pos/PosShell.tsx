import { useEffect, useRef, useState } from 'react';
import * as Lucide from 'lucide-react';
import { FullscreenToggle } from '../shared/components/layout/FullscreenToggle';
import { AppCrashFallback, ErrorBoundary } from '../shared/components/feedback/ErrorBoundary';
import { Toaster } from '../shared/components/feedback/Toaster';
import { RailMark } from '../shared/components/layout/Rail';
import { ProfileMenu } from '../shared/components/layout/ProfileMenu';
import { PageTabs } from '../shared/components/ui/PageTabs';
import { useAuth } from '../shared/features/auth/AuthContext';
import { ActivityLogPage } from '../shared/features/activity-log/ActivityLogPage';
import { ChangePasswordDialog } from '../shared/features/auth/ChangePasswordDialog';
import { ThemeSwatcher } from '../shared/theme/ThemeSwatcher';
import { showDate, todayIso } from '../shared/utils/date';
import { pathOf, useAddress, useKeptScroll, useLanding, usePageTitle } from '../shared/navigation/address';
import { usePos } from './posContext';
import { PosHome } from './PosHome';
import { posHome, posViews, type PosView } from './posAccess';
import { PosApprovalsPage } from './PosApprovals';
import { PosBillingPage } from './PosBilling';
import { PosKitchenPage } from './PosKitchen';
import { PosMenu } from './PosMenu';
import { PosOrder } from './PosOrder';
import { PosPage } from './PosPage';
import { PosReportsPage } from './PosReports';
import { PosSettingsPage } from './PosSettings';
import { PosTeamPage } from './PosTeamPage';
import { PosTerminal } from './PosTerminal';
import { Button } from '../shared/components/ui/primitives';

const ICONS: Record<PosView, Lucide.LucideIcon> = {
  home: Lucide.LayoutDashboard,
  terminal: Lucide.Armchair,
  kitchen: Lucide.ChefHat,
  menu: Lucide.UtensilsCrossed,
  bills: Lucide.ReceiptIndianRupee,
  shifts: Lucide.BadgeCheck,
  reports: Lucide.ChartColumn,
  team: Lucide.Users,
  settings: Lucide.Settings,
  activity: Lucide.History,
};

/**
 * The point-of-sale interface: its own title bar and screens, without the hotel's side menu. Only POS accounts
 * come here, through their own sign-in.
 */
export function PosShell() {
  const { me, can, logout } = useAuth();
  const { tables, takeaways } = usePos();
  const views = posViews(can);
  /** The address holds the screen on show and the table it was opened for: /terminal/<table>. */
  const { parts, open, leave } = useAddress();
  const scrollRef = useRef<HTMLElement>(null);
  const [themes, setThemes] = useState(false);
  const [password, setPassword] = useState(false);
  const [profile, setProfile] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!profile) return;
    const outside = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setProfile(false);
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setProfile(false);
    document.addEventListener('mousedown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [profile]);
  // A role changed while signed in may have lost the screen on show.
  const known = views.find((entry) => entry.id === parts[0]);
  const view = known?.id ?? posHome(can);
  useLanding(pathOf(posHome(can)), known !== undefined);
  useKeptScroll(scrollRef);
  usePageTitle(known?.label ?? 'Point of sale');
  const go = (next: PosView, focusId?: string) => open(focusId ? pathOf(next, focusId) : pathOf(next));
  const membership = me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId);

  // An open order takes the whole width: its own menu categories replace the side rail.
  // A merged table opens the order of its main one.
  const focusId = tables.find((table) => table.id === parts[1])?.joinedTo ?? parts[1];
  const order = view === 'terminal' ? [...tables, ...takeaways].find((table) => table.id === focusId) : undefined;

  const page = {
    home: <PosHome go={go} />,
    terminal: (
      <PosPage title="Terminal" subtitle="Pick a table, take the order and send it to the kitchen">
        <PosTerminal onOpen={(tableId) => go('terminal', tableId)} />
      </PosPage>
    ),
    kitchen: (
      <PosPage title="Kitchen" subtitle="Tickets by station. The colour shows how long each has waited">
        <PosKitchenPage />
      </PosPage>
    ),
    menu: <PosMenu />,
    settings: <PosSettingsPage />,
    bills: <PosBillingPage focusId={focusId} />,
    shifts: <PosApprovalsPage />,
    reports: <PosReportsPage />,
    activity: <ActivityLogPage propertyId={me?.activePropertyId ?? undefined} />,
    team: (
      <PosPage title="POS team" subtitle="POS roles and the people in them">
        <PosTeamPage />
      </PosPage>
    ),
  }[view];

  return (
    <>
      <div className="flex h-dvh min-h-0 bg-page text-ink">
        <aside className={`pms-rail hidden w-26 flex-none flex-col items-center ${order ? '' : 'lg:flex'}`}>
          <div className="flex h-(--bar-h) w-full flex-none items-center justify-center border-b border-border">
            <RailMark />
          </div>
          <nav aria-label="Point of sale" className="no-scrollbar flex w-full flex-1 flex-col gap-1 overflow-y-auto px-2 py-2">
            {views.map((entry) => {
              const Icon = ICONS[entry.id];
              const selected = view === entry.id;
              return (
                <Button variant="bare"
                  key={entry.id}
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => go(entry.id)}
                  className="pms-nav-item !min-h-14 flex-none flex-col justify-center !gap-1 !px-1 !text-center !text-label leading-tight"
                >
                  <Icon size={22} aria-hidden="true" />
                  {entry.label}
                </Button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="relative z-30 flex-none border-b border-hairline bg-surface">
            <div className="flex h-(--bar-h) items-center justify-between gap-2 px-3 sm:px-4">
              <div className="min-w-0">
                <p className="truncate text-title font-semibold text-ink">{membership?.property.name}</p>
                <p className="truncate text-label text-ink-secondary">Point of sale · Business day {showDate(todayIso())}</p>
              </div>
              <div className="flex flex-none items-center gap-2">
                <FullscreenToggle />
                <ProfileMenu
                  open={profile}
                  onToggle={() => setProfile((open) => !open)}
                  containerRef={profileRef}
                  fullName={me?.user.fullName ?? ''}
                  email={me?.user.email ?? null}
                  roleName={membership?.role.name ?? 'POS'}
                  propertyName={membership?.property.name ?? null}
                  otherProperties={[]}
                  manager={membership?.property.relationshipManager ?? null}
                  onThemes={() => {
                    setProfile(false);
                    setThemes(true);
                  }}
                  onChangePassword={() => {
                    setProfile(false);
                    setPassword(true);
                  }}
                  onSwitchProperty={() => {}}
                  onSignOut={() => void logout()}
                />
              </div>
            </div>
          </header>

          {views.length > 1 && !order && (
            <div className="px-3 pt-2 sm:px-4 lg:hidden">
              <PageTabs tabs={views.map((entry) => ({ id: entry.id, label: entry.label, icon: ICONS[entry.id] }))} active={view} onChange={(id) => go(id)} label="Point of sale" idPrefix="pos" panelId="pos-panel" />
            </div>
          )}

          <main ref={scrollRef} id="pos-panel" className={`min-h-0 flex-1 overflow-y-auto overflow-x-clip ${order ? '' : 'p-3 sm:p-4'}`}>
            <ErrorBoundary resetKeys={[view]} fallback={(reset) => <AppCrashFallback reset={reset} />}>
              {order ? <PosOrder key={order.id} table={order} onBack={() => leave(pathOf('terminal'))} onMoved={(tableId) => open(pathOf('terminal', tableId), { replace: true })} onBill={(tableId) => go('bills', tableId)} /> : page}
            </ErrorBoundary>
          </main>
        </div>
        <ThemeSwatcher open={themes} onClose={() => setThemes(false)} />
        <ChangePasswordDialog open={password} onClose={() => setPassword(false)} />
        <Toaster />
      </div>
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import * as Lucide from 'lucide-react';
import { FullscreenToggle } from '../shared/components/layout/FullscreenToggle';
import { AppCrashFallback, ErrorBoundary } from '../shared/components/feedback/ErrorBoundary';
import { Toaster } from '../shared/components/feedback/Toaster';
import { ProfileMenu } from '../shared/components/layout/ProfileMenu';
import { PageTabs } from '../shared/components/ui/PageTabs';
import { useAuth } from '../shared/features/auth/AuthContext';
import { ActivityLogPage } from '../shared/features/activity-log/ActivityLogPage';
import { ChangePasswordDialog } from '../shared/features/auth/ChangePasswordDialog';
import { ThemeSwatcher } from '../shared/theme/ThemeSwatcher';
import { todayIso } from '../shared/utils/date';
import { usePos } from './posContext';
import { PosHome } from './PosHome';
import { posHome, posViews, type PosView } from './posAccess';
import { PosApprovalsPage } from './PosApprovals';
import { PosBillingPage } from './PosBilling';
import { PosKitchenPage } from './PosKitchen';
import { PosInventoryPage } from './inventory/PosInventory';
import { PosMenu } from './PosMenu';
import { PosOrder } from './PosOrder';
import { PosPage } from './PosPage';
import { PosReportsPage } from './PosReports';
import { PosSettingsPage } from './PosSettings';
import { PosSopPage } from './sop/PosSop';
import { PosTeamPage } from './PosTeamPage';
import { PosTerminal } from './PosTerminal';

const ICONS: Record<PosView, Lucide.LucideIcon> = {
  home: Lucide.LayoutDashboard,
  terminal: Lucide.Armchair,
  kitchen: Lucide.ChefHat,
  menu: Lucide.UtensilsCrossed,
  sop: Lucide.ClipboardCheck,
  inventory: Lucide.Package,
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
  /** The screen on show, and the table it was opened for. */
  const [target, setTarget] = useState<{ view: PosView; focusId?: string }>(() => ({ view: posHome(can) }));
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
  const view = views.some((entry) => entry.id === target.view) ? target.view : posHome(can);
  const go = (next: PosView, focusId?: string) => setTarget({ view: next, focusId });
  const membership = me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId);

  // An open order takes the whole width: its own menu categories replace the side rail.
  // A merged table opens the order of its main one.
  const focusId = tables.find((table) => table.id === target.focusId)?.joinedTo ?? target.focusId;
  const order = view === 'terminal' ? [...tables, ...takeaways].find((table) => table.id === focusId) : undefined;

  const page = {
    home: <PosHome go={go} />,
    terminal: (
      <PosPage icon={Lucide.Armchair} title="Terminal" subtitle="Pick a table, take the order and send it to the kitchen">
        <PosTerminal onOpen={(tableId) => go('terminal', tableId)} />
      </PosPage>
    ),
    kitchen: (
      <PosPage icon={Lucide.ChefHat} title="Kitchen" subtitle="Tickets by station. The colour shows how long each has waited">
        <PosKitchenPage />
      </PosPage>
    ),
    menu: <PosMenu />,
    sop: <PosSopPage />,
    inventory: <PosInventoryPage />,
    settings: <PosSettingsPage />,
    bills: <PosBillingPage focusId={focusId} />,
    shifts: <PosApprovalsPage />,
    reports: <PosReportsPage />,
    activity: <ActivityLogPage propertyId={me?.activePropertyId ?? undefined} />,
    team: (
      <PosPage icon={Lucide.Users} title="POS Team" subtitle="POS roles and the people in them">
        <PosTeamPage />
      </PosPage>
    ),
  }[view];

  return (
    <>
      <div className="flex h-dvh min-h-0 bg-page text-ink">
        <aside className={`hidden w-[92px] flex-none flex-col items-center border-r border-border ${order ? '' : 'lg:flex'}`} style={{ background: 'var(--color-sidebar)' }}>
          <div className="flex h-16 w-full flex-none items-center justify-center border-b border-border">
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-brand text-disp2 font-bold text-primary-foreground shadow-sm">
              T
            </span>
          </div>
          <nav aria-label="Point of sale" className="no-scrollbar flex w-full flex-1 flex-col gap-1 overflow-y-auto px-2 py-2">
            {views.map((entry) => {
              const Icon = ICONS[entry.id];
              const selected = view === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => go(entry.id)}
                  className={`flex min-h-[52px] w-full flex-none cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-center text-micro font-semibold leading-tight transition-colors ${
                    selected ? 'border-primary bg-primary/10 text-primary' : 'border-transparent text-ink-secondary hover:bg-muted-surface'
                  }`}
                >
                  <Icon size={19} aria-hidden="true" />
                  {entry.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className="relative z-30 flex-none border-b border-border backdrop-blur-xl"
            style={{ background: 'color-mix(in srgb, var(--color-surface) 88%, transparent)', boxShadow: 'var(--shadow-sm)' }}
          >
            <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-6 lg:px-8">
              <div className="min-w-0">
                <p className="truncate text-title font-bold text-ink">{membership?.property.name}</p>
                <p className="truncate text-label text-ink-secondary">Point of sale · Business day {todayIso()}</p>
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
            <div className="px-3 pt-3 lg:hidden">
              <PageTabs tabs={views.map((entry) => ({ id: entry.id, label: entry.label, icon: ICONS[entry.id] }))} active={view} onChange={(id) => go(id)} label="Point of sale" idPrefix="pos" panelId="pos-panel" />
            </div>
          )}

          <main id="pos-panel" className={`min-h-0 flex-1 overflow-y-auto overflow-x-clip ${order ? '' : 'px-3 py-4 sm:px-6 lg:px-8'}`}>
            <ErrorBoundary resetKeys={[view]} fallback={(reset) => <AppCrashFallback reset={reset} />}>
              {order ? <PosOrder key={order.id} table={order} onBack={() => go('terminal')} onMoved={(tableId) => go('terminal', tableId)} onBill={(tableId) => go('bills', tableId)} /> : page}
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

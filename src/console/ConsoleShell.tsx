import { useCallback, useRef, useState } from 'react';
import { ErrorBoundary, PanelCrashFallback } from '../shared/components/feedback/ErrorBoundary';
import { Toaster } from '../shared/components/feedback/Toaster';
import { Button } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { SetupWizard } from '../shared/features/property-setup/setup-wizard/SetupWizard';
import { ThemeSwatcher } from '../shared/theme/ThemeSwatcher';
import { useApiResource } from '../shared/services/useApiResource';
import { platformApi } from '../shared/services/platformApi';
import { PropertyReviewPage } from './features/onboarding/PropertyReviewPage';
import { ActivationKeysPage } from './features/approvals/ActivationKeysPage';
import { ApprovalsPage } from './features/approvals/ApprovalsPage';
import { ConsoleDashboard } from './features/dashboard/ConsoleDashboard';
import { OtaChannelsAdmin } from './features/ota-channels/OtaChannelsAdminPage';
import { OwnersPage } from './features/owners/OwnersPage';
import { CompanyUsersPage } from './features/owners/CompanyUsersPage';
import { PropertiesPage } from './features/properties/PropertiesPage';
import { UsersPage } from './features/users/UsersPage';
import { RmTasksPage } from './features/tasks/RmTasksPage';
import { ActivityLogPage } from '../shared/features/activity-log/ActivityLogPage';
import { TicketWorkspace } from '../shared/features/support/TicketWorkspace';
import { rmTaskApi } from '../shared/services/rmTaskApi';
import { ticketApi } from '../shared/services/ticketApi';
import { pathOf, useAddress, useKeptScroll, useLanding, usePageTitle } from '../shared/navigation/address';
import { ConsoleHeader } from './layout/ConsoleHeader';
import { ConsoleSidebar } from './layout/ConsoleSidebar';
import { CONSOLE_NAMES, consoleNav, consoleTitle } from './layout/consoleNav';
import type { ConsoleView } from './layout/consoleNav';
import { AppFooter, SkipLink } from '../shared/components/layout/Rail';
import { PageHeader } from '../shared/components/layout/PageHeader';

/**
 * Where the Super Super Admin, Relationship Managers and owners land after signing in: a dashboard, and the
 * owners, properties and people below them in the chain, with chrome that belongs to no property. Opening a
 * property hands over to the hotel workspace, and "Back to console" in its account menu returns.
 */
export function ConsoleShell() {
  const { me, logout, reload } = useAuth();
  const role = me?.user.role === 'RM' || me?.user.role === 'OWNER' || me?.user.role === 'SUPPORT' ? me.user.role : 'SUPER_ADMIN';
  // An owner with no property yet (one who has just signed up) starts in Add a property rather than an empty dashboard.
  const startInSetup = role === 'OWNER' && !!me?.user.ownerId && me.user.propertyMemberships.length === 0;
  const { parts, open, leave } = useAddress();
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const go = useCallback((next: ConsoleView) => {
    open(pathOf(next));
    setNavOpen(false);
  }, [open]);
  // Adding a property is at /new-property/<owner company>; every other page is in the side menu.
  const pages = consoleNav(role).map((item) => item.id);
  const newPropertyOwner = parts[0] === 'new-property' && pages.includes('properties') ? parts[1] : undefined;
  const named = newPropertyOwner ? 'new-property' : pages.find((id) => id === parts[0]);
  const home: ConsoleView = role === 'SUPPORT' ? 'tickets' : 'overview';
  const view: ConsoleView = named ?? home;
  const [swatcherOpen, setSwatcherOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // The platform owner sees how many properties are waiting for review next to Approvals; it is read again on every screen change.
  const waiting = useApiResource(() => (role === 'SUPER_ADMIN' ? platformApi.overview() : Promise.resolve(null)), [role, view]);

  // What needs attention: tickets nobody has taken (the desk and managers), or answered and waiting to be closed (owners).
  const ticketCount = useApiResource(
    () => (role === 'SUPER_ADMIN' ? Promise.resolve(null) : ticketApi.list()),
    [role, view],
  );
  const taskCount = useApiResource(() => (role === 'RM' ? rmTaskApi.list() : Promise.resolve(null)), [role, view]);
  const openTasks = (taskCount.data ?? []).filter((t) => t.status === 'OPEN').length;
  const tickets = ticketCount.data ?? [];
  const attention = role === 'OWNER' ? tickets.filter((t) => t.status === 'RESOLVED').length : tickets.filter((t) => t.status === 'OPEN' || t.status === 'ESCALATED').length;

  useLanding(startInSetup ? pathOf('new-property', me?.user.ownerId ?? '') : pathOf(home), named !== undefined);
  useKeptScroll(scrollRef);
  usePageTitle(consoleTitle(role, view));


  // An owner whose every property is still waiting for the platform (or was sent back) reaches nothing else until one is approved.
  const memberships = me?.user.propertyMemberships ?? [];
  const awaitingApproval = role === 'OWNER' && memberships.length > 0 && memberships.every((m) => m.property.status === 'PENDING_REVIEW' || m.property.status === 'REJECTED');
  if (awaitingApproval && view !== 'new-property') {
    return (
      <>
        <PropertyReviewPage />
        <Toaster />
      </>
    );
  }

  if (newPropertyOwner) {
    return (
      <>
        <SetupWizard
          ownerId={newPropertyOwner}
          exitAction={
            // An owner with nothing to go back to in the console leaves by signing out.
            startInSetup ? (
              <Button variant="ghost" onClick={() => void logout()}>
                Sign out
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => leave('/properties')}>
                Exit setup
              </Button>
            )
          }
          // The property now waits for approval. Read the account again first, so an owner with nothing else sees the
          // review screen, and one with an active property sees the new one in the list with its status.
          onDone={() => void reload().finally(() => leave('/properties'))}
        />
        <Toaster />
      </>
    );
  }

  return (
    <div className="pms-app-shell flex h-dvh min-h-0 bg-page text-ink">
      <SkipLink to="console-main" />
      <ConsoleSidebar
        role={role}
        active={view}
        onNavigate={go}
        open={navOpen}
        onClose={closeNav}
        onOpenThemes={() => setSwatcherOpen(true)}
        badges={{ approvals: waiting.data?.pendingApprovals ?? 0, tickets: attention, support: attention, tasks: openTasks }}
      />
      <div className="pms-app-column flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <ConsoleHeader role={role} onMenu={() => setNavOpen(true)} onOpenThemes={() => setSwatcherOpen(true)} />
        <div ref={scrollRef} data-app-scroll className="pms-app-scroll flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto">
          <main id="console-main" tabIndex={-1} key={view} className="pms-animate-fade-in mx-auto w-full flex-1 bg-page p-3 sm:p-4">
            {view === 'overview' ? <div className="mb-3"><PageHeader title={consoleTitle(role, view)} subtitle={consoleNav(role).find((item) => item.id === view)?.hint} /></div> : null}
            {view === 'overview' ? <ConsoleDashboard go={go} /> : null}
            {view === 'users' && role === 'SUPER_ADMIN' ? <UsersPage /> : null}
            {view === 'owners' && role === 'RM' ? <OwnersPage /> : null}
            {view === 'properties' ? (
              <PropertiesPage
                onAddProperty={(ownerId) => open(pathOf('new-property', ownerId))}
              />
            ) : null}
            {view === 'approvals' && role === 'SUPER_ADMIN' ? <ApprovalsPage /> : null}
            {view === 'keys' && role === 'SUPER_ADMIN' ? <ActivationKeysPage /> : null}
            {view === 'company-users' && role === 'OWNER' ? <CompanyUsersPage /> : null}
            {view === 'tickets' && role !== 'OWNER' ? <TicketWorkspace mode="desk" onChanged={ticketCount.refresh} /> : null}
            {view === 'support' && role === 'OWNER' ? <TicketWorkspace mode="raiser" onChanged={ticketCount.refresh} /> : null}
            {view === 'tasks' && role === 'RM' ? <RmTasksPage mode="rm" onChanged={taskCount.refresh} /> : null}
            {view === 'updates' && role === 'OWNER' ? <RmTasksPage mode="owner" /> : null}
            {view === 'otas' && role === 'SUPER_ADMIN' ? <OtaChannelsAdmin /> : null}
            {view === 'activity' ? <ActivityLogPage /> : null}
          </main>
          <AppFooter>Hotel PMX · {CONSOLE_NAMES[role].console}</AppFooter>
        </div>
      </div>
      <ErrorBoundary
        resetKeys={[swatcherOpen]}
        onReset={() => setSwatcherOpen(false)}
        fallback={(reset) => <PanelCrashFallback reset={reset} onClose={() => setSwatcherOpen(false)} />}
      >
        <ThemeSwatcher open={swatcherOpen} onClose={() => setSwatcherOpen(false)} />
      </ErrorBoundary>
      <Toaster />
    </div>
  );
}

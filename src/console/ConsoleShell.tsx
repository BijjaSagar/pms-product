import { useCallback, useEffect, useRef, useState } from 'react';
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
import { ActivityLogPage } from './features/activity-log/ActivityLogPage';
import { AuditPage } from './features/audit/AuditPage';
import { ConsoleDashboard } from './features/dashboard/ConsoleDashboard';
import { OtaChannelsAdmin } from './features/ota-channels/OtaChannelsAdminPage';
import { OwnersPage } from './features/owners/OwnersPage';
import { CompanyUsersPage } from './features/owners/CompanyUsersPage';
import { PropertiesPage } from './features/properties/PropertiesPage';
import { UsersPage } from './features/users/UsersPage';
import { RmTasksPage } from './features/tasks/RmTasksPage';
import { TicketWorkspace } from '../shared/features/support/TicketWorkspace';
import { rmTaskApi } from '../shared/services/rmTaskApi';
import { ticketApi } from '../shared/services/ticketApi';
import { ConsoleHeader } from './layout/ConsoleHeader';
import { ConsoleSidebar } from './layout/ConsoleSidebar';
import { CONSOLE_NAMES, consoleTitle } from './layout/consoleNav';
import type { ConsoleView } from './layout/consoleNav';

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
  const [view, setView] = useState<ConsoleView>(startInSetup ? 'new-property' : role === 'SUPPORT' ? 'tickets' : 'overview');
  // The owner company a property is being added to, while the wizard is open.
  const [newPropertyOwner, setNewPropertyOwner] = useState<string | null>(startInSetup ? (me?.user.ownerId ?? null) : null);
  const [navOpen, setNavOpen] = useState(false);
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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [view]);

  const go = useCallback((next: ConsoleView) => {
    setView(next);
    setNavOpen(false);
  }, []);
  const closeNav = useCallback(() => setNavOpen(false), []);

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

  if (view === 'new-property' && newPropertyOwner) {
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
              <Button variant="ghost" onClick={() => go('properties')}>
                Exit setup
              </Button>
            )
          }
          // The property now waits for approval. Read the account again first, so an owner with nothing else sees the
          // review screen, and one with an active property sees the new one in the list with its status.
          onDone={() => void reload().finally(() => go('properties'))}
        />
        <Toaster />
      </>
    );
  }

  return (
    <div className="pms-app-shell flex h-dvh min-h-0 bg-page text-ink">
      <a href="#console-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[70] focus:rounded-control focus:border focus:px-4 focus:py-2 focus:text-body focus:font-semibold bg-surface border-border text-ink">
        Skip to main content
      </a>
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
        <ConsoleHeader role={role} title={consoleTitle(role, view)} onMenu={() => setNavOpen(true)} onOpenThemes={() => setSwatcherOpen(true)} />
        <div ref={scrollRef} data-app-scroll className="pms-app-scroll flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto">
          <main id="console-main" tabIndex={-1} key={view} className="pms-animate-fade-in mx-auto w-full max-w-[1600px] flex-1 bg-page px-4 py-4 lg:px-6 lg:py-6 2xl:max-w-[1760px]">
            {view === 'overview' ? <ConsoleDashboard go={go} /> : null}
            {view === 'users' && role === 'SUPER_ADMIN' ? <UsersPage /> : null}
            {view === 'owners' && role === 'RM' ? <OwnersPage /> : null}
            {view === 'properties' ? (
              <PropertiesPage
                onAddProperty={(ownerId) => {
                  setNewPropertyOwner(ownerId);
                  setView('new-property');
                }}
              />
            ) : null}
            {view === 'approvals' && role === 'SUPER_ADMIN' ? <ApprovalsPage /> : null}
            {view === 'keys' && role === 'SUPER_ADMIN' ? <ActivationKeysPage /> : null}
            {view === 'company-users' && role === 'OWNER' ? <CompanyUsersPage /> : null}
            {view === 'tickets' && role !== 'OWNER' ? <TicketWorkspace mode="desk" onChanged={ticketCount.refresh} /> : null}
            {view === 'support' && role === 'OWNER' ? <TicketWorkspace mode="raiser" onChanged={ticketCount.refresh} /> : null}
            {view === 'tasks' && role === 'RM' ? <RmTasksPage mode="rm" onChanged={taskCount.refresh} /> : null}
            {view === 'updates' && role === 'OWNER' ? <RmTasksPage mode="owner" /> : null}
            {view === 'audit' ? <AuditPage /> : null}
            {view === 'otas' && role === 'SUPER_ADMIN' ? <OtaChannelsAdmin /> : null}
            {view === 'activity' && role === 'SUPER_ADMIN' ? <ActivityLogPage /> : null}
          </main>
          <footer className="border-t border-border bg-surface px-4 py-3.5 lg:px-6">
            <p className="tnum mx-auto w-full max-w-[1600px] text-label font-normal text-ink-secondary 2xl:max-w-[1760px]">
              Hotel PMX · {CONSOLE_NAMES[role].console}
            </p>
          </footer>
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

import { Suspense, lazy, useEffect } from 'react';
import { PageSkeleton, ShellSkeleton } from '../shared/components/feedback/Skeleton';
import { ThemeProvider } from '../shared/theme/ThemeContext';
import { Toaster } from '../shared/components/feedback/Toaster';
import { AuthProvider, useAuth } from '../shared/features/auth/AuthContext';
import { PropertyPickerPage } from '../customer/features/property-picker/PropertyPickerPage';
import { useAuthPage } from '../shared/features/auth/authPage';
import { AddressProvider } from '../shared/navigation/AddressProvider';
import { useAddress } from '../shared/navigation/address';
import { RailMark } from '../shared/components/layout/Rail';
import { useServerTheme } from '../shared/theme/useServerTheme';
import { HotelWorkspace } from '../customer/HotelWorkspace';
import { PosProvider } from '../pos/PosProvider';
import { InventoryProvider } from '../customer/features/inventory/InventoryProvider';
import { settingsNavGroups } from '../customer/features/settings/settingsNav';
import type { SettingsTab } from '../customer/features/settings/settingsNav';
import { AppCrashFallback, ErrorBoundary } from '../shared/components/feedback/ErrorBoundary';

const LoginPage = lazy(() => import('../shared/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../shared/features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('../shared/features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const ConsoleShell = lazy(() => import('../console/ConsoleShell').then((m) => ({ default: m.ConsoleShell })));
const PlatformPropertyShell = lazy(() => import('../console/features/property-settings/PlatformPropertyShell').then((m) => ({ default: m.PlatformPropertyShell })));
const PropertySettings = lazy(() => import('../customer/features/settings/SettingsPage').then((m) => ({ default: m.Settings })));
const PosShell = lazy(() => import('../pos/PosShell').then((m) => ({ default: m.PosShell })));
const PosHome = lazy(() => import('../pos/PosHome').then((m) => ({ default: m.PosHome })));
const ChangePasswordPage = lazy(() => import('../shared/features/auth/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })));

function AuthenticatedApp() {
  const { me, loading, can } = useAuth();
  const { page: authPage, go: setAuthPage } = useAuthPage();
  const { open } = useAddress();
  // Once signed in, the address of a signed-out page (/forgot-password) means nothing.
  const misplaced = me !== null && authPage !== 'login';
  useEffect(() => {
    if (misplaced) open('/', { replace: true });
  }, [misplaced, open]);
  useServerTheme(me ? `${me.user.id}:${me.activePropertyId ?? 'console'}` : null);

  if (loading) {
    return (
      <main className="flex h-dvh items-center justify-center bg-page text-ink">
        <p className="flex items-center gap-3 text-body text-ink-secondary" role="status">
          <RailMark />
          Connecting to Hotel PMX…
        </p>
      </main>
    );
  }

  if (!me) {
    return (
      <>
        <Suspense fallback={<div className="min-h-dvh bg-page" />}>
          {authPage === 'forgot' ? (
            <ForgotPasswordPage onSignIn={() => setAuthPage('login')} />
          ) : authPage === 'register' ? (
            <RegisterPage onSignIn={() => setAuthPage('login')} />
          ) : (
            <LoginPage onForgotPassword={() => setAuthPage('forgot')} onRegister={() => setAuthPage('register')} />
          )}
        </Suspense>
        {/* The shell mounts its own Toaster; the login page needs one for sign-in errors. */}
        <Toaster />
      </>
    );
  }

  // A password someone else set has to be replaced first; until then the server answers nothing else.
  if (me.user.mustChangePassword) {
    return (
      <>
        <Suspense fallback={<div className="min-h-dvh bg-page" />}>
          <ChangePasswordPage />
        </Suspense>
        <Toaster />
      </>
    );
  }

  // POS accounts have their own interface and nothing of the hotel's screens.
  if (me.user.role === 'POS' && me.activePropertyId) {
    return (
      <PosProvider key={`${me.user.id}:${me.activePropertyId}`}>
        <Suspense fallback={<ShellSkeleton rail="w-26" />}>
          <PosShell />
        </Suspense>
      </PosProvider>
    );
  }

  // The Super Super Admin, Relationship Managers and owners work from a console and open properties from it.
  if (me.user.role !== 'STAFF' && me.user.role !== 'POS' && !me.activePropertyId) {
    return (
      <ErrorBoundary fallback={(reset) => <AppCrashFallback reset={reset} />}>
        <Suspense fallback={<ShellSkeleton />}>
          <ConsoleShell />
        </Suspense>
      </ErrorBoundary>
    );
  }
  // Staff work at the property the server names (the picker shows only if they somehow have none).
  if (!me.activePropertyId) return <PropertyPickerPage />;

  // The Super Super Admin and Relationship Managers look after properties, they do not run them: inside a property
  // they get every Property Settings screen and none of the hotel's day-to-day screens. The platform settings (OTA
  // channels, WhatsApp) are the Super Super Admin's alone. Only the app composes the two sides.
  if (me.user.role === 'SUPER_ADMIN' || me.user.role === 'RM') {
    return (
      <InventoryProvider propertyId={me.activePropertyId}>
        <Suspense fallback={<ShellSkeleton />}>
          <PlatformPropertyShell
            propertyId={me.activePropertyId}
            platformSettings={me.user.role === 'SUPER_ADMIN'}
            settingsGroups={settingsNavGroups(can('staff.read'))}
            renderSettings={(section, select) => (
              <Suspense fallback={<PageSkeleton />}>
                {/* The shell's sidebar lists the sections, and only ever passes ids that came from that list. */}
                <PropertySettings embedded activeTab={section as SettingsTab} onTabChange={select} />
              </Suspense>
            )}
          />
        </Suspense>
      </InventoryProvider>
    );
  }

  // The POS screen is composed here: the hotel side does not import the POS side.
  return (
    <HotelWorkspace
      propertyId={me.activePropertyId}
      posDashboard={
        <PosProvider key={me.activePropertyId}>
          <PosHome />
        </PosProvider>
      }
    />
  );
}

function App() {
  return (
    <ThemeProvider>
      <AddressProvider>
        <AuthProvider>
          <AuthenticatedApp />
        </AuthProvider>
      </AddressProvider>
    </ThemeProvider>
  );
}

export default App;

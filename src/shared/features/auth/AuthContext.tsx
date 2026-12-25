import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { canOpenView, homeView, SERVER_VIEWS } from '../../config/navigation';
import type { NavItem, ViewId } from '../../config/navigation';
import { setActivePropertyId } from '../../services/propertyAccess';
import { isServerProperty } from '../../services/serverProperty';
import { hasSession } from '../../services/session';
import { toast } from '../../utils/toast';
import { authApi, type AuthMe } from '../../services/authApi';
import { useAddress } from '../../navigation/address';

interface AuthContextValue {
  me: AuthMe | null;
  loading: boolean;
  error: string | null;
  /** Set when a signed-in session could not be restored or continued; shown once on the sign-in page. */
  sessionNotice: string | null;
  login: (email: string, password: string) => Promise<void>;
  /** Creates an OWNER account and signs it in. */
  register: (name: string, email: string, password: string) => Promise<void>;
  /** Signs out; `message`, if given, is shown as a popup on the sign-in page that follows. */
  logout: (message?: SignOutMessage) => Promise<void>;
  /** A popup the sign-in page shows once after a sign-out that asked for one. */
  signOutMessage: SignOutMessage | null;
  dismissSignOutMessage: () => void;
  /** Opens a property, or (null) leaves the current one: console users return to their console, STAFF to Choose a property. */
  switchProperty: (propertyId: string | null) => Promise<void>;
  /** Reads the account again; resolves with it (null when signed out). */
  reload: () => Promise<AuthMe | null>;
  can: (permission: string) => boolean;
  /** The Super Super Admin, Relationship Managers and owners work from a console and open properties from it; staff work inside one property. */
  isConsoleUser: boolean;
  /** The Super Super Admin reaches every owner and property. */
  isSuperAdmin: boolean;
  /** Whether the hotel shell offers a view to this user. */
  canOpen: (view: ViewId) => boolean;
  /** The screen this user lands on: the dashboard, or the first one their department may open. */
  home: NavItem;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export interface SignOutMessage {
  title: string;
  detail: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { property: addressed, open, restart } = useAddress();
  const [me, setMe] = useState<AuthMe | null>(null);
  // Everything that sets the session also tells the data layer which property it is for, before any screen
  // below has a chance to ask for its data.
  const applyMe = useCallback((value: AuthMe | null) => {
    setActivePropertyId(value?.activePropertyId ?? null);
    setMe(value);
  }, []);
  // Start in the loading state when a saved session has to be read first, so a
  // reload does not flash the login page.
  const [loading, setLoading] = useState(hasSession);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [signOutMessage, setSignOutMessage] = useState<SignOutMessage | null>(null);
  const dismissSignOutMessage = useCallback(() => setSignOutMessage(null), []);

  useEffect(() => {
    if (!hasSession()) return;
    let active = true;

    const restoreSession = async () => {
      try {
        const session = await authApi.me();
        if (active) applyMe(session);
      } catch (cause) {
        // The saved session may name an account that is gone (data resets on reload): the
        // sign-in page then says why.
        if (active) setSessionNotice(cause instanceof Error ? cause.message : 'Could not restore your session.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void restoreSession();

    return () => {
      active = false;
    };
  }, [applyMe]);

  const reload = useCallback(async (): Promise<AuthMe | null> => {
    if (!me) return null;
    setError(null);
    try {
      const session = await authApi.me();
      applyMe(session);
      return session;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not load your session.';
      if (hasSession()) setError(message);
      else {
        applyMe(null);
        setSessionNotice(message);
      }
      return null;
    }
  }, [me, applyMe]);

  // Back and Forward can lead to a page of another property, or of the console: that one is opened first.
  const elsewhere = me !== null && addressed !== undefined && addressed !== me.activePropertyId;
  // One at a time: when Back is pressed again meanwhile, the account just read makes this look at the address again.
  const following = useRef(false);
  useEffect(() => {
    if (!elsewhere || following.current) return;
    following.current = true;
    const follow = async () => {
      try {
        await authApi.switchProperty(addressed);
        const session = await authApi.me();
        applyMe(session);
        // One they may no longer open: they get the first page of where they are instead.
        if (session.activePropertyId !== addressed) open('/', { replace: true });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not load your session.';
        if (hasSession()) {
          await authApi.switchProperty(me.activePropertyId);
          open('/', { replace: true });
          toast('Could not open the property', { detail: message, tone: 'danger' });
        } else {
          applyMe(null);
          setSessionNotice(message);
        }
      } finally {
        following.current = false;
      }
    };
    void follow();
  }, [elsewhere, addressed, me, applyMe, open]);

  // `loading` is not raised here: it swaps the sign-in page for a splash, which would throw away the
  // page's own error message when the sign-in fails. The page shows its own busy state instead.
  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    setSignOutMessage(null);
    setSessionNotice(null);
    try {
      await authApi.login(email, password);
      applyMe(await authApi.me());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in.');
      throw cause;
    }
  }, [applyMe]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    setError(null);
    setSessionNotice(null);
    await authApi.register(name, email, password);
    applyMe(await authApi.me());
  }, [applyMe]);

  const logout = useCallback(async (message?: SignOutMessage) => {
    try {
      await authApi.logout();
    } finally {
      setSignOutMessage(message ?? null);
      applyMe(null);
      restart();
    }
  }, [applyMe, restart]);

  const switchProperty = useCallback(async (propertyId: string | null) => {
    await authApi.switchProperty(propertyId);
    applyMe(await authApi.me());
    open('/');
  }, [applyMe, open]);

  // Changing the password lifts the must-change restriction, so the account is read again: it now includes the properties that were withheld until now.
  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await authApi.changePassword(currentPassword, newPassword);
    applyMe(await authApi.me());
  }, [applyMe]);

  const value = useMemo<AuthContextValue>(() => {
    const can = (permission: string) => me?.permissions.includes(permission) ?? false;
    const activeMembership = me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId);
    const isPropertyAdmin =
      me !== null &&
      (me.user.roleName === 'PROPERTY_ADMIN' || activeMembership?.role.key.toUpperCase() === 'PROPERTY_ADMIN');
    // The POS dashboard is shown only in the Property Admin role alongside all existing hotel views.
    const canOpen = (view: ViewId) =>
      (view !== 'pos-dashboard' || isPropertyAdmin) &&
      (!SERVER_VIEWS.has(view) || (me?.activePropertyId != null && isServerProperty(me.activePropertyId))) &&
      canOpenView(view, can);
    const home = homeView(canOpen);
    return {
      me,
      loading: loading || elsewhere,
      error,
      sessionNotice,
      login,
      register,
      logout,
      signOutMessage,
      dismissSignOutMessage,
      switchProperty,
      reload,
      can,
      isConsoleUser: me !== null && me.user.role !== 'STAFF' && me.user.role !== 'POS',
      isSuperAdmin: me?.user.role === 'SUPER_ADMIN',
      canOpen,
      home,
      changePassword,
    };
  }, [me, loading, elsewhere, error, sessionNotice, login, register, logout, signOutMessage, dismissSignOutMessage, switchProperty, reload, changePassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}

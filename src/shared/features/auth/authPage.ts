import { useCallback } from 'react';
import { pathOf, useAddress } from '../../navigation/address';

/** The hotel app's signed-out pages: Sign in, Create account and Forgot password. Everyone signs in on the same page. */
export type AuthPage = 'login' | 'register' | 'forgot';

const PATHS: Record<Exclude<AuthPage, 'login'>, string> = { register: 'register', forgot: 'forgot-password' };

/** The signed-out page the address names, and a way to move between them. Any other address asks to sign in first, and opens after that. */
export function useAuthPage(): { page: AuthPage; go: (page: AuthPage) => void } {
  const { parts, open } = useAddress();
  const page = parts[0] === PATHS.forgot ? 'forgot' : parts[0] === PATHS.register ? 'register' : 'login';
  const go = useCallback((next: AuthPage) => open(next === 'login' ? '/' : pathOf(PATHS[next])), [open]);
  return { page, go };
}

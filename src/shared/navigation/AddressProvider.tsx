import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getActivePropertyId } from '../services/propertyAccess';
import { hasSession } from '../services/session';
import { AddressContext, forgetPages, type Address, type AddressContextValue } from './address';

const decode = (part: string): string => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

const readAddress = (): Address => {
  const { id = 'first', property, given, from } = (window.history.state ?? {}) as Partial<Address>;
  return { id, property, given, from, parts: window.location.pathname.split('/').filter(Boolean).map(decode) };
};

let steps = 0;
const newId = (): string => `${Date.now().toString(36)}-${(steps += 1)}`;

/** Holds the address of the page on show. It wraps the whole app, the sign-in pages included. */
export function AddressProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState(readAddress);

  useEffect(() => {
    const onPop = () => setAddress(readAddress());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const open = useCallback<AddressContextValue['open']>((path, { given, replace = false } = {}) => {
    const now = readAddress();
    const here = window.location.pathname;
    const property = hasSession() ? getActivePropertyId() : undefined;
    if (!replace && path === here && property === now.property && JSON.stringify(given) === JSON.stringify(now.given)) return;
    const step = { id: newId(), property, given, from: replace ? now.from : here };
    if (replace) window.history.replaceState(step, '', path);
    else window.history.pushState(step, '', path);
    setAddress(readAddress());
  }, []);

  const back = useCallback((fallback: string) => {
    if (readAddress().from === undefined) open(fallback, { replace: true });
    else window.history.back();
  }, [open]);

  const leave = useCallback((path: string) => {
    if (readAddress().from === path) window.history.back();
    else open(path, { replace: true });
  }, [open]);

  const restart = useCallback(() => {
    forgetPages();
    window.history.replaceState({ id: newId() }, '', '/');
    setAddress(readAddress());
  }, []);

  const value = useMemo(() => ({ ...address, open, back, leave, restart }), [address, open, back, leave, restart]);
  return <AddressContext.Provider value={value}>{children}</AddressContext.Provider>;
}

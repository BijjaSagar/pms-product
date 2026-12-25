import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';

/**
 * Where the user is. The browser's own history holds it, so every page has an address and the Back and
 * Forward buttons move between pages. There is no router: each shell reads the first part as its page.
 */
export interface Address {
  /** One per step in the history, also when two steps show the same page. */
  id: string;
  /** The address in parts: `/settings/staff` is `['settings', 'staff']`. */
  parts: string[];
  /** The property the page belongs to, null for the console; undefined until a signed-in page has taken the step. */
  property?: string | null;
  /** What the page was opened with that the address does not show, such as a search or dates picked on the calendar. */
  given?: unknown;
  /** The page this one was opened from; undefined on the first page. */
  from?: string;
}

export interface AddressContextValue extends Address {
  /** Opens a page as a new step, or with `replace` in place of the current one. The page already on show is not opened twice. */
  open: (path: string, options?: { given?: unknown; replace?: boolean }) => void;
  /** Goes to the page before this one; `fallback` is for a page that was the first to open. */
  back: (fallback: string) => void;
  /** Leaves a page that is finished with, such as a saved form, so that Back does not return to it. */
  leave: (path: string) => void;
  /** Signing out: back to the root, with nothing remembered. */
  restart: () => void;
}

export const AddressContext = createContext<AddressContextValue | null>(null);

export function useAddress(): AddressContextValue {
  const value = useContext(AddressContext);
  if (!value) throw new Error('useAddress must be used within AddressProvider');
  return value;
}

export const pathOf = (...parts: string[]): string => `/${parts.map(encodeURIComponent).join('/')}`;

/** What each step's page looked like when it was left. It lasts until the tab is reloaded or the user signs out. */
const memory = new Map<string, Map<string, unknown>>();

const remember = (id: string, name: string, value: unknown): void => {
  const page = memory.get(id) ?? new Map<string, unknown>();
  memory.set(id, page.set(name, value));
};

export const forgetPages = (): void => memory.clear();

/** `useState` that comes back with the page: a tab, a filter or a page number is as it was after Back. `name` is unique within the page. */
export function useKept<T>(name: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const { id } = useAddress();
  const recall = (otherwise: T): T => (memory.get(id)?.has(name) ? (memory.get(id)!.get(name) as T) : otherwise);
  const [state, setState] = useState(() => ({ id, value: recall(initial) }));
  // The same screen can stay open from one step to the next, such as a list and the record opened from it.
  const current = state.id === id ? state : { id, value: recall(state.value) };
  if (current !== state) setState(current);

  useEffect(() => remember(id, name, current.value), [id, name, current.value]);

  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => setState((previous) => ({ ...previous, value: typeof next === 'function' ? (next as (value: T) => T)(previous.value) : next })),
    [],
  );
  return [current.value, set];
}

/** The section of the page on show, kept in the address after the page's own name (`/settings/staff`). `first` shows when the address names none. */
export function useSection<T extends string>(first: T, sections: readonly T[]): [T, (section: T) => void] {
  const { parts, open } = useAddress();
  const page = parts[0] ?? '';
  const section = sections.find((id) => id === parts[1]) ?? first;
  const show = useCallback((next: T) => open(next === first ? pathOf(page) : pathOf(page, next)), [open, page, first]);
  return [section, show];
}

/**
 * For a shell: an address it does not `know`, the root included, becomes its `home`, and the step is marked with the
 * property on show, so that Back can return to it from another property or from the console.
 */
export function useLanding(home: string, known: boolean): void {
  const { parts, property, given, open } = useAddress();
  const path = known ? pathOf(...parts) : home;
  const settled = known && property !== undefined;
  useEffect(() => {
    if (!settled) open(path, { given, replace: true });
  }, [settled, path, given, open]);
}

const USER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Starts each page at the top, and a page returned to where it was left. `box` is the shell's scrolling area. */
export function useKeptScroll(box: RefObject<HTMLElement | null>): void {
  const { id } = useAddress();
  useLayoutEffect(() => {
    const area = box.current;
    if (!area) return;
    const wanted = (memory.get(id)?.get('scroll') as number | undefined) ?? 0;
    area.scrollTo({ top: wanted });
    // The page may still be loading and too short: follow it as it grows, until it is there or the user moves.
    const growth = new ResizeObserver(() => {
      area.scrollTo({ top: wanted });
      if (area.scrollTop >= wanted - 1) growth.disconnect();
    });
    if (area.scrollTop < wanted - 1 && area.firstElementChild) growth.observe(area.firstElementChild);
    const stop = () => growth.disconnect();
    const onScroll = () => remember(id, 'scroll', area.scrollTop);
    USER_MOVES.forEach((move) => area.addEventListener(move, stop, { passive: true }));
    area.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stop();
      USER_MOVES.forEach((move) => area.removeEventListener(move, stop));
      area.removeEventListener('scroll', onScroll);
    };
  }, [id, box]);
}

/** Names the browser tab, and so the entries in the Back button's list, after the page. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Hotel PMX`;
    return () => {
      document.title = 'Hotel PMX';
    };
  }, [title]);
}

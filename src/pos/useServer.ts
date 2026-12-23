import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../shared/utils/toast';

/**
 * Asks the server for what a screen shows. `key` names what is asked for: when it changes the old answer is no longer
 * shown, while `reload` keeps it on the screen until the new one arrives.
 */
export function useServer<T>(key: string, ask: () => Promise<T>, everyMs?: number): { data?: T; problem?: string; reload: () => void } {
  const [answer, setAnswer] = useState<{ key: string; data?: T; problem?: string }>({ key: '' });
  const [round, setRound] = useState(0);
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  const reload = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    let current = true;
    latest.current().then(
      (data) => current && setAnswer({ key, data }),
      (error: Error) => current && setAnswer((before) => ({ key, data: before.key === key ? before.data : undefined, problem: error.message })),
    );
    return () => {
      current = false;
    };
  }, [key, round]);

  useEffect(() => {
    if (!everyMs) return;
    const timer = setInterval(reload, everyMs);
    window.addEventListener('focus', reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [everyMs, reload]);

  return answer.key === key ? { data: answer.data, problem: answer.problem, reload } : { reload };
}

/** Runs a change and says so when it is refused. */
export async function attempt(work: () => Promise<unknown>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    toast('Not saved', { detail: (error as Error).message, tone: 'danger' });
    return false;
  }
}

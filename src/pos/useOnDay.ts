import { useEffect, useRef, useState } from 'react';
import { toast } from '../shared/utils/toast';

/**
 * What `read` gives for a day, undefined until it arrives. Asked again whenever `refreshed` changes: pass something the
 * POS loads anew, so this keeps up with it. `read` must stay the same between renders.
 */
export function useOnDay<T>(date: string, refreshed: unknown, read: (date: string) => Promise<T>): T | undefined {
  const [answer, setAnswer] = useState<{ date: string; value: T }>();
  /** Said once, not every time the refresh fails. */
  const failing = useRef(false);

  useEffect(() => {
    let current = true;
    read(date).then(
      (value) => {
        if (!current) return;
        failing.current = false;
        setAnswer({ date, value });
      },
      (error: Error) => {
        if (!current || failing.current) return;
        failing.current = true;
        toast('The day could not be loaded', { detail: error.message, tone: 'danger' });
      },
    );
    return () => {
      current = false;
    };
  }, [date, refreshed, read]);

  return answer?.date === date ? answer.value : undefined;
}

import { useEffect, useRef, useState } from 'react';
import { displayError } from '../../../shared/services/errors';
import { AllowWithReasonDialog } from '../reservations/StayStepParts';
import { needsReason, withoutHint } from '../reservations/stayStep';

/** The time now, renewed every half minute, for what counts down. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * Runs one change at a time. A refusal a manager may go past asks for the reason and sends the change again with it;
 * any other refusal is `error`. Render `dialog` where the change is started.
 */
export function useDeskChange() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<{ problem: string; change: (reason?: string) => Promise<void> } | null>(null);
  const running = useRef(false);

  const run = async (change: (reason?: string) => Promise<void>, reason?: string): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await change(reason);
    } catch (caught) {
      const message = displayError(caught);
      if (!reason && needsReason(message)) setAsking({ problem: withoutHint(message), change });
      else setError(message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const dialog = asking ? (
    <AllowWithReasonDialog
      problem={asking.problem}
      onClose={() => setAsking(null)}
      onAllow={(reason) => {
        setAsking(null);
        void run(asking.change, reason);
      }}
    />
  ) : null;
  return { busy, error, setError, run, dialog };
}

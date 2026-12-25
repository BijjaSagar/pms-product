import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { IconButton } from '../ui/primitives';
import { toast } from '../../utils/toast';

/**
 * Puts the whole app into the browser's full screen mode (no tabs or address bar) and back. Esc also leaves it; the
 * button follows along through `fullscreenchange`. Hidden where the browser offers no full screen (e.g. iPhone Safari).
 */
export function FullscreenToggle() {
  const [active, setActive] = useState(() => typeof document !== 'undefined' && document.fullscreenElement !== null);

  useEffect(() => {
    const sync = () => setActive(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  if (typeof document === 'undefined' || !document.fullscreenEnabled) return null;

  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('Full screen is not available', { detail: 'Your browser did not allow it. Try again, or use F11.', tone: 'info' });
    }
  };

  const label = active ? 'Exit full screen' : 'Full screen';
  return (
    <IconButton
      variant="ghost"
      onClick={() => void toggle()}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`max-sm:!hidden border transition-colors ${active ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface text-ink'}`}
    >
      {active ? <Lucide.Minimize2 size={16} /> : <Lucide.Maximize2 size={16} />}
    </IconButton>
  );
}

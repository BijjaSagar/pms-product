import { useCallback, useEffect, useRef, useState } from 'react';
import * as Lucide from 'lucide-react';
import { dismissToast, snapshotToasts, subscribeToasts } from '../../utils/toast';
import type { ToastItem } from '../../utils/toast';
import { TONE_VARS } from '../../theme/tone';
import type { Tone } from '../../theme/tone';
import { Button, IconButton } from '../ui/primitives';

interface ToneConfig {
  icon: Lucide.LucideIcon;
  accentColor: string;
  borderColor: string;
  ringColor: string;
  tag: string;
}

function buildToneConfig(icon: Lucide.LucideIcon, label: string, tone: Tone): ToneConfig {
  const vars = TONE_VARS[tone];
  return {
    icon,
    accentColor: vars.text,
    borderColor: `color-mix(in srgb, ${vars.text} 32%, var(--color-border))`,
    ringColor: `color-mix(in srgb, ${vars.text} 14%, transparent)`,
    tag: label,
  };
}

const TOAST_CONFIG: Record<ToastItem['tone'], ToneConfig> = {
  success: buildToneConfig(Lucide.CheckCircle2, 'Success', 'success'),
  danger: buildToneConfig(Lucide.AlertCircle, 'Alert', 'danger'),
  warning: buildToneConfig(Lucide.AlertTriangle, 'Notice', 'warning'),
  info: buildToneConfig(Lucide.Sparkles, 'Update', 'info'),
};

interface ToastCardProps {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}

function ToastCard({ toast: t, onDismiss }: ToastCardProps) {
  const cfg = TOAST_CONFIG[t.tone] ?? TOAST_CONFIG.info;
  const Icon = cfg.icon;
  const duration = t.duration || 4500;

  const [isHovered, setIsHovered] = useState(false);
  const remainingRef = useRef(duration);
  const startTimeRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const startTimer = useCallback((ms: number) => {
    if (ms <= 0 || ms === Infinity) return;
    startTimeRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onDismiss(t.id);
    }, ms);
  }, [onDismiss, t.id]);

  useEffect(() => {
    startTimer(duration);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [duration, startTimer]);

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      const elapsed = Date.now() - startTimeRef.current;
      remainingRef.current = Math.max(800, remainingRef.current - elapsed);
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    startTimer(remainingRef.current);
  };

  return (
    <div
      // The list is already a polite live region; only errors interrupt, so others are not read twice.
      role={t.tone === 'danger' ? 'alert' : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group pointer-events-auto relative flex w-full overflow-hidden rounded-card border backdrop-blur-xl transition-colors duration-200 select-none ${
        t.isDismissing ? 'pms-toast-exit' : 'pms-toast-enter'
      }`}
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: cfg.borderColor,
        boxShadow: `var(--shadow-xl), 0 0 0 1px ${cfg.ringColor}`,
      }}
    >
      {/* Main content body */}
      <div className="relative flex flex-1 items-start gap-2 p-3 sm:p-3 pr-3">
        <Icon size={20} className="mt-0.5 flex-none" style={{ color: cfg.accentColor }} aria-hidden="true" />

        {/* Text Area */}
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center justify-between gap-2 pr-1">
            <h4
              className="text-body font-semibold leading-snug truncate text-ink"
            >
              {t.title}
            </h4>
            <span className="sr-only">{cfg.tag}</span>
          </div>

          {t.detail ? (
            <p
              className="mt-1 text-label leading-relaxed line-clamp-3 text-ink-secondary"
            >
              {t.detail}
            </p>
          ) : null}

          {/* Action button if specified */}
          {t.action ? (
            <div className="mt-1 flex items-center gap-2">
              <Button variant="secondary"
                type="button"
                onClick={() => {
                  void t.action?.onClick();
                  onDismiss(t.id);
                }}
                className="inline-flex items-center gap-2 transition-colors cursor-pointer bg-surface border-border text-ink"
              >
                <span>{t.action.label}</span>
                <Lucide.ArrowRight size={14} className="opacity-70" />
              </Button>
            </div>
          ) : null}
        </div>

        {/* Dismiss Button */}
        <IconButton variant="ghost"
          type="button"
          onClick={() => onDismiss(t.id)}
          aria-label="Dismiss notification"
          className="flex flex-none items-center justify-center transition-colors cursor-pointer text-ink-secondary"
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--color-ink)';
            e.currentTarget.style.backgroundColor = 'var(--color-hover-surface)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--color-ink-muted)';
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <Lucide.X size={16} />
        </IconButton>
      </div>

      {/* Sleek countdown progress bar at bottom */}
      {duration > 0 && duration !== Infinity ? (
        <div
          className="absolute bottom-0 inset-x-0 h-[2.5px] overflow-hidden"
          style={{ background: 'color-mix(in srgb, var(--color-ink) 7%, transparent)' }}
        >
          <div
            className="h-full rounded-full"
            style={{
              background: cfg.accentColor,
              animation: `pmsToastProgress ${duration}ms linear forwards`,
              animationPlayState: isHovered ? 'paused' : 'running',
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

interface ToasterProps {
  position?: 'bottom-right' | 'top-right' | 'bottom-center' | 'top-center';
}

export function Toaster({ position = 'bottom-right' }: ToasterProps) {
  const [list, setList] = useState<ToastItem[]>(() => snapshotToasts());
  useEffect(() => subscribeToasts(setList), []);

  // Dialogs open in the browser's top layer, so the list joins it, and rejoins with each new toast to stay in front.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!list.length || !box.current) return;
    if (box.current.matches(':popover-open')) box.current.hidePopover();
    box.current.showPopover();
  }, [list.length]);

  if (list.length === 0) return null;

  const positionClasses = {
    // Clear of the sticky footers (setup wizard, booking bar) so a toast never covers their buttons.
    'bottom-right': 'bottom-20 sm:bottom-20 right-4 sm:right-6 flex-col-reverse',
    'top-right': 'top-4 sm:top-6 right-4 sm:right-6 flex-col',
    'bottom-center': 'bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 flex-col-reverse',
    'top-center': 'top-4 sm:top-6 left-1/2 -translate-x-1/2 flex-col',
  }[position];

  return (
    <div
      ref={box}
      popover="manual"
      className={`fixed inset-auto z-[9999] m-0 flex overflow-visible border-0 bg-transparent p-0 w-[calc(100vw-32px)] sm:w-[390px] gap-2 pointer-events-none ${positionClasses}`}
      role="status"
      aria-live="polite"
    >
      {list.map((t) => (
        <ToastCard key={t.id} toast={t} onDismiss={dismissToast} />
      ))}
    </div>
  );
}

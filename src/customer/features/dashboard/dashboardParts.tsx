import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../../../shared/components/ui/primitives';

export function Empty({ icon: Icon, title, hint }: { icon: Lucide.LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-page/50 px-4 py-8 text-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted-surface text-ink-muted">
        <Icon size={17} aria-hidden="true" />
      </span>
      <p className="text-label font-semibold text-ink">{title}</p>
      <p className="max-w-xs text-label text-ink-muted">{hint}</p>
    </div>
  );
}

/** A dashboard card: gradient icon, title with a count, and an action link on the right. */
export function Panel({
  icon: Icon,
  gradient,
  title,
  count,
  subtitle,
  actionLabel,
  onAction,
  footer,
  children,
}: {
  icon: Lucide.LucideIcon;
  gradient: string;
  title: string;
  count: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  footer: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
      <div className="min-w-0">
        <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-divider pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr text-white shadow-xs ${gradient}`}>
              <Icon size={17} strokeWidth={2.4} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-title font-bold tracking-tight text-ink">{title}</h2>
                <span className="rounded-full border border-border bg-muted-surface px-1.5 py-px text-micro font-bold text-ink-secondary">
                  {count}
                </span>
              </div>
              <p className="mt-0.5 text-label text-ink-muted">{subtitle}</p>
            </div>
          </div>
          {actionLabel && onAction && (
            <Button variant="secondary" type="button" onClick={onAction} className="flex flex-none cursor-pointer items-center gap-1 transition-colors">
              <span>{actionLabel}</span>
              <Lucide.ArrowRight size={14} className="text-ink-secondary" />
            </Button>
          )}
        </div>
        {children}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3 text-label text-ink-secondary">
        <span>{footer}</span>
      </div>
    </section>
  );
}

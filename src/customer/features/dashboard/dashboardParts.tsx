import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../../../shared/components/ui/primitives';

export function Empty({ icon: Icon, title, hint }: { icon: Lucide.LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-page/50 px-4 py-8 text-center">
      <Icon size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
      <p className="text-label font-medium text-ink">{title}</p>
      <p className="max-w-xs text-label text-ink-secondary">{hint}</p>
    </div>
  );
}

/** A dashboard card: gradient icon, title with a count, and an action link on the right. */
export function Panel({
  icon: Icon,
  title,
  count,
  subtitle,
  actionLabel,
  onAction,
  footer,
  children,
}: {
  icon: Lucide.LucideIcon;
  title: string;
  count: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  footer: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col justify-between pms-card p-5">
      <div className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-divider pb-4">
          <div className="flex min-w-0 items-center gap-2">
            <Icon size={18} className="flex-none text-ink-secondary" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-title font-semibold text-ink">{title}</h2>
                <span className="tnum text-body text-ink-secondary">{count}</span>
              </div>
              <p className="mt-0.5 text-label text-ink-secondary">{subtitle}</p>
            </div>
          </div>
          {actionLabel && onAction && (
            <Button variant="secondary" type="button" onClick={onAction} className="flex flex-none cursor-pointer items-center gap-1 transition-colors">
              <span>{actionLabel}</span>
              <Lucide.ArrowRight size={16} className="text-ink-secondary" />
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

import type { ReactNode } from 'react';
import type * as Lucide from 'lucide-react';

/** The heading every POS screen carries, in the same style as the hotel's pages. */
export function PosPage({ icon: Icon, title, subtitle, action, children }: { icon: Lucide.LucideIcon; title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="pms-page text-label">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Icon size={21} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">{title}</h1>
            <p className="mt-0.5 text-label text-ink-secondary">{subtitle}</p>
          </div>
        </div>
        {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      {children}
    </div>
  );
}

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

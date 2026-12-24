import type { ReactNode } from 'react';
import type * as Lucide from 'lucide-react';

/** The heading every POS screen carries, in the same style as the hotel's pages. */
export function PosPage({ icon: Icon, title, subtitle, action, children }: { icon: Lucide.LucideIcon; title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="pms-page text-label">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <Icon size={20} className="flex-none text-ink-secondary" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="text-disp3 font-semibold leading-tight text-ink">{title}</h1>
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
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-page/50 px-4 py-8 text-center">
      <Icon size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
      <p className="text-label font-medium text-ink">{title}</p>
      <p className="max-w-xs text-label text-ink-secondary">{hint}</p>
    </div>
  );
}

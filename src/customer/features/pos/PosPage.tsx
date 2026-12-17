import type { ReactNode } from 'react';
import type * as Lucide from 'lucide-react';

/** The same page heading the hotel dashboard uses. */
export function PosPage({ icon: Icon, title, subtitle, children }: { icon: Lucide.LucideIcon; title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="pms-page text-label">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-warning-bg text-warning-text shadow-2xs">
          <Icon size={26} />
        </div>
        <div>
          <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-label text-ink-secondary">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

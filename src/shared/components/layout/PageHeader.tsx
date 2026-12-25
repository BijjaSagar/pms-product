import type { ReactNode } from 'react';

/** The top of every screen: the title, one line about it, and the page's actions at the far end. */
export function PageHeader({ title, subtitle, badge, action }: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** A status shown beside the title. */
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="pms-page-header">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h1>{title}</h1>
        {badge}
        {subtitle ? <div className="pms-page-subtitle text-label">{subtitle}</div> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

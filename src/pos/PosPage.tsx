import type { ReactNode } from 'react';
import { PageHeader } from '../shared/components/layout/PageHeader';

/** The heading every POS screen carries, in the same style as the hotel's pages. */
export function PosPage({ title, subtitle, action, children }: { title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="pms-page">
      <PageHeader title={title} subtitle={subtitle} action={action} />
      {children}
    </div>
  );
}

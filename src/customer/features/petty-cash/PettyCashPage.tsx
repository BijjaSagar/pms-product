import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Card } from '../../../shared/components/ui/display';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import type { PageTab } from '../../../shared/components/ui/PageTabs';
import { Button } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import type { SummaryItem } from '../../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { EntryKind } from '../../../shared/services/pettyCashApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { CategoriesPanel } from './CategoriesPanel';
import { EntriesPanel } from './EntriesPanel';
import { EntryDialog } from './EntryDialog';
import { KIND, money } from './pettyCashFormat';

type Tab = EntryKind | 'BOOK' | 'CATEGORIES';

const KINDS: EntryKind[] = ['CASH_IN', 'CASH_OUT', 'EXPENSE'];
const KIND_ICON: Record<EntryKind, Lucide.LucideIcon> = { CASH_IN: Lucide.ArrowDownToLine, CASH_OUT: Lucide.ArrowUpFromLine, EXPENSE: Lucide.ReceiptText };

/**
 * The property's petty cash: three sections (Cash In, Cash Out, Cash Expense) and the cash book that joins them.
 * Nothing to set up: the book starts empty and the expense categories come ready.
 */
export function PettyCash() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? null;
  const canRecord = can('petty-cash.record');
  const canManage = can('petty-cash.manage');

  const summary = useApiResource(() => (propertyId ? pettyCashApi.summary(propertyId) : Promise.resolve(null)), [propertyId]);
  const categories = useApiResource(() => (propertyId ? pettyCashApi.categories(propertyId) : Promise.resolve([])), [propertyId]);
  const employees = useApiResource(() => (propertyId && canRecord ? pettyCashApi.employees(propertyId) : Promise.resolve([])), [propertyId, canRecord]);
  const [tab, setTab] = useState<Tab>('CASH_IN');
  const [adding, setAdding] = useState<EntryKind | null>(null);
  const [revision, setRevision] = useState(0);

  if (!propertyId) return <Card><p className="text-label text-ink-secondary">Choose a property first.</p></Card>;
  const data = summary.data;
  if (summary.error && !data) {
    return (
      <Card>
        <p role="alert" className="text-label text-danger-text">Could not load petty cash: {summary.error}</p>
        <Button variant="secondary" className="mt-3" onClick={summary.refresh}>Try again</Button>
      </Card>
    );
  }
  if (!data) return <PageSkeleton />;

  const currency = data.currency;
  const changed = () => {
    summary.refresh();
    setRevision((n) => n + 1);
  };
  const items: SummaryItem[] = [
    { label: 'Cash in hand', value: money(data.balance, currency), hint: 'All entries so far', icon: Lucide.Wallet, tone: 'primary' },
    { label: 'Cash in today', value: money(data.cashIn, currency), hint: 'Sales, staff, bank', icon: Lucide.ArrowDownToLine, tone: 'success' },
    { label: 'Cash out today', value: money(data.cashOut, currency), hint: 'Handed to staff or bank', icon: Lucide.ArrowUpFromLine, tone: 'info' },
    { label: 'Expenses today', value: money(data.expenses, currency), hint: data.byCategory[0] ? `Most: ${data.byCategory[0].name}` : 'None yet', icon: Lucide.ReceiptText, tone: 'warning' },
  ];
  const tabs: PageTab<Tab>[] = [
    ...KINDS.map((kind) => ({ id: kind, label: KIND[kind].label, icon: KIND_ICON[kind] })),
    { id: 'BOOK', label: 'Cash book', icon: Lucide.BookOpen },
    ...(canManage ? [{ id: 'CATEGORIES' as const, label: 'Categories', icon: Lucide.Tags }] : []),
  ];
  const active = tabs.some((t) => t.id === tab) ? tab : 'CASH_IN';
  const addButton = (kind: EntryKind, primary = false) =>
    canRecord ? (
      <Button variant={primary ? 'primary' : 'secondary'} onClick={() => setAdding(kind)} icon={<Lucide.Plus size={14} />}>
        {KIND[kind].add}
      </Button>
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.Wallet size={20} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">Petty Cash</h1>
            <p className="mt-0.5 text-label text-ink-secondary">Cash in, cash out and expenses of this property.</p>
          </div>
        </div>
        {canRecord ? <div className="flex flex-wrap gap-2">{KINDS.map((kind) => <span key={kind}>{addButton(kind, kind === 'EXPENSE')}</span>)}</div> : null}
      </header>

      <SummaryStrip items={items} label="Petty cash today" columns="md:grid-cols-4" />

      <PageTabs label="Petty cash sections" idPrefix="petty-cash" panelId="petty-cash-panel" tabs={tabs} active={active} onChange={setTab} />

      <div id="petty-cash-panel" role="tabpanel" aria-labelledby={`petty-cash-tab-${active}`} className="min-w-0">
        {active === 'CATEGORIES' ? (
          <CategoriesPanel propertyId={propertyId} categories={categories.data ?? []} onChanged={categories.refresh} />
        ) : (
          <EntriesPanel
            key={active}
            propertyId={propertyId}
            currency={currency}
            today={data.today}
            kind={active === 'BOOK' ? undefined : active}
            revision={revision}
            canVoid={canManage}
            action={active === 'BOOK' ? null : addButton(active, true)}
            onChanged={summary.refresh}
          />
        )}
      </div>

      {adding ? (
        <EntryDialog
          kind={adding}
          onClose={() => setAdding(null)}
          onSaved={() => { setAdding(null); setTab(adding); changed(); }}
          propertyId={propertyId}
          currency={currency}
          today={data.today}
          balance={data.balance}
          nextNumber={data.nextNumbers[adding]}
          categories={categories.data ?? []}
          employees={employees.data}
        />
      ) : null}
    </div>
  );
}

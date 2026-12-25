import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Card } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import type { SummaryItem } from '../../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { EntryKind } from '../../../shared/services/pettyCashApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { CategoriesDialog } from './CategoriesDialog';
import { EntriesPanel } from './EntriesPanel';
import { EntryDialog } from './EntryDialog';
import { KIND, money } from './pettyCashFormat';
import { PageHeader } from '../../../shared/components/layout/PageHeader';

const KINDS: EntryKind[] = ['CASH_IN', 'CASH_OUT', 'EXPENSE'];

/**
 * The property's petty cash: Cash In, Cash Out and Cash Expense, all in one table. Nothing to set up: the book
 * starts empty and the expense categories come ready.
 */
export function PettyCash() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? null;
  const canRecord = can('petty-cash.record');
  const canManage = can('petty-cash.manage');

  const summary = useApiResource(() => (propertyId ? pettyCashApi.summary(propertyId) : Promise.resolve(null)), [propertyId]);
  const categories = useApiResource(() => (propertyId ? pettyCashApi.categories(propertyId) : Promise.resolve([])), [propertyId]);
  const employees = useApiResource(() => (propertyId && canRecord ? pettyCashApi.employees(propertyId) : Promise.resolve([])), [propertyId, canRecord]);
  const [editingCategories, setEditingCategories] = useState(false);
  const [adding, setAdding] = useState<EntryKind | null>(null);
  const [revision, setRevision] = useState(0);

  if (!propertyId) return <Card><p className="text-label text-ink-secondary">Choose a property first.</p></Card>;
  const data = summary.data;
  if (summary.error && !data) {
    return (
      <Card>
        <p role="alert" className="text-label text-danger-text">Could not load petty cash: {summary.error}</p>
        <Button variant="secondary" className="mt-2" onClick={summary.refresh}>Try again</Button>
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
    { label: 'Cash in hand', value: money(data.balance, currency), hint: 'All entries so far', tone: 'primary' },
    { label: 'Cash in today', value: money(data.cashIn, currency), hint: 'Sales, staff, bank', tone: 'success' },
    { label: 'Cash out today', value: money(data.cashOut, currency), hint: 'Handed to staff or bank', tone: 'info' },
    { label: 'Expenses today', value: money(data.expenses, currency), hint: data.byCategory[0] ? `Most: ${data.byCategory[0].name}` : 'None yet', tone: 'warning' },
  ];

  return (
    <div className="pms-page">
      <PageHeader
        title="Petty cash"
        subtitle="Cash in, cash out and expenses of this property"
        action={canRecord ? KINDS.map((kind) => (
          <Button key={kind} variant={kind === 'EXPENSE' ? 'primary' : 'secondary'} onClick={() => setAdding(kind)} icon={<Lucide.Plus size={16} />}>
            {KIND[kind].add}
          </Button>
        )) : null}
      />

      <SummaryStrip items={items} label="Petty cash today" />

      <EntriesPanel
        propertyId={propertyId}
        currency={currency}
        today={data.today}
        revision={revision}
        canVoid={canManage}
        action={canManage ? (
          <Button variant="secondary" onClick={() => setEditingCategories(true)} icon={<Lucide.Tags size={16} />}>Categories</Button>
        ) : null}
        onChanged={summary.refresh}
      />

      {adding ? (
        <EntryDialog
          kind={adding}
          onClose={() => setAdding(null)}
          onSaved={() => { setAdding(null); changed(); }}
          propertyId={propertyId}
          currency={currency}
          today={data.today}
          balance={data.balance}
          nextNumber={data.nextNumbers[adding]}
          categories={categories.data ?? []}
          employees={employees.data}
        />
      ) : null}
      {editingCategories ? (
        <CategoriesDialog propertyId={propertyId} categories={categories.data ?? []} onChanged={categories.refresh} onClose={() => setEditingCategories(false)} />
      ) : null}
    </div>
  );
}

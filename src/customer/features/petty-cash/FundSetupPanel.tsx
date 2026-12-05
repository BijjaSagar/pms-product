import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { Category, FundView } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { staffApi } from '../../../shared/services/staffApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { money, parseAmount } from './pettyCashFormat';

const errorText = (message: string | null) => (message ? <p role="alert" className="mt-2 text-label font-medium text-danger-text">{message}</p> : null);

/** The Owner's limits (DD4). Nobody else may change them, and the fund cannot open without them. */
function LimitsCard({ propertyId, fund, canSet, onSaved }: { propertyId: string; fund: FundView; canSet: boolean; onSaved: () => void }) {
  const [limit, setLimit] = useState(fund.voucherLimit ?? '');
  const [cap, setCap] = useState(fund.floatCap ?? '');
  const [low, setLow] = useState(fund.lowBalanceThreshold ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const voucherLimit = parseAmount(limit);
    const floatCap = parseAmount(cap);
    const lowBalance = low.trim() ? parseAmount(low) : null;
    if (!voucherLimit || !floatCap) return setError('Enter a voucher limit and a float cap, both more than zero.');
    if (low.trim() && lowBalance === null) return setError('The low-balance line must be an amount, or left empty.');
    setBusy(true);
    setError(null);
    try {
      await pettyCashApi.setLimits(propertyId, { voucherLimit, floatCap, lowBalanceThreshold: lowBalance });
      toast('Limits saved', { tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle title="Limits" subtitle={canSet ? 'Only you, the owner, can set these.' : 'Set by the owner.'} icon={Lucide.ShieldCheck} />
      {canSet ? (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={`Voucher limit (${fund.currency})`} required hint="Requests above it come to you.">
              <TextField inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} className="tnum" />
            </Field>
            <Field label={`Float cap (${fund.currency})`} required hint="Most cash the box may ever hold.">
              <TextField inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} className="tnum" />
            </Field>
            <Field label="Low-balance alert" hint="Empty: 20% of the float.">
              <TextField inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} className="tnum" />
            </Field>
          </div>
          {errorText(error)}
          <div className="mt-3 flex justify-end">
            <Button variant="primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save limits'}</Button>
          </div>
        </>
      ) : fund.status === 'NOT_SET_UP' ? (
        <p className="mt-3 text-label text-ink-secondary">The owner has not set the limits yet. The fund opens once they have.</p>
      ) : (
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            ['Voucher limit', money(fund.voucherLimit, fund.currency)],
            ['Float cap', money(fund.floatCap, fund.currency)],
            ['Low-balance alert', fund.lowBalanceThreshold ? money(fund.lowBalanceThreshold, fund.currency) : '20% of the float'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-control border border-border p-3">
              <dt className="text-label text-ink-secondary">{label}</dt>
              <dd className="tnum text-body font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

/** Opening the fund, or later changing the float or the person who holds the cash. */
function FundCard({ propertyId, fund, onSaved }: { propertyId: string; fund: FundView; onSaved: () => void }) {
  const staff = useApiResource(() => staffApi.list(propertyId), [propertyId]);
  const [floatAmount, setFloatAmount] = useState(fund.status === 'OPEN' ? fund.floatAmount : '');
  const [custodianId, setCustodianId] = useState(fund.custodian?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOpen = fund.status === 'OPEN';

  const save = async () => {
    const value = parseAmount(floatAmount);
    if (!value) return setError('Enter the float, more than zero.');
    if (!custodianId) return setError('Choose who holds the cash.');
    setBusy(true);
    setError(null);
    try {
      if (isOpen) await pettyCashApi.updateFund(propertyId, { floatAmount: value, custodianId });
      else await pettyCashApi.open(propertyId, { floatAmount: value, custodianId });
      toast(isOpen ? 'Fund updated' : 'Fund opened', { tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const people = (staff.data ?? []).filter((s) => s.isActive || s.id === custodianId);
  return (
    <Card>
      <CardTitle
        title={isOpen ? 'The fund' : 'Open the fund'}
        subtitle={isOpen ? 'Opened with a float. Top-ups bring it back to the float.' : 'Count the cash you start with and choose who holds it.'}
        icon={Lucide.Wallet}
        action={isOpen ? <Badge tone="success" dot>Open</Badge> : null}
      />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label={`Float (${fund.currency})`} required hint={`Up to ${money(fund.floatCap, fund.currency)}.`}>
          <TextField inputMode="decimal" value={floatAmount} onChange={(e) => setFloatAmount(e.target.value)} className="tnum" />
        </Field>
        <Field label="Who holds the cash" required error={staff.error ? `Could not load the staff: ${staff.error}` : undefined}>
          <SelectField value={custodianId} onChange={(e) => setCustodianId(e.target.value)}>
            <option value="">{staff.loading ? 'Loading…' : 'Choose…'}</option>
            {people.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.roleLabel}</option>)}
          </SelectField>
        </Field>
      </div>
      {errorText(error)}
      <div className="mt-3 flex justify-end">
        <Button variant="primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : isOpen ? 'Save changes' : 'Open the fund'}</Button>
      </div>
    </Card>
  );
}

function CategoriesCard({ propertyId, categories, onChanged }: { propertyId: string; categories: Category[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (label: string, work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      toast(label, { tone: 'success' });
      onChanged();
    } catch (cause) {
      toast('That did not work', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle title="Expense categories" subtitle="Each voucher is filed under one. Switched-off ones stay on old vouchers." icon={Lucide.Tags} />
      <ul className="mt-3 flex flex-col">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 border-b border-border py-2 last:border-b-0">
            <span className={`text-label font-medium ${c.isActive ? 'text-ink' : 'text-ink-muted line-through'}`}>{c.name}</span>
            <Button variant="link" disabled={busy} onClick={() => void run(c.isActive ? 'Category switched off' : 'Category switched on', () => pettyCashApi.updateCategory(propertyId, c.id, { isActive: !c.isActive }))}>
              {c.isActive ? 'Switch off' : 'Switch on'}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void run('Category added', () => pettyCashApi.addCategory(propertyId, name.trim())).then(() => setName(''));
        }}
      >
        <TextField value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category" className="flex-1" />
        <Button variant="secondary" type="submit" disabled={busy || !name.trim()} icon={<Lucide.Plus size={14} />}>Add</Button>
      </form>
    </Card>
  );
}

export function FundSetupPanel({
  propertyId,
  fund,
  categories,
  canSetLimits,
  canManage,
  onChanged,
}: {
  propertyId: string;
  fund: FundView;
  categories: Category[];
  canSetLimits: boolean;
  canManage: boolean;
  onChanged: () => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="flex flex-col gap-4">
        <LimitsCard key={fund.limitsSetAt ?? 'none'} propertyId={propertyId} fund={fund} canSet={canSetLimits} onSaved={onChanged} />
        {canManage && fund.status !== 'NOT_SET_UP' ? <FundCard key={`${fund.status}-${fund.floatAmount}-${fund.custodian?.id ?? ''}`} propertyId={propertyId} fund={fund} onSaved={onChanged} /> : null}
      </div>
      {canManage && fund.status !== 'NOT_SET_UP' ? <CategoriesCard propertyId={propertyId} categories={categories} onChanged={onChanged} /> : null}
    </div>
  );
}

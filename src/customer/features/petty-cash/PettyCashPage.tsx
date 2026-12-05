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
import { displayError } from '../../../shared/services/errors';
import { amount, pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { CashRequest, FundBrief, FundView } from '../../../shared/services/pettyCashApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { CountCashDialog } from './CountCashDialog';
import { FundSetupPanel } from './FundSetupPanel';
import { CountsPanel, LedgerPanel, ReplenishmentsPanel, RequestsTable, VouchersPanel } from './PettyCashPanels';
import { day, money } from './pettyCashFormat';
import { RaiseRequestDialog } from './RaiseRequestDialog';
import { RequestDrawer } from './RequestDrawer';

type Tab = 'open' | 'mine' | 'vouchers' | 'ledger' | 'counts' | 'topups' | 'setup';

const OPEN_STATUSES = new Set(['PENDING', 'PENDING_OWNER', 'APPROVED', 'PAID']);
const isFull = (fund: FundView | FundBrief): fund is FundView => 'balance' in fund;

function Strip({ fund }: { fund: FundView }) {
  const c = fund.currency;
  const count = fund.lastCount;
  const items: SummaryItem[] = [
    { label: 'Cash in hand', value: money(fund.balance, c), hint: `Float ${money(fund.floatAmount, c)}`, icon: Lucide.Wallet, tone: fund.alerts.some((a) => a.type === 'LOW_BALANCE') ? 'warning' : 'primary' },
    { label: 'Paid out today', value: money(fund.spentToday, c), hint: day(fund.today), icon: Lucide.Banknote, tone: 'info' },
    { label: 'Requests open', value: String(fund.waiting), hint: 'To approve or pay', icon: Lucide.Inbox, tone: fund.waiting > 0 ? 'warning' : 'neutral' },
    {
      label: 'Last count',
      value: count ? (amount(count.variance) === 0 ? 'Matched' : money(count.variance, c)) : 'None yet',
      hint: count ? `${day(count.date)} · ${count.countedBy}` : 'Count the box daily',
      icon: Lucide.Calculator,
      tone: !count ? 'neutral' : amount(count.variance) === 0 ? 'success' : 'danger',
    },
  ];
  return <SummaryStrip items={items} label="Petty cash today" columns="md:grid-cols-4" />;
}

/** T14: the property's petty cash. What shows follows the petty-cash permissions of the signed-in person. */
export function PettyCash() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? null;
  const canRequest = can('petty-cash.request');
  const canRead = can('petty-cash.read');
  const canManage = can('petty-cash.manage');
  const canPost = can('petty-cash.post');
  const canSetLimits = can('petty-cash.set-limits');

  const fundResource = useApiResource(() => (propertyId ? pettyCashApi.fund(propertyId) : Promise.resolve(null)), [propertyId]);
  const categories = useApiResource(() => (propertyId ? pettyCashApi.categories(propertyId) : Promise.resolve([])), [propertyId]);
  const requests = useApiResource(() => (propertyId ? pettyCashApi.requests(propertyId) : Promise.resolve([])), [propertyId]);
  const [tab, setTab] = useState<Tab>(canRead ? 'open' : 'mine');
  const [raising, setRaising] = useState(false);
  const [counting, setCounting] = useState(false);
  const [countRevision, setCountRevision] = useState(0);
  const [selected, setSelected] = useState<CashRequest | null>(null);

  if (!propertyId) return <Card><p className="text-label text-ink-secondary">Choose a property first.</p></Card>;
  const fund = fundResource.data;
  if (fundResource.error && !fund) {
    return (
      <Card>
        <p role="alert" className="text-label text-danger-text">Could not load petty cash: {fundResource.error}</p>
        <Button variant="secondary" className="mt-3" onClick={fundResource.refresh}>Try again</Button>
      </Card>
    );
  }
  if (!fund) return <PageSkeleton />;

  const full = isFull(fund) ? fund : null;
  const isOpen = fund.status === 'OPEN';
  const refreshAll = () => {
    fundResource.refresh();
    requests.refresh();
    categories.refresh();
  };
  const openRequest = async (requestId: string) => {
    try {
      setSelected(await pettyCashApi.request(propertyId, requestId));
    } catch (cause) {
      toast('Could not open the request', { detail: displayError(cause), tone: 'danger' });
    }
  };

  const all = requests.data ?? [];
  const mine = all.filter((r) => r.requestedBy === me?.user.id);
  const open = all.filter((r) => OPEN_STATUSES.has(r.status));
  const tabs: PageTab<Tab>[] = [
    ...(canRead ? [{ id: 'open' as const, label: 'Open requests', icon: Lucide.Inbox, badge: open.length || undefined }] : []),
    ...(canRequest ? [{ id: 'mine' as const, label: 'My requests', icon: Lucide.User }] : []),
    ...(canRead ? [
      { id: 'vouchers' as const, label: 'Vouchers', icon: Lucide.ReceiptText },
      { id: 'ledger' as const, label: 'Cash book', icon: Lucide.BookOpen },
      { id: 'counts' as const, label: 'Counts', icon: Lucide.Calculator },
      { id: 'topups' as const, label: 'Top-ups', icon: Lucide.ArrowDownToLine },
      { id: 'setup' as const, label: 'Setup', icon: Lucide.Settings2 },
    ] : []),
  ];
  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id ?? 'mine';

  const notice =
    fund.status === 'NOT_SET_UP'
      ? canSetLimits ? 'Set the limits to start. Then the Property Admin can open the fund.' : 'Petty cash is not set up yet: the owner sets the limits first.'
      : fund.status === 'NOT_OPEN'
        ? canManage ? 'The limits are set. Open the fund on Setup with the cash you start with.' : 'Petty cash is not open yet.'
        : null;

  const requestList = (rows: CashRequest[], empty: string) => {
    if (requests.error && !requests.data) return <p role="alert" className="py-6 text-center text-label text-danger-text">Could not load the requests: {requests.error}</p>;
    if (!requests.data) return <p className="py-6 text-center text-label text-ink-secondary">Loading…</p>;
    return <RequestsTable rows={rows} currency={fund.currency} onOpen={setSelected} empty={empty} />;
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.Wallet size={20} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">Petty Cash</h1>
            <p className="mt-0.5 text-label text-ink-secondary">
              {fund.voucherLimit ? `Requests up to ${money(fund.voucherLimit, fund.currency)} are approved here; above that, by the owner.` : 'Small cash spends, with a bill for each.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && isOpen ? (
            <Button variant="secondary" onClick={() => setCounting(true)} icon={<Lucide.Calculator size={14} />}>Count cash</Button>
          ) : null}
          {canRequest ? (
            <Button variant="primary" disabled={!isOpen} title={isOpen ? undefined : 'Petty cash is not open yet.'} onClick={() => setRaising(true)} icon={<Lucide.Plus size={14} />}>
              Ask for cash
            </Button>
          ) : null}
        </div>
      </header>

      {notice ? (
        <p role="status" className="rounded-control border border-border bg-warning-bg px-3 py-2 text-label text-warning-text">{notice}</p>
      ) : null}
      {full && isOpen ? <Strip fund={full} /> : null}
      {full?.alerts.length ? (
        <ul className="flex flex-col gap-2" aria-label="Alerts">
          {full.alerts.map((a) => (
            <li key={a.type} className="flex items-center gap-2 rounded-control border border-border bg-warning-bg px-3 py-2 text-label text-warning-text">
              <Lucide.TriangleAlert size={15} aria-hidden="true" />
              {a.message}
            </li>
          ))}
        </ul>
      ) : null}

      {tabs.length > 1 ? <PageTabs label="Petty cash sections" idPrefix="petty-cash" panelId="petty-cash-panel" tabs={tabs} active={active} onChange={setTab} /> : null}

      <div id="petty-cash-panel" role="tabpanel" aria-labelledby={`petty-cash-tab-${active}`} className="min-w-0">
        {active === 'open' ? <Card>{requestList(open, 'Nothing is waiting. New requests show up here.')}</Card> : null}
        {active === 'mine' ? <Card>{requestList(mine, isOpen ? 'You have not asked for cash yet.' : 'Petty cash is not open yet.')}</Card> : null}
        {active === 'vouchers' ? <VouchersPanel propertyId={propertyId} currency={fund.currency} canPost={canPost} onOpenRequest={(id) => void openRequest(id)} onPosted={requests.refresh} /> : null}
        {active === 'ledger' && full ? <LedgerPanel propertyId={propertyId} currency={fund.currency} today={full.today} /> : null}
        {active === 'counts' ? (
          <CountsPanel
            propertyId={propertyId}
            currency={fund.currency}
            revision={countRevision}
            action={canManage && isOpen ? <Button variant="secondary" onClick={() => setCounting(true)} icon={<Lucide.Calculator size={14} />}>Count cash</Button> : null}
          />
        ) : null}
        {active === 'topups' && full ? <ReplenishmentsPanel propertyId={propertyId} fund={full} canManage={canManage} canPost={canPost} onChanged={fundResource.refresh} /> : null}
        {active === 'setup' && full ? (
          <FundSetupPanel propertyId={propertyId} fund={full} categories={categories.data ?? []} canSetLimits={canSetLimits} canManage={canManage} onChanged={refreshAll} />
        ) : null}
      </div>

      {canRequest ? (
        <RaiseRequestDialog
          open={raising}
          onClose={() => setRaising(false)}
          onRaised={() => { setRaising(false); refreshAll(); setTab('mine'); }}
          propertyId={propertyId}
          currency={fund.currency}
          voucherLimit={fund.voucherLimit}
          categories={categories.data ?? []}
        />
      ) : null}
      {full && counting ? (
        <CountCashDialog
          open
          onClose={() => setCounting(false)}
          onCounted={() => { setCounting(false); setCountRevision((n) => n + 1); fundResource.refresh(); }}
          propertyId={propertyId}
          book={full.balance}
          currency={fund.currency}
        />
      ) : null}
      <RequestDrawer
        key={selected ? `${selected.id}-${selected.status}-${selected.attachments.length}` : 'none'}
        request={selected}
        onClose={() => setSelected(null)}
        onChanged={(next) => { setSelected(next); requests.refresh(); fundResource.refresh(); }}
        propertyId={propertyId}
        currency={fund.currency}
        categories={categories.data ?? []}
        canCorrect={canPost}
      />
    </div>
  );
}

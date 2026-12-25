import { isServerProperty } from '../../../shared/services/serverProperty';
import { useCallback, useEffect, useState } from 'react';
import { PanelLoadState, TableSkeletonRows } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import type { BadgeTone } from '../../../shared/utils/status';
import { Avatar, Badge, Card, TableContainer, TableActionBtn } from '../../../shared/components/ui/display';
import { Field, Pagination } from '../../../shared/components/ui/controls';
import { toast } from '../../../shared/utils/toast';
import type { NavTarget } from '../../../shared/config/navigation';
import { guestDirectoryApi, type GuestDirectoryRow } from '../../../shared/services/guestApi';
import { propertyApi } from '../../../shared/services/propertyApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import { formatCurrency } from '../../../shared/utils/currency';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { FilterToolbar } from '../../../shared/components/ui/FilterToolbar';
import { OpsError, OpsEmpty } from '../../../shared/components/ui/ops';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate } from '../../../shared/utils/date';
import { pathOf, useAddress, useKept } from '../../../shared/navigation/address';

const PAGE_SIZE = 6;
type Sort = 'name' | 'stays' | 'spent' | 'recent';

function tierTone(tier: string): BadgeTone {
  if (tier === 'VIP') return 'warning';
  if (tier === 'Gold') return 'info';
  if (tier === 'Regular') return 'success';
  return 'neutral';
}

function statusTone(status: string): BadgeTone {
  if (status === 'CONFIRMED') return 'success';
  if (status === 'CHECKED_IN') return 'info';
  if (status === 'CANCELLED' || status === 'NO_SHOW') return 'danger';
  return 'neutral';
}

const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase().replace('_', ' ');

/** "2026-10-14" -> "14 Oct 2026"; a guest who never stayed has no date. */
const formatDay = (iso: string | null) =>
  showDate(iso);

/** The reservations of one guest, loaded when the Stays tab opens. */
function StaysList({ propertyId, guestId, currency }: { propertyId: string; guestId: string; currency: string }) {
  const load = useCallback(() => guestDirectoryApi.stays(propertyId, guestId), [propertyId, guestId]);
  const resource = useApiResource(load, [propertyId, guestId]);
  if (resource.error) return <p role="alert" className="py-2 text-label text-danger-text">Could not load stays: {resource.error}</p>;
  if (!resource.data) return <PanelLoadState label="Loading stays" lines={3} />;
  if (resource.data.length === 0) return <p className="py-2 text-label text-ink-secondary">No reservations for this guest yet.</p>;
  return (
    <ul className="pms-rows">
      {resource.data.map((stay) => (
        <li key={stay.id} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-label font-medium text-ink">{stay.bookingCode}</span>
              <Badge tone={statusTone(stay.status)}>{statusLabel(stay.status)}</Badge>
            </p>
            <p className="text-label text-ink-secondary">
              {formatDay(stay.checkInDate)} – {formatDay(stay.checkOutDate)} · {stay.nights} {stay.nights === 1 ? 'night' : 'nights'}
              {stay.rooms ? ` · ${stay.rooms}` : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="tnum text-body font-semibold text-ink">{formatCurrency(Number(stay.totalAmount), stay.currencyCode || currency)}</p>
            <p className="tnum text-label text-ink-secondary">Paid {formatCurrency(Number(stay.paidAmount), stay.currencyCode || currency)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The advance payments recorded on one guest's reservations. */
function PaymentsList({ propertyId, guestId }: { propertyId: string; guestId: string }) {
  const load = useCallback(() => guestDirectoryApi.payments(propertyId, guestId), [propertyId, guestId]);
  const resource = useApiResource(load, [propertyId, guestId]);
  if (resource.error) return <p role="alert" className="py-2 text-label text-danger-text">Could not load payments: {resource.error}</p>;
  if (!resource.data) return <PanelLoadState label="Loading payments" lines={3} />;
  if (resource.data.length === 0) return <p className="py-2 text-label text-ink-secondary">No payments recorded for this guest.</p>;
  return (
    <ul className="pms-rows">
      {resource.data.map((payment, index) => (
        <li key={`${payment.reservationId}-${index}`} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-label font-medium text-ink">{payment.bookingCode}</p>
            <p className="text-label text-ink-secondary">
              {payment.method}
              {payment.reference ? ` · ${payment.reference}` : ''} · {formatDay(payment.recordedAt.slice(0, 10))}
            </p>
          </div>
          <p className="tnum text-body font-semibold text-ink">{formatCurrency(Number(payment.amount), payment.currencyCode)}</p>
        </li>
      ))}
    </ul>
  );
}

/** The do-not-accept list: everyone at the desk sees the reason, a manager decides. */
function DoNotAccept({ g, propertyId, onChanged }: { g: GuestDirectoryRow; propertyId: string; onChanged: () => void }) {
  const { can } = useAuth();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const manager = can('stay.override') && can('guest.update') && isServerProperty(propertyId);
  const save = async (value: string | null) => {
    setBusy(true);
    try {
      await guestDirectoryApi.setBlocked(propertyId, g.id, value);
      toast(value ? 'Guest is on the do-not-accept list' : 'Guest can book again', { detail: g.name, tone: 'success' });
      onChanged();
    } catch (error) {
      toast('Could not change the list', { detail: displayError(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };
  if (g.blockedReason) {
    return (
      <div className="pms-notice pms-notice-danger flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1"><strong>Do not accept:</strong> {g.blockedReason}</p>
        {manager ? <Button variant="secondary" disabled={busy} onClick={() => void save(null)}>Accept again</Button> : null}
      </div>
    );
  }
  if (!manager) return null;
  return asking ? (
    <div className="flex basis-full flex-wrap items-end gap-2">
      <Field label="Why does the hotel not accept this guest?" className="min-w-0 flex-1">
        <TextField autoFocus maxLength={450} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>Go back</Button>
      <Button variant="danger" disabled={busy || reason.trim().length < 3} onClick={() => void save(reason.trim())}>Do not accept</Button>
    </div>
  ) : <Button variant="secondary" onClick={() => setAsking(true)}>Do not accept this guest</Button>;
}

function GuestProfile({
  g,
  propertyId,
  currency,
  onClose,
  go,
  onSave,
  onChanged,
}: {
  g: GuestDirectoryRow;
  propertyId: string;
  currency: string;
  onClose: () => void;
  go: (t: NavTarget) => void;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
  onChanged: () => void;
}) {
  const [tab, setTab] = useKept<'overview' | 'stays' | 'payments' | 'notes'>('tab', 'overview');
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(g.phone ?? '');
  const [prefs, setPrefs] = useState(g.preferences ?? '');
  const money = (value: string) => (Number(value) > 0 ? formatCurrency(Number(value), currency) : '—');

  return (
    <div className="pms-page">
      <PageHeader
        title={g.name}
        subtitle={g.companyName ?? g.email ?? 'No company or email on file'}
        badge={<Badge tone={tierTone(g.tier)}>{g.tier}</Badge>}
        action={<>
          <Button variant="secondary" type="button" icon={<Lucide.ArrowLeft size={16} />} onClick={onClose}>Back</Button>
          <Button variant="secondary" type="button" onClick={() => go({ view: 'folios' })}>View folio</Button>
          <Button variant="primary" type="button" icon={<Lucide.Plus size={16} />} onClick={() => go({ view: 'new-reservation' })}>New booking</Button>
        </>}
      />
      {g.blockedReason ? <DoNotAccept key={g.blockedReason} g={g} propertyId={propertyId} onChanged={onChanged} /> : null}
      <SummaryStrip
        label="This guest in numbers"
        items={[
          { label: 'Stays', value: String(g.stayCount), hint: `${g.bookingCount} ${g.bookingCount === 1 ? 'booking' : 'bookings'} in all`, tone: 'primary' },
          { label: 'Last stay', value: formatDay(g.lastStayAt), hint: 'Day of departure', tone: 'neutral' },
          { label: 'Lifetime', value: money(g.lifetimeSpend), hint: 'Spent at this hotel', tone: 'neutral' },
          { label: 'Balance', value: money(g.outstandingBalance), hint: 'Still to pay', tone: Number(g.outstandingBalance) > 0 ? 'warning' : 'neutral' },
        ]}
      />
      <Card>
        <PageTabs
          label="Guest sections"
          idPrefix="guest"
          panelId="guest-panel"
          active={tab}
          onChange={setTab}
          tabs={[{ id: 'overview', label: 'Overview' }, { id: 'stays', label: 'Stays' }, { id: 'payments', label: 'Payments' }, { id: 'notes', label: 'Notes' }]}
        />
        <div id="guest-panel" role="tabpanel" aria-labelledby={`guest-tab-${tab}`}>
          {tab === 'overview' && (
            <>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                {[['Email', g.email ?? '—'], ['Phone', phone || '—'], ['Company', g.companyName ?? '—'], ['Preferences', prefs || '—']].map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="pms-label mb-1">{k}</dt>
                    <dd className="break-words text-body font-medium text-ink">
                      {editing && k === 'Phone' ? <TextField value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="Phone" />
                        : editing && k === 'Preferences' ? <TextField value={prefs} onChange={(e) => setPrefs(e.target.value)} aria-label="Preferences" />
                          : v}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="secondary" type="button" onClick={() => {
                  if (!editing) { setEditing(true); return; }
                  void onSave({ phone, preferences: prefs }).then(() => setEditing(false)).catch(() => undefined);
                }}>
                  {editing ? 'Save guest' : 'Edit guest'}
                </Button>
                {g.blockedReason ? null : <DoNotAccept g={g} propertyId={propertyId} onChanged={onChanged} />}
              </div>
            </>
          )}
          {tab === 'stays' && <StaysList propertyId={propertyId} guestId={g.id} currency={currency} />}
          {tab === 'payments' && <PaymentsList propertyId={propertyId} guestId={g.id} />}
          {tab === 'notes' && <p className="text-body text-ink">{g.internalNotes || 'No notes yet'}</p>}
        </div>
      </Card>
    </div>
  );
}

/** The guest list, or with `openId` one guest's profile. */
export function Guests({ initialQuery = '', openId, go }: { initialQuery?: string; openId: string | null; go: (t: NavTarget) => void }) {
  const { me } = useAuth();
  const { back, open } = useAddress();
  const toDirectory = () => back(pathOf('guests'));
  const openGuest = (id: string) => open(pathOf('guests', id));
  const propertyId = me?.activePropertyId ?? null;

  const [q, setQ] = useKept('query', initialQuery);
  const [search, setSearch] = useState(q.trim());
  const [sort, setSort] = useKept<Sort>('sort', 'name');
  const [page, setPage] = useKept('page', 0);

  // The search runs on the data layer, so wait for a pause in typing before asking.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const loadList = useCallback(
    async () =>
      propertyId
        ? guestDirectoryApi.list(propertyId, { search: search || undefined, sort, page: page + 1, pageSize: PAGE_SIZE })
        : { data: [], total: 0, page: 1, pageSize: PAGE_SIZE },
    [propertyId, search, sort, page],
  );
  const list = useApiResource(loadList, [propertyId, search, sort, page]);
  const rows = list.data?.data ?? [];
  const total = list.data?.total ?? 0;

  // Money in the directory is in the currency of the property.
  const loadCurrency = useCallback(
    async () => (propertyId ? (await propertyApi.get(propertyId).catch(() => null))?.defaultCurrency ?? null : null),
    [propertyId],
  );
  const currency = useApiResource(loadCurrency, [propertyId]).data ?? 'INR';

  const loadProfile = useCallback(
    () => (propertyId && openId ? guestDirectoryApi.get(propertyId, openId) : Promise.resolve(null)),
    [propertyId, openId],
  );
  const profileResource = useApiResource(loadProfile, [propertyId, openId]);
  const profile = profileResource.data;

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safe = Math.min(page, pages - 1);
  const noFilters = !search;

  if (openId && propertyId) {
    if (profileResource.error) {
      return (
        <Card>
          <p role="alert" className="text-label text-danger-text">Could not load this guest: {profileResource.error}</p>
          <Button variant="secondary" type="button" className="mt-2 w-full" onClick={toDirectory}>Back</Button>
        </Card>
      );
    }
    if (!profile) return <PanelLoadState label="Loading guest profile" />;
    return (
      <GuestProfile key={profile.id} g={profile} propertyId={propertyId} currency={currency} onClose={toDirectory} go={go} onChanged={() => { profileResource.refresh(); list.refresh(); }} onSave={async (patch) => {
          try {
            await guestDirectoryApi.update(propertyId, profile.id, patch);
            profileResource.refresh();
            list.refresh();
            toast('Guest saved', { detail: 'Guest profile updated.', tone: 'success' });
          } catch (error) {
            toast('Could not update guest', { detail: displayError(error), tone: 'danger' });
            throw error;
          }
        }} />
    );
  }

  return (
    <div className="pms-page">
      <PageHeader title="Guest directory" subtitle="Everyone who has booked or stayed here" />
      {list.error ? <OpsError message={`Could not load guests: ${list.error}`} onRetry={list.refresh} /> : null}
      <FilterToolbar ariaLabel="Find guests" onClear={() => { setQ(''); setSearch(''); setSort('name'); setPage(0); }} clearDisabled={!q && sort === 'name'}>
        <TextField type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} icon={<Lucide.Search size={16} aria-hidden="true" />} placeholder="Name, phone or email" aria-label="Search guests" className="col-span-2 sm:w-72" />
        <SelectField value={sort} onChange={(e) => { setSort(e.target.value as Sort); setPage(0); }} aria-label="Sort guests" className="col-span-2 sm:w-52">
          <option value="name">Sort: name</option>
          <option value="stays">Sort: most stays</option>
          <option value="spent">Sort: lifetime value</option>
          <option value="recent">Sort: latest stay</option>
        </SelectField>
      </FilterToolbar>
      <Card>
        {/* Phones: one row per guest, so nothing scrolls sideways */}
        <ul className="pms-rows md:hidden">
          {rows.map((g) => (
            <li key={g.id}>
              <Button variant="bare"
                onClick={() => openGuest(g.id)}
                aria-label={`View details for ${g.name}`}
                className="flex w-full cursor-pointer items-start gap-2 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Avatar name={g.name} size={24} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-body font-medium text-ink">{g.name}</span>
                    <Badge tone={tierTone(g.tier)}>{g.tier}</Badge>
                  </span>
                  {g.email ? <span className="block truncate text-label text-ink-secondary">{g.email}</span> : null}
                  {g.phone ? <span className="tnum block text-label text-ink-secondary">{g.phone}</span> : null}
                  {g.companyName ? <span className="block truncate text-label text-ink">{g.companyName}</span> : null}
                  <span className="mt-1 block text-label text-ink-secondary">
                    {g.stayCount === 0 ? 'No stay yet' : `${g.stayCount} ${g.stayCount === 1 ? 'stay' : 'stays'} · Last stay ${formatDay(g.lastStayAt)}`}
                  </span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
        {list.loading ? <div className="md:hidden"><PanelLoadState label="Loading guests" lines={4} /></div> : null}

        {/* Tablet and up: table; company and last stay appear from 1024px */}
          <TableContainer className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Guest name</TableHeaderCell>
                  <TableHeaderCell>Contact</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">Company</TableHeaderCell>
                  <TableHeaderCell>Tier</TableHeaderCell>
                  <TableHeaderCell className="text-right">Stays</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">Last stay</TableHeaderCell>
                  <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar name={g.name} size={24} />
                        <div className="pms-pair">
                          <span className="truncate font-medium text-ink">{g.name}</span>
                          <span className="text-label text-ink-secondary">{g.bookingCount} {g.bookingCount === 1 ? 'booking' : 'bookings'}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[16rem]">
                      <div className="pms-pair">
                        <span className="truncate text-ink">{g.email ?? g.phone ?? '—'}</span>
                        {g.email && g.phone ? <span className="tnum text-label text-ink-secondary">{g.phone}</span> : null}
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell"><span className="text-ink">{g.companyName ?? '—'}</span></TableCell>
                    <TableCell><Badge tone={tierTone(g.tier)}>{g.tier}</Badge></TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">{g.stayCount}</TableCell>
                    <TableCell className="hidden lg:table-cell"><span className="text-ink-secondary text-label">{formatDay(g.lastStayAt)}</span></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <TableActionBtn icon={Lucide.Eye} title={`View details for ${g.name}`} onClick={() => openGuest(g.id)} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {list.loading ? <TableSkeletonRows cols={7} /> : null}
              </TableBody>
            </Table>
          </TableContainer>

        {!list.loading && !list.error && rows.length === 0 ? (
          <OpsEmpty icon={Lucide.Users} title={!propertyId ? 'Choose a property to see its guests.' : noFilters ? 'No guests yet. Add the first one.' : 'No guests match.'} />
        ) : null}
        <div className="mt-2">
          <Pagination
            page={safe}
            totalPages={pages}
            onChange={setPage}
            summary={total === 0 ? '' : `Showing ${safe * PAGE_SIZE + 1} to ${Math.min((safe + 1) * PAGE_SIZE, total)} of ${total} guests`}
          />
        </div>
      </Card>
    </div>
  );
}

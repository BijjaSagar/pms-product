import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { UnsavedBar } from '../../../../shared/components/layout/SettingsLayout';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, IconButton, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { CalendarCellInput, CalendarDay, PriceSource, RatePlan, RestrictionInput } from '../../../../shared/services/rateApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { shiftDate } from '../../../../shared/utils/date';
import { toast } from '../../../../shared/utils/toast';
import { CALENDAR_DAYS, buildDateRange, formatAmount, formatDateRange, parseAmount } from './data';
import type { CalendarDate } from './types';

interface Props {
  propertyId: string;
  plans: RatePlan[];
  canEdit: boolean;
}

/** What has been typed for one day; a field left out is unchanged. */
interface DayDraft {
  amount?: string;
  minStay?: string;
  maxStay?: string;
  closedToArrival?: boolean;
  closedToDeparture?: boolean;
  stopSell?: boolean;
}
type Flag = 'closedToArrival' | 'closedToDeparture' | 'stopSell';

const SOURCE: Record<PriceSource, { label: string; dot: string }> = {
  BASE: { label: 'Base price', dot: 'bg-ink-disabled' },
  SEASON: { label: 'Season', dot: 'bg-warning-text' },
  DATED: { label: 'Set for this day', dot: 'bg-primary' },
  DERIVED: { label: 'From the plan it follows', dot: 'bg-info-text' },
};
const FLAGS: Array<{ key: Flag; label: string; short: string }> = [
  { key: 'closedToArrival', label: 'Closed to arrival', short: 'CTA' },
  { key: 'closedToDeparture', label: 'Closed to departure', short: 'CTD' },
  { key: 'stopSell', label: 'Stop sell', short: 'Stop sell' },
];
const stay = (value: number | null) => (value === null ? '' : String(value));
const STAY_INPUT = 'w-full text-center';

/**
 * The rate calendar of one plan and room category, 15 days at a time: the price of each night (and where it comes
 * from), the stay rules, arrival and departure closures, stop-sell and the rooms still free. Changes are saved
 * together; a blank price goes back to the base or season price.
 */
export function RateCalendarPanel({ propertyId, plans, canEdit }: Props) {
  const selling = plans.filter((plan) => plan.isActive);
  const [planId, setPlanId] = useState(selling[0]?.id ?? plans[0]?.id ?? '');
  const plan = plans.find((item) => item.id === planId);
  const [categoryId, setCategoryId] = useState(plan?.categories[0]?.roomCategoryId ?? '');
  const [start, setStart] = useState(BUSINESS_DATE);
  const [drafts, setDrafts] = useState<Record<string, DayDraft>>({});
  const [saving, setSaving] = useState(false);
  const dates = useMemo(() => buildDateRange(start), [start]);
  const end = dates[dates.length - 1]!.iso;

  const calendar = useApiResource(() => rateApi.calendar(propertyId, start, end, planId), [propertyId, start, end, planId]);
  const row = calendar.data?.rows.find((r) => r.roomCategoryId === categoryId);
  const dayOf = (iso: string): CalendarDay | undefined => row?.days.find((d) => d.date === iso);
  const dirty = Object.keys(drafts).length > 0;
  const editable = canEdit && !saving;

  const choosePlan = (id: string) => {
    setPlanId(id);
    setCategoryId(plans.find((item) => item.id === id)?.categories[0]?.roomCategoryId ?? '');
    setDrafts({});
  };
  const move = (days: number) => {
    if (dirty) {
      toast('Save or discard your changes first', { tone: 'warning' });
      return;
    }
    setStart(days === 0 ? BUSINESS_DATE : shiftDate(start, days));
  };
  const edit = (iso: string, patch: DayDraft) => setDrafts((current) => ({ ...current, [iso]: { ...current[iso], ...patch } }));

  const save = async () => {
    const cells: CalendarCellInput[] = [];
    for (const [iso, draft] of Object.entries(drafts)) {
      const cell: CalendarCellInput = { planId, roomCategoryId: categoryId, date: iso };
      if (draft.amount !== undefined) {
        const amount = parseAmount(draft.amount);
        if (draft.amount.trim() !== '' && amount === null) {
          toast('Enter a valid price', { detail: iso, tone: 'warning' });
          return;
        }
        cell.price = amount === null ? null : { amount };
      }
      const restriction: RestrictionInput = {};
      for (const key of ['minStay', 'maxStay'] as const) {
        const typed = draft[key];
        if (typed === undefined) continue;
        const value = typed.trim() === '' ? null : Number(typed);
        if (value !== null && (!Number.isInteger(value) || value < 1 || value > 365)) {
          toast('Stay lengths are 1 to 365 nights', { detail: iso, tone: 'warning' });
          return;
        }
        restriction[key] = value;
      }
      for (const { key } of FLAGS) if (draft[key] !== undefined) restriction[key] = draft[key];
      if (Object.keys(restriction).length > 0) cell.restriction = restriction;
      cells.push(cell);
    }
    setSaving(true);
    try {
      await rateApi.setCalendar(propertyId, cells);
      toast('Calendar saved', { detail: `${cells.length} day${cells.length === 1 ? '' : 's'} · ${plan?.name ?? ''}`, tone: 'success' });
      setDrafts({});
      calendar.refresh();
    } catch (cause) {
      toast('Could not save the calendar', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  if (plans.length === 0) {
    return <p className="px-4 py-12 text-center text-label text-ink-muted">Create a rate plan first. Its prices and restrictions are set here, day by day.</p>;
  }

  const priceText = (date: CalendarDate) => drafts[date.iso]?.amount ?? (dayOf(date.iso)?.source === 'DATED' ? String(Number(dayOf(date.iso)!.amount)) : '');
  const flag = (date: CalendarDate, key: Flag) => drafts[date.iso]?.[key] ?? dayOf(date.iso)?.restriction[key] ?? false;
  const stayText = (date: CalendarDate, key: 'minStay' | 'maxStay') => drafts[date.iso]?.[key] ?? stay(dayOf(date.iso)?.restriction[key] ?? null);

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="rate-calendar-title">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.CalendarDays size={18} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 id="rate-calendar-title" className="text-title font-bold tracking-tight text-ink">Rates & Restrictions</h2>
            <p className="mt-0.5 text-label text-ink-muted">Set a price or a rule for single days. Bookings on this plan follow these rules.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 xl:flex xl:items-end">
          <Field label="Rate plan">
            <SelectField value={planId} onChange={(event) => choosePlan(event.target.value)} disabled={dirty}>
              {plans.map((item) => (
                <option key={item.id} value={item.id}>{item.name} ({item.code}){item.isActive ? '' : ' · inactive'}</option>
              ))}
            </SelectField>
          </Field>
          <Field label="Room category">
            <SelectField value={categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={dirty}>
              {plan?.categories.map((c) => <option key={c.roomCategoryId} value={c.roomCategoryId}>{c.roomCategoryName}</option>)}
            </SelectField>
          </Field>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-control border border-border bg-muted-surface p-1">
          <IconButton variant="ghost" type="button" onClick={() => move(-CALENDAR_DAYS)} aria-label={`Previous ${CALENDAR_DAYS} days`}>
            <Lucide.ChevronLeft size={16} />
          </IconButton>
          <span className="min-w-[150px] text-center text-label font-semibold text-ink" aria-live="polite">{formatDateRange(start, end)}</span>
          <IconButton variant="ghost" type="button" onClick={() => move(CALENDAR_DAYS)} aria-label={`Next ${CALENDAR_DAYS} days`}>
            <Lucide.ChevronRight size={16} />
          </IconButton>
        </div>
        <Button variant="secondary" type="button" onClick={() => move(0)}>Today</Button>
        <ul className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-secondary sm:w-auto" aria-label="Where prices come from">
          {(Object.keys(SOURCE) as PriceSource[]).map((source) => (
            <li key={source} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${SOURCE[source].dot}`} aria-hidden="true" />
              {SOURCE[source].label}
            </li>
          ))}
        </ul>
      </div>

      {calendar.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load the calendar: {calendar.error}</p>
      ) : !row ? (
        <p className="py-10 text-center text-label text-ink-muted">{calendar.data === null ? 'Loading the calendar…' : 'This plan sells no room category yet.'}</p>
      ) : (
        <>
          {/* Wide screens: one column per day. */}
          <div className="pms-table-scroll hidden w-full min-w-0 md:block">
            <table className="pms-matrix-table w-full min-w-[1080px] border-collapse text-label">
              <thead>
                <tr>
                  <th className="sticky left-0 z-20 min-w-[150px] border-r border-divider bg-surface px-3 py-2 text-left text-micro font-bold uppercase tracking-wider text-ink-muted">Day</th>
                  {dates.map((date) => (
                    <th key={date.iso} className={`min-w-[64px] border-r border-divider px-1 py-2 text-center ${date.isWeekend ? 'bg-muted-surface' : ''}`}>
                      <span className="block font-medium text-ink-muted">{date.weekday}</span>
                      <span className={`block font-bold ${date.iso === BUSINESS_DATE ? 'text-primary' : 'text-ink'}`}>{date.day}</span>
                      <span className="block font-medium text-ink-muted">{date.month}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-divider">
                  <th scope="row" className="sticky left-0 z-10 border-r border-divider bg-surface px-3 py-2 text-left font-semibold text-ink">Price</th>
                  {dates.map((date) => {
                    const day = dayOf(date.iso);
                    return (
                      <td key={date.iso} className="border-r border-divider p-1 text-center">
                        <TextField
                          type="number"
                          min={0}
                          step={50}
                          inputMode="decimal"
                          disabled={!editable}
                          value={priceText(date)}
                          placeholder={formatAmount(day?.amount ?? null)}
                          onChange={(event) => edit(date.iso, { amount: event.target.value })}
                          aria-label={`Price on ${date.weekday} ${date.day} ${date.month}`}
                          className="w-full px-1 text-center"
                        />
                        {day?.source ? <span className={`mx-auto mt-1 block h-1.5 w-1.5 rounded-full ${SOURCE[day.source].dot}`} title={SOURCE[day.source].label} /> : null}
                      </td>
                    );
                  })}
                </tr>
                {(['minStay', 'maxStay'] as const).map((key) => (
                  <tr key={key} className="border-t border-divider">
                    <th scope="row" className="sticky left-0 z-10 border-r border-divider bg-surface px-3 py-2 text-left font-medium text-ink-secondary">{key === 'minStay' ? 'Minimum stay' : 'Maximum stay'}</th>
                    {dates.map((date) => (
                      <td key={date.iso} className="border-r border-divider p-1">
                        <TextField
                          type="number"
                          min={1}
                          max={365}
                          disabled={!editable}
                          value={stayText(date, key)}
                          placeholder="—"
                          onChange={(event) => edit(date.iso, { [key]: event.target.value })}
                          aria-label={`${key === 'minStay' ? 'Minimum' : 'Maximum'} stay on ${date.day} ${date.month}`}
                          className={STAY_INPUT}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
                {FLAGS.map(({ key, label }) => (
                  <tr key={key} className="border-t border-divider">
                    <th scope="row" className="sticky left-0 z-10 border-r border-divider bg-surface px-3 py-2 text-left font-medium text-ink-secondary">{label}</th>
                    {dates.map((date) => (
                      <td key={date.iso} className={`border-r border-divider p-1 text-center ${flag(date, key) ? 'bg-danger-bg' : ''}`}>
                        <Checkbox checked={flag(date, key)} disabled={!editable} onChange={(event) => edit(date.iso, { [key]: event.target.checked })} aria-label={`${label} on ${date.day} ${date.month}`} />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-divider">
                  <th scope="row" className="sticky left-0 z-10 border-r border-divider bg-surface px-3 py-2 text-left font-medium text-ink-secondary">Rooms free</th>
                  {dates.map((date) => (
                    <td key={date.iso} className="tnum border-r border-divider px-1 py-2 text-center font-semibold text-ink-secondary">{dayOf(date.iso)?.freeRooms ?? '—'}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Phones: one card per day. */}
          <div className="grid gap-2 md:hidden">
            {dates.map((date) => {
              const day = dayOf(date.iso);
              return (
                <article key={date.iso} className="rounded-control border border-border bg-surface p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-label font-semibold text-ink">
                      {date.weekday}, {date.month} {date.day}
                      {date.iso === BUSINESS_DATE ? <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-micro font-bold text-primary">Today</span> : null}
                    </span>
                    <span className="tnum text-micro font-semibold text-ink-secondary">{day?.freeRooms ?? '—'} free</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label={day?.source ? `Price · ${SOURCE[day.source].label}` : 'Price'} className="col-span-3">
                      <TextField type="number" min={0} step={50} inputMode="decimal" disabled={!editable} value={priceText(date)} placeholder={formatAmount(day?.amount ?? null)} onChange={(event) => edit(date.iso, { amount: event.target.value })} />
                    </Field>
                    <Field label="Min stay">
                      <TextField type="number" min={1} max={365} disabled={!editable} value={stayText(date, 'minStay')} placeholder="—" onChange={(event) => edit(date.iso, { minStay: event.target.value })} />
                    </Field>
                    <Field label="Max stay">
                      <TextField type="number" min={1} max={365} disabled={!editable} value={stayText(date, 'maxStay')} placeholder="—" onChange={(event) => edit(date.iso, { maxStay: event.target.value })} />
                    </Field>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-divider pt-3">
                    {FLAGS.map(({ key, label, short }) => (
                      <Checkbox key={key} label={short} checked={flag(date, key)} disabled={!editable} onChange={(event) => edit(date.iso, { [key]: event.target.checked })} aria-label={`${label} on ${date.month} ${date.day}`} />
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="pms-helper">The grey figure in an empty price box is the price that day already has. Clearing a price you set for a day returns it to that price.</p>
        </>
      )}
      {canEdit ? <UnsavedBar dirty={dirty} saving={saving} onSave={() => void save()} onDiscard={() => setDrafts({})} saveLabel="Save Calendar" /> : null}
    </section>
  );
}

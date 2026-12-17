import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { requireActivePropertyId } from '../../../../shared/services/propertyAccess';
import {
  rateManagementApi,
  type ChannelCategoryRates,
  type RateWeekDay,
} from '../../../../shared/services/rateManagementApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { useMealPlans } from '../../../../shared/services/useMealPlans';
import { Button, Checkbox, IconButton } from '../../../../shared/components/ui/primitives';
import { PageTabs } from '../../../../shared/components/ui/PageTabs';
import { inputClass } from '../../../../shared/utils/styling';
import { SALES_CHANNELS, WEEK_DAYS } from './data';
import type { RatePlan, SalesChannel } from './types';

interface Props {
  plan: RatePlan;
  onBack: () => void;
  onEditPlan: () => void;
  onSaved: (channel: SalesChannel) => void;
}

const HEAD = 'border border-border bg-muted-surface px-3 py-2 text-left font-semibold text-ink';
const CELL = 'border border-border px-3 py-1 text-ink-secondary';
const RATE_INPUT = inputClass('tnum min-h-[34px] w-full min-w-[84px] md:min-h-[32px] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none');
const DAYS: RateWeekDay[] = WEEK_DAYS as RateWeekDay[];

function applyEdits(categories: ChannelCategoryRates[], channel: SalesChannel, edits: Record<string, number>): ChannelCategoryRates[] {
  return categories.map((category) => ({
    ...category,
    mealPlans: category.mealPlans.map((meal) => ({
      ...meal,
      rates: meal.rates.map((rate) => {
        const cellKey = `${channel}|${category.categoryId}|${meal.mealPlan}|${rate.occupancy}`;
        const editedAllDays = edits[`${cellKey}|All Days`];
        const allDays = editedAllDays ?? rate.allDays;

        // A new all-days edit replaces previously set day-wise overrides.
        const baseDayWise: Partial<Record<RateWeekDay, number>> = editedAllDays !== undefined ? {} : { ...rate.dayWise };
        for (const day of DAYS) {
          const editedDay = edits[`${cellKey}|${day}`];
          if (editedDay !== undefined) baseDayWise[day] = editedDay;
        }
        const hasDayWise = DAYS.some((day) => baseDayWise[day] !== undefined);
        return hasDayWise
          ? { occupancy: rate.occupancy, allDays, dayWise: baseDayWise }
          : { occupancy: rate.occupancy, allDays };
      }),
    })),
  }));
}

export function PlanRateEditor({ plan, onBack, onEditPlan, onSaved }: Props) {
  const [channel, setChannel] = useState<SalesChannel>('Direct');
  const [dayWise, setDayWise] = useState(false);
  const [edits, setEdits] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadChannelRates = useCallback(
    () => rateManagementApi.getPlanChannelRates(requireActivePropertyId(), plan.id, channel, plan.adjustmentPct),
    [plan.id, channel, plan.adjustmentPct],
  );
  const ratesResource = useApiResource(loadChannelRates, [plan.id, channel, plan.adjustmentPct]);
  const categories = ratesResource.data?.categories ?? [];
  const mealPlans = useMealPlans();
  const showMealPlans = categories.some((category) => category.mealPlans.some((meal) => meal.mealPlan));
  const columns: Array<'All Days' | RateWeekDay> = dayWise ? DAYS : ['All Days'];
  const channelPrefix = `${channel}|`;
  const dirty = Object.keys(edits).some((key) => key.startsWith(channelPrefix));

  const setRate = (cellKey: string, column: 'All Days' | RateWeekDay, value: string) => {
    setEdits((previous) => {
      const next = { ...previous };
      if (column === 'All Days') DAYS.forEach((day) => delete next[`${cellKey}|${day}`]);
      next[`${cellKey}|${column}`] = Math.max(0, Number(value));
      return next;
    });
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!ratesResource.data || !dirty) return;
    setSaving(true);
    setSaveError(null);
    try {
      const merged = applyEdits(ratesResource.data.categories, channel, edits);
      await rateManagementApi.savePlanChannelRates(requireActivePropertyId(), plan.id, channel, merged);
      setEdits((previous) => {
        const next: Record<string, number> = {};
        for (const [key, val] of Object.entries(previous)) {
          if (!key.startsWith(channelPrefix)) next[key] = val;
        }
        return next;
      });
      ratesResource.refresh();
      onSaved(channel);
    } catch (cause: unknown) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save rates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="plan-rates-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <IconButton variant="ghost" type="button" onClick={onBack} aria-label="Back to plans" title="Back to plans">
            <Lucide.ArrowLeft size={16} />
          </IconButton>
          <h2 id="plan-rates-title" className="truncate text-title font-bold text-ink">{plan.name}</h2>
          <span role="img" aria-label={`Colour ${plan.color}`} className="h-5 w-5 flex-none rounded" style={{ background: plan.color }} />
          <IconButton variant="ghost" type="button" onClick={onEditPlan} aria-label={`Edit ${plan.name} details`} title="Edit name and colour">
            <Lucide.Pencil size={15} />
          </IconButton>
        </div>
        <Button variant="primary" type="button" disabled={!dirty || saving} onClick={() => { void handleSave(); }}>
          <Lucide.Check size={14} /> {saving ? 'Saving…' : 'Save rates'}
        </Button>
      </div>

      <PageTabs
        label="Sales channel"
        idPrefix="plan-rates"
        panelId="plan-rates-panel"
        active={channel}
        onChange={setChannel}
        tabs={SALES_CHANNELS.map((id) => ({ id, label: id }))}
      />

      <div id="plan-rates-panel" role="tabpanel" aria-labelledby={`plan-rates-tab-${channel}`} className="flex min-w-0 flex-col gap-3">
        <Checkbox label="Day wise Breakup" checked={dayWise} onChange={(event) => setDayWise(event.target.checked)} />
        {saveError && <p role="alert" className="text-label text-danger-text">{saveError}</p>}
        {ratesResource.error ? (
          <p role="alert" className="text-label text-danger-text">Could not load {channel} rates: {ratesResource.error}</p>
        ) : ratesResource.data === null ? (
          <p className="text-label text-ink-muted">Loading {channel} rates…</p>
        ) : categories.length === 0 ? (
          <p className="text-label text-ink-muted">No room categories found.</p>
        ) : (
          <div className="grid grid-cols-12">
            <div className={`pms-table-scroll min-w-0 ${dayWise ? 'col-span-12' : 'col-span-12 lg:col-span-6'}`}>
              <table className={`pms-matrix-table w-full text-label ${dayWise ? 'min-w-[1040px]' : 'min-w-[440px]'}`}>
                <thead>
                  <tr>
                    <th className={HEAD}>Category</th>
                    {showMealPlans && <th className={HEAD}>Meal Plan</th>}
                    <th className={HEAD}>Occupancy</th>
                    {columns.map((column) => <th key={column} className={HEAD}>{column}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {categories.flatMap((category) => {
                    const categoryRowSpan = category.mealPlans.reduce((sum, meal) => sum + meal.rates.length, 0);
                    return category.mealPlans.flatMap((meal, mealIndex) => meal.rates.map((rate, occupancyIndex) => {
                      const cellKey = `${channel}|${category.categoryId}|${meal.mealPlan}|${rate.occupancy}`;
                      const editedAllDays = edits[`${cellKey}|All Days`];
                      const allDays = editedAllDays ?? rate.allDays;
                      const dayValue = (day: RateWeekDay) => edits[`${cellKey}|${day}`]
                        ?? (editedAllDays !== undefined ? undefined : rate.dayWise?.[day]);
                      const varies = !dayWise && DAYS.some((day) => dayValue(day) !== undefined);

                      return (
                        <tr key={cellKey}>
                          {mealIndex === 0 && occupancyIndex === 0 && (
                            <th scope="rowgroup" rowSpan={categoryRowSpan} className={`${CELL} text-left font-medium`}>{category.categoryName}</th>
                          )}
                          {showMealPlans && occupancyIndex === 0 && (
                            <td rowSpan={meal.rates.length} className={CELL}>{meal.mealPlan ? mealPlans.nameOf(meal.mealPlan) : '—'}</td>
                          )}
                          <td className={`${CELL} whitespace-nowrap`}>{rate.occupancy}</td>
                          {columns.map((column) => (
                            <td key={column} className={CELL}>
                              <input
                                type="number"
                                min={0}
                                aria-label={[category.categoryName, meal.mealPlan, rate.occupancy, column].filter(Boolean).join(' ')}
                                value={column === 'All Days' ? (varies ? '' : allDays) : (dayValue(column) ?? allDays)}
                                placeholder={column === 'All Days' && varies ? 'Varies' : undefined}
                                onChange={(event) => setRate(cellKey, column, event.target.value)}
                                className={RATE_INPUT}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    }));
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

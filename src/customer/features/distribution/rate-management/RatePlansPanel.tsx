import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge } from '../../../../shared/components/ui/display';
import { Button, IconButton, TextField } from '../../../../shared/components/ui/primitives';
import type { RatePlan } from '../../../../shared/services/rateApi';
import { formatPct } from './data';
import { PlanKindBadge } from './PlanKindBadge';

interface Props {
  plans: RatePlan[];
  canEdit: boolean;
  onCreate: () => void;
  onEdit: (plan: RatePlan) => void;
  onToggleStatus: (plan: RatePlan) => void;
  onRemove: (plan: RatePlan) => void;
}

/** Every rate plan of the property, with what it sells and how it is priced. */
export function RatePlansPanel({ plans, canEdit, onCreate, onEdit, onToggleStatus, onRemove }: Props) {
  const [query, setQuery] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const visiblePlans = useMemo(() => {
    const search = query.trim().toLowerCase();
    return plans.filter((plan) => !search || `${plan.name} ${plan.code} ${plan.categories.map((c) => c.roomCategoryName).join(' ')}`.toLowerCase().includes(search));
  }, [plans, query]);
  const codeOf = (id: string | null) => plans.find((plan) => plan.id === id)?.code ?? '—';

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="rate-plans-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.Layers size={18} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 id="rate-plans-title" className="text-title font-bold tracking-tight text-ink">Rate Plans</h2>
            <p className="mt-0.5 text-label text-ink-muted">The plans bookings are priced on. Bookings name a plan by its code.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 xs:flex-row">
          <label className="relative min-w-0 xs:min-w-[220px]">
            <span className="sr-only">Search rate plans</span>
            <Lucide.Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <TextField value={query} onChange={(event) => setQuery(event.target.value)} type="search" className="pl-9" placeholder="Search plans" />
          </label>
          {canEdit ? (
            <Button variant="primary" type="button" onClick={onCreate} icon={<Lucide.Plus size={15} />}>
              Create plan
            </Button>
          ) : null}
        </div>
      </div>

      <div className="pms-table-scroll overflow-x-auto">
        <table className="pms-table min-w-[820px]">
          <thead>
            <tr>
              <th>Plan</th>
              <th>Type</th>
              <th>Room categories</th>
              <th>Meal plan</th>
              <th>Status</th>
              {canEdit ? <th className="text-right">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {visiblePlans.map((plan) => (
              <tr key={plan.id}>
                <td className="min-w-[190px]">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-3 w-3 flex-none rounded-full" style={{ background: plan.color }} />
                    <span className="font-semibold text-ink">{plan.name}</span>
                  </span>
                  <span className="mt-0.5 block font-mono text-label text-ink-muted">{plan.code}</span>
                </td>
                <td>
                  <PlanKindBadge kind={plan.kind} />
                  {plan.kind === 'DERIVED' ? (
                    <span className="mt-1 block text-label text-ink-muted">Follows {codeOf(plan.derivedFromId)} {formatPct(plan.adjustmentPct)}</span>
                  ) : null}
                </td>
                <td className="max-w-[220px] text-ink-secondary">{plan.categories.map((c) => c.roomCategoryName).join(', ')}</td>
                <td className="text-ink-secondary">{plan.mealPlanName}</td>
                <td>{plan.isActive ? <Badge tone="success" dot>Active</Badge> : <Badge tone="neutral" dot>Inactive</Badge>}</td>
                {canEdit ? (
                  <td>
                    <div className="flex justify-end gap-1.5">
                      {confirming === plan.id ? (
                        <>
                          <Button variant="secondary" type="button" onClick={() => setConfirming(null)}>Keep</Button>
                          <Button
                            variant="danger"
                            type="button"
                            onClick={() => {
                              setConfirming(null);
                              onRemove(plan);
                            }}
                          >
                            Remove
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="secondary" type="button" onClick={() => onEdit(plan)} aria-label={`Edit ${plan.name}`}>
                            <Lucide.Pencil size={13} /> Edit
                          </Button>
                          <IconButton
                            variant="ghost"
                            type="button"
                            onClick={() => onToggleStatus(plan)}
                            aria-label={`${plan.isActive ? 'Switch off' : 'Switch on'} ${plan.name}`}
                            title={plan.isActive ? 'Switch off' : 'Switch on'}
                          >
                            {plan.isActive ? <Lucide.Pause size={14} /> : <Lucide.Play size={14} />}
                          </IconButton>
                          <IconButton variant="ghost" type="button" onClick={() => setConfirming(plan.id)} aria-label={`Remove ${plan.name}`} title="Remove plan">
                            <Lucide.Trash2 size={14} />
                          </IconButton>
                        </>
                      )}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
            {visiblePlans.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-label text-ink-muted">
                  {plans.length === 0 ? 'No rate plans yet.' : `No rate plans match “${query}”.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-label text-ink-muted">
        {visiblePlans.length} of {plans.length} plans. A plan that bookings use cannot be removed; switch it off instead.
      </p>
    </section>
  );
}

import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../../../../shared/components/ui/primitives';
import { Badge, TableContainer } from '../../../../shared/components/ui/display';
import { PageTabs } from '../../../../shared/components/ui/PageTabs';
import type { RatePlan } from '../../../../shared/services/rateApi';
import { PlanKindBadge } from './PlanKindBadge';

interface Props {
  plans: RatePlan[];
  /** Every plan of the property, to name the plan a derived one follows. */
  allPlans: RatePlan[];
  /** "plans" or "packages", for the headings and empty states. */
  what: 'plans' | 'packages';
  canEdit: boolean;
  onOpen: (plan: RatePlan) => void;
  onToggleStatus: (plan: RatePlan) => void;
  onCreate: () => void;
}

type PlanTab = 'active' | 'inactive';

/** The plans of one kind, split by whether they are selling; opening one shows its prices. */
export function BarPlansPanel({ plans, allPlans, what, canEdit, onOpen, onToggleStatus, onCreate }: Props) {
  const [tab, setTab] = useState<PlanTab>('active');
  const active = plans.filter((plan) => plan.isActive);
  const inactive = plans.filter((plan) => !plan.isActive);
  const visible = tab === 'active' ? active : inactive;
  const codeOf = (id: string | null) => allPlans.find((plan) => plan.id === id)?.code ?? '—';

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageTabs
          label="Plan status"
          idPrefix={`${what}-status`}
          panelId={`${what}-status-panel`}
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'active', label: what === 'packages' ? 'Active Packages' : 'Active Plans', badge: active.length },
            { id: 'inactive', label: what === 'packages' ? 'Inactive Packages' : 'Inactive Plans', badge: inactive.length },
          ]}
        />
        {canEdit ? (
          <Button variant="primary" type="button" onClick={onCreate} className="w-full sm:w-auto" icon={<Lucide.Plus size={14} />}>
            {what === 'packages' ? 'Create package' : 'Create plan'}
          </Button>
        ) : null}
      </div>
      <div id={`${what}-status-panel`} role="tabpanel" aria-labelledby={`${what}-status-tab-${tab}`} className="min-w-0">
        <TableContainer>
          <table className="pms-table min-w-[680px]">
            <thead>
              <tr>
                <th className="w-[64px]">Colour</th>
                <th>Name</th>
                <th>Type</th>
                <th>Meal plan</th>
                <th>Room categories</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((plan) => (
                <tr key={plan.id}>
                  <td><span role="img" aria-label={`Colour ${plan.color}`} className="block h-4 w-4 rounded-full" style={{ background: plan.color }} /></td>
                  <td>
                    <span className="block font-semibold text-ink">{plan.name}</span>
                    <span className="mt-0.5 block font-mono text-label text-ink-muted">{plan.code}</span>
                  </td>
                  <td>
                    <PlanKindBadge kind={plan.kind} />
                    {plan.kind === 'DERIVED' ? (
                      <span className="mt-1 block text-label text-ink-muted">
                        {codeOf(plan.derivedFromId)} {plan.adjustmentPct > 0 ? '+' : ''}{plan.adjustmentPct}%
                      </span>
                    ) : null}
                  </td>
                  <td className="text-ink-secondary">{plan.mealPlanName}</td>
                  <td className="tnum text-ink-secondary">{plan.categories.length}</td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      <Button variant="secondary" type="button" onClick={() => onOpen(plan)} aria-label={`${canEdit ? 'Edit' : 'View'} the prices of ${plan.name}`}>
                        {canEdit ? <Lucide.Pencil size={13} /> : <Lucide.Eye size={13} />} {canEdit ? 'Prices' : 'View'}
                      </Button>
                      {canEdit ? (
                        <Button variant="secondary" type="button" onClick={() => onToggleStatus(plan)} className="whitespace-nowrap">
                          {plan.isActive ? <Lucide.Pause size={13} /> : <Lucide.Play size={13} />}
                          {plan.isActive ? 'Mark as Inactive' : 'Mark as Active'}
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-label text-ink-muted">
                    {plans.length === 0 ? (
                      <>
                        No {what} yet.{' '}
                        {canEdit ? (what === 'packages' ? 'Create one to sell a room with meals or services.' : 'Create the best available rate first; other plans can follow it.') : ''}
                      </>
                    ) : (
                      `No ${tab} ${what}.`
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableContainer>
      </div>
      {plans.some((plan) => plan.isActive && plan.kind === 'BAR') || what === 'packages' ? null : (
        <Badge tone="warning" dot>No active best available rate: derived plans have nothing to follow.</Badge>
      )}
    </div>
  );
}

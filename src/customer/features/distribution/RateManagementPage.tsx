import { useCallback, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { rateManagementApi, type RatePlanInput } from '../../../shared/services/rateManagementApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import {
  CHANNELS,
  INITIAL_RANGE_START,
  buildDateRange,
} from './rate-management/data';
import { PlanRateEditor } from './rate-management/PlanRateEditor';
import { YearCalendarPanel } from './rate-management/YearCalendarPanel';
import { BarPlansPanel } from './rate-management/BarPlansPanel';
import { HistoryPanel } from './rate-management/HistoryPanel';
import { PackagesPanel } from './rate-management/PackagesPanel';
import { RatePlanDialog } from './rate-management/RatePlanDialog';
import { RateRestrictionsPanel } from './rate-management/RateRestrictionsPanel';
import type { RateHistoryEvent, RatePlan, RateSectionId, RateViewId, SalesChannel } from './rate-management/types';
import { SectionNav } from '../../../shared/components/ui/SectionNav';
import type { NavGroup } from '../../../shared/components/ui/SectionNav';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { Button } from '../../../shared/components/ui/primitives';
import { Card } from '../../../shared/components/ui/display';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { pathOf, useAddress, useSection } from '../../../shared/navigation/address';

const SECTIONS: NavGroup<RateSectionId>[] = [
  {
    title: 'Rate management',
    items: [
      { id: 'bar', label: 'Best available rates', icon: Lucide.CircleDollarSign },
      { id: 'packages', label: 'Packages', icon: Lucide.Package },
      { id: 'planner', label: 'Rate planner', icon: Lucide.Layers3 },
      { id: 'restrictions', label: 'Restrictions', icon: Lucide.LockKeyhole },
      { id: 'deals', label: 'Deals and promotions', icon: Lucide.BadgePercent },
      { id: 'activity', label: 'Activity log', icon: Lucide.History },
    ],
  },
];

/** The screen each menu item opens. The Rate Planner shows only the year's calendars. */
const SECTION_VIEW: Record<RateSectionId, RateViewId> = {
  bar: 'bar',
  packages: 'packages',
  planner: 'yearly',
  restrictions: 'restrictions',
  deals: 'deals',
  activity: 'history',
};

const SUBTITLE: Record<RateSectionId, string> = {
  bar: 'The rate plans you sell, and what each costs',
  packages: 'Rooms sold together with extras',
  planner: 'Which rate plan applies on each day of the year',
  restrictions: 'Arrival, departure, stop-sell and length-of-stay rules',
  deals: 'Discounts and promo codes',
  activity: 'What you changed on these screens, kept in this browser until the page is reloaded',
};

export function RateManagement() {
  const { parts, open, back } = useAddress();
  const [activeSection, showSection] = useSection<RateSectionId>('bar', SECTIONS[0]!.items.map((section) => section.id));
  const activeView = SECTION_VIEW[activeSection];
  const { me } = useAuth();
  const [history, setHistory] = useState<RateHistoryEvent[]>([]);
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [createdPlanId, setCreatedPlanId] = useState('');

  const loadPlans = useCallback(() => rateManagementApi.listPlans(requireActivePropertyId()), []);
  const plansResource = useApiResource(loadPlans);
  const ratePlans: RatePlan[] = useMemo(() => plansResource.data ?? [], [plansResource.data]);

  // The rates of one plan are at /rate-management/bar/<plan>.
  const ratesPlan = ratePlans.find((plan) => plan.id === parts[2]);
  const dates = useMemo(() => buildDateRange(INITIAL_RANGE_START), []);
  // No restriction is set on any day until restrictions are kept on the server: every day is open for a standard stay.
  const openDays = useMemo(() => ({
    minStays: dates.map(() => 1),
    maxStays: dates.map(() => 14),
    closed: dates.map(() => false),
  }), [dates]);
  const connectedChannelIds = useMemo(() => CHANNELS.map((channel) => channel.id), []);

  const addHistory = (title: string, detail: string, tone: RateHistoryEvent['tone'] = 'success') => {
    const event: RateHistoryEvent = {
      id: `history-${Date.now()}`,
      title,
      detail,
      user: me?.user.fullName ?? 'You',
      timestamp: 'Just now',
      tone,
    };
    setHistory((previous) => [event, ...previous]);
  };

  const handleTogglePlanStatus = async (plan: RatePlan) => {
    const status: RatePlan['status'] = plan.status === 'Active' ? 'Inactive' : 'Active';
    const propertyId = requireActivePropertyId();
    try {
      await rateManagementApi.updatePlan(propertyId, plan.id, { status });
      plansResource.refresh();
      // Switching the default plan off passes the default to the next active one. The change is saved even if this read fails.
      const after = await rateManagementApi.listPlans(propertyId).catch(() => null);
      const nextDefault = after?.find((item) => item.isDefault);
      const defaultMoved = after !== null && nextDefault?.id !== ratePlans.find((item) => item.isDefault)?.id;
      const detail = !defaultMoved ? undefined
        : nextDefault ? `${nextDefault.name} is now the default`
          : 'No plan is active, so new bookings have no price';
      addHistory(`Rate plan ${status.toLowerCase()}`, [plan.name, detail].filter(Boolean).join(' · '), status === 'Active' ? 'success' : 'warning');
      toast(`${plan.name} ${status === 'Active' ? 'activated' : 'paused'}`, { detail, tone: defaultMoved && !nextDefault ? 'warning' : status === 'Active' ? 'success' : 'info' });
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : 'Could not update rate plan.', { tone: 'danger' });
    }
  };

  /** Adds a plan from the list, or changes the one that is open. A refusal is shown in the window. */
  const handleSavePlan = async (input: RatePlanInput) => {
    const propertyId = requireActivePropertyId();
    if (ratesPlan) {
      const { name, color, advanceRule, advancePercent, refundable, deskOffer } = input;
      await rateManagementApi.updatePlan(propertyId, ratesPlan.id, { name, color, advanceRule, advancePercent, refundable, deskOffer });
    } else {
      // A new plan is active: the list starts again on that tab, so it can be seen.
      setCreatedPlanId((await rateManagementApi.createPlan(propertyId, input)).id);
    }
    plansResource.refresh();
    setPlanDialogOpen(false);
    addHistory(ratesPlan ? 'Rate plan updated' : 'Rate plan created', input.name);
    toast(`${input.name} ${ratesPlan ? 'updated' : 'created'}`, { tone: 'success' });
  };

  const handleRatesSaved = (plan: RatePlan, channel: SalesChannel) => {
    addHistory('Plan rates updated', `${plan.name} · ${channel}`);
    toast(`${plan.name} (${channel}) rates saved`, { tone: 'success' });
  };

  return (
    <>
      <div className="pms-side">
        <SectionNav label="Rate management" groups={SECTIONS} active={activeSection} onSelect={showSection} />

        <div>
          {activeView !== 'packages' && <PageHeader title={SECTIONS[0]!.items.find((item) => item.id === activeSection)!.label} subtitle={SUBTITLE[activeSection]}
            action={activeView === 'bar' && !ratesPlan && ratePlans.length > 0 ? <Button variant="primary" type="button" onClick={() => setPlanDialogOpen(true)} icon={<Lucide.Plus size={16} />}>New plan</Button> : undefined}
          />}
          {activeView === 'packages' && <PackagesPanel subtitle={SUBTITLE.packages} onLogActivity={addHistory} />}
          {(activeView === 'bar' || activeView === 'yearly') && (
            <Card className="pms-fill">
              {activeView === 'bar' && (ratesPlan
                ? <PlanRateEditor key={ratesPlan.id} plan={ratesPlan} onBack={() => back(pathOf('rate-management'))} onEditPlan={() => setPlanDialogOpen(true)} onSaved={(channel) => handleRatesSaved(ratesPlan, channel)} />
                : plansResource.error
                  ? <p role="alert" className="text-label text-danger-text">Could not load rate plans: {plansResource.error}</p>
                  : plansResource.data === null
                    ? <p className="text-label text-ink-secondary">Loading rate plans…</p>
                    : <BarPlansPanel key={createdPlanId} plans={ratePlans} connectedChannelIds={connectedChannelIds} onEdit={(plan) => open(pathOf('rate-management', 'bar', plan.id))} onToggleStatus={(plan) => { void handleTogglePlanStatus(plan); }} />)}
              {activeView === 'yearly' && <YearCalendarPanel plans={ratePlans} onLogActivity={addHistory} />}
            </Card>
          )}
          {activeView === 'restrictions' && <RateRestrictionsPanel dates={dates} minStays={openDays.minStays} maxStays={openDays.maxStays} closedToArrival={openDays.closed} closedToDeparture={openDays.closed} stopSell={openDays.closed} />}
          {activeView === 'deals' && <OpsEmpty icon={Lucide.BadgePercent} title="Deals and promotions are not available yet" hint="Discounts and promo codes will be managed here" />}
          {activeView === 'history' && <HistoryPanel events={history} />}
        </div>
      </div>

      {planDialogOpen && activeView === 'bar' && <RatePlanDialog plan={ratesPlan ?? null} plans={ratePlans} onClose={() => setPlanDialogOpen(false)} onSubmit={handleSavePlan} />}
    </>
  );
}

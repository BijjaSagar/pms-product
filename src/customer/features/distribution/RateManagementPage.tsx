import { useCallback, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { rateManagementApi } from '../../../shared/services/rateManagementApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import {
  CHANNELS,
  INITIAL_RANGE_START,
  buildDateRange,
} from './rate-management/data';
import { PlanDetailsDialog } from './rate-management/PlanDetailsDialog';
import { PlanRateEditor } from './rate-management/PlanRateEditor';
import { YearCalendarPanel } from './rate-management/YearCalendarPanel';
import { BarPlansPanel } from './rate-management/BarPlansPanel';
import { HistoryPanel } from './rate-management/HistoryPanel';
import { PackagesPanel } from './rate-management/PackagesPanel';
import { RateRestrictionsPanel } from './rate-management/RateRestrictionsPanel';
import type { RateHistoryEvent, RatePlan, RateSectionId, RateViewId, SalesChannel } from './rate-management/types';
import { SectionNav } from '../../../shared/components/ui/SectionNav';
import type { NavGroup } from '../../../shared/components/ui/SectionNav';
import { OpsEmpty } from '../../../shared/components/ui/ops';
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
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);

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
    try {
      await rateManagementApi.updatePlan(requireActivePropertyId(), plan.id, { status });
      plansResource.refresh();
      addHistory(`Rate plan ${status.toLowerCase()}`, plan.name, status === 'Active' ? 'success' : 'warning');
      toast(`${plan.name} ${status === 'Active' ? 'activated' : 'paused'}`, { tone: status === 'Active' ? 'success' : 'info' });
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : 'Could not update rate plan.', { tone: 'danger' });
    }
  };

  const handleSaveDetails = async (plan: RatePlan) => {
    try {
      await rateManagementApi.updatePlan(requireActivePropertyId(), plan.id, {
        name: plan.name,
        color: plan.color,
        ...(plan.deskOffer !== undefined ? { advanceRule: plan.advanceRule, advancePercent: plan.advancePercent, refundable: plan.refundable, deskOffer: plan.deskOffer } : {}),
      });
      plansResource.refresh();
      setDetailsDialogOpen(false);
      addHistory('Rate plan updated', plan.name);
      toast(`${plan.name} updated`, { tone: 'success' });
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : 'Could not update rate plan.', { tone: 'danger' });
    }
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
          {activeView !== 'packages' && <PageHeader title={SECTIONS[0]!.items.find((item) => item.id === activeSection)!.label} subtitle={SUBTITLE[activeSection]} />}
          {activeView === 'packages' && <PackagesPanel subtitle={SUBTITLE.packages} onLogActivity={addHistory} />}
          {(activeView === 'bar' || activeView === 'yearly') && (
            <Card className="pms-fill">
              {activeView === 'bar' && (ratesPlan
                ? <PlanRateEditor key={ratesPlan.id} plan={ratesPlan} onBack={() => back(pathOf('rate-management'))} onEditPlan={() => setDetailsDialogOpen(true)} onSaved={(channel) => handleRatesSaved(ratesPlan, channel)} />
                : plansResource.error
                  ? <p role="alert" className="text-label text-danger-text">Could not load rate plans: {plansResource.error}</p>
                  : plansResource.data === null
                    ? <p className="text-label text-ink-secondary">Loading rate plans…</p>
                    : <BarPlansPanel plans={ratePlans} connectedChannelIds={connectedChannelIds} onEdit={(plan) => open(pathOf('rate-management', 'bar', plan.id))} onToggleStatus={(plan) => { void handleTogglePlanStatus(plan); }} />)}
              {activeView === 'yearly' && <YearCalendarPanel plans={ratePlans} onLogActivity={addHistory} />}
            </Card>
          )}
          {activeView === 'restrictions' && <RateRestrictionsPanel dates={dates} minStays={openDays.minStays} maxStays={openDays.maxStays} closedToArrival={openDays.closed} closedToDeparture={openDays.closed} stopSell={openDays.closed} />}
          {activeView === 'deals' && <OpsEmpty icon={Lucide.BadgePercent} title="Deals and promotions are not available yet" hint="Discounts and promo codes will be managed here" />}
          {activeView === 'history' && <HistoryPanel events={history} />}
        </div>
      </div>

      {detailsDialogOpen && ratesPlan && <PlanDetailsDialog plan={ratesPlan} onClose={() => setDetailsDialogOpen(false)} onSave={(plan) => { void handleSaveDetails(plan); }} />}
    </>
  );
}

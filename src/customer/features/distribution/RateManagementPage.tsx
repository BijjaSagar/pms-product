import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { toast } from '../../../shared/utils/toast';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import {
  CHANNELS,
  INITIAL_RATE_PLANS,
  INITIAL_RANGE_START,
  buildDateRange,
} from './rate-management/data';
import { PlanDetailsDialog } from './rate-management/PlanDetailsDialog';
import { PlanRateEditor } from './rate-management/PlanRateEditor';
import { YearCalendarPanel } from './rate-management/YearCalendarPanel';
import { BarPlansPanel } from './rate-management/BarPlansPanel';
import { HistoryPanel } from './rate-management/HistoryPanel';
import { RateRestrictionsPanel } from './rate-management/RateRestrictionsPanel';
import type { RateGrid, RateHistoryEvent, RatePlan, RateSectionId, RateViewId } from './rate-management/types';
import { SectionNav } from '../../../shared/components/ui/SectionNav';
import type { NavGroup } from '../../../shared/components/ui/SectionNav';
import { ComingSoonPanel } from './rate-management/ComingSoonPanel';

const SECTIONS: NavGroup<RateSectionId>[] = [
  {
    title: 'Rate management',
    items: [
      { id: 'bar', label: 'Best Available Rates', icon: Lucide.CircleDollarSign },
      { id: 'packages', label: 'Package', icon: Lucide.Package },
      { id: 'planner', label: 'Rate Planner', icon: Lucide.Layers3 },
      { id: 'restrictions', label: 'Restrictions Rule', icon: Lucide.LockKeyhole },
      { id: 'deals', label: 'Deals and Promo', icon: Lucide.BadgePercent },
      { id: 'activity', label: 'Activity Logs', icon: Lucide.History },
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

export function RateManagement() {
  const [activeView, setActiveView] = useState<RateViewId>('bar');
  const [ratePlans, setRatePlans] = useState<RatePlan[]>([...INITIAL_RATE_PLANS]);
  const { me } = useAuth();
  const [history, setHistory] = useState<RateHistoryEvent[]>([]);
  const [rateGrids, setRateGrids] = useState<Record<string, RateGrid>>({});
  const [ratesPlanId, setRatesPlanId] = useState<string | null>(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);

  const ratesPlan = ratePlans.find((plan) => plan.id === ratesPlanId);
  const activeSection = SECTIONS[0]!.items.find((section) => SECTION_VIEW[section.id] === activeView)!.id;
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

  const handleTogglePlanStatus = (plan: RatePlan) => {
    const status: RatePlan['status'] = plan.status === 'Active' ? 'Inactive' : 'Active';
    setRatePlans((previous) => previous.map((item) => item.id === plan.id ? { ...item, status } : item));
    addHistory(`Rate plan ${status.toLowerCase()}`, plan.name, status === 'Active' ? 'success' : 'warning');
    toast(`${plan.name} ${status === 'Active' ? 'activated' : 'paused'}`, { tone: status === 'Active' ? 'success' : 'info' });
  };

  const handleSaveDetails = (plan: RatePlan) => {
    setRatePlans((previous) => previous.map((item) => item.id === plan.id ? plan : item));
    setDetailsDialogOpen(false);
    addHistory('Rate plan updated', plan.name);
    toast(`${plan.name} updated`, { tone: 'success' });
  };

  const handleSaveRates = (plan: RatePlan, grid: RateGrid) => {
    setRateGrids((previous) => ({ ...previous, [plan.id]: grid }));
    addHistory('Plan rates updated', plan.name);
    toast(`${plan.name} rates saved`, { tone: 'success' });
  };

  return (
    <div className="pms-page gap-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
        <SectionNav label="Rate management" className="lg:w-[232px]" groups={SECTIONS} active={activeSection} onSelect={(section) => { setRatesPlanId(null); setActiveView(SECTION_VIEW[section]); }} />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div id="rate-view-panel" className="pms-card min-w-0 p-3 sm:p-4">
            {activeView === 'bar' && (ratesPlan
              ? <PlanRateEditor key={ratesPlan.id} plan={ratesPlan} saved={rateGrids[ratesPlan.id] ?? {}} onBack={() => setRatesPlanId(null)} onEditPlan={() => setDetailsDialogOpen(true)} onSave={(grid) => handleSaveRates(ratesPlan, grid)} />
              : <BarPlansPanel plans={ratePlans} connectedChannelIds={connectedChannelIds} onEdit={(plan) => setRatesPlanId(plan.id)} onToggleStatus={handleTogglePlanStatus} />)}
            {activeView === 'yearly' && <YearCalendarPanel />}
            {activeView === 'restrictions' && <RateRestrictionsPanel dates={dates} minStays={openDays.minStays} maxStays={openDays.maxStays} closedToArrival={openDays.closed} closedToDeparture={openDays.closed} stopSell={openDays.closed} />}
            {activeView === 'packages' && <ComingSoonPanel title="Package" description="Offers that bundle a room with meals or services will be managed here." icon={Lucide.Package} />}
            {activeView === 'deals' && <ComingSoonPanel title="Deals and Promo" description="Discount deals and promo codes will be managed here." icon={Lucide.BadgePercent} />}
            {activeView === 'history' && <HistoryPanel events={history} />}
          </div>
        </div>
      </div>

      {detailsDialogOpen && ratesPlan && <PlanDetailsDialog plan={ratesPlan} onClose={() => setDetailsDialogOpen(false)} onSave={handleSaveDetails} />}
    </div>
  );
}

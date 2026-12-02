import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { toast } from '../../../shared/utils/toast';
import { displayError } from '../../../shared/services/errors';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { rateApi } from '../../../shared/services/rateApi';
import type { RatePlan, RatePlanKind, Season } from '../../../shared/services/rateApi';
import { mealPlanApi } from '../../../shared/services/mealPlanApi';
import { roomListingApi } from '../../../shared/services/roomListingApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import type { PageTab } from '../../../shared/components/ui/PageTabs';
import { SectionNav } from '../../../shared/components/ui/SectionNav';
import type { NavGroup } from '../../../shared/components/ui/SectionNav';
import { CHANNELS } from './rate-management/data';
import { PlanDetailsDialog } from './rate-management/PlanDetailsDialog';
import { PlanRateEditor } from './rate-management/PlanRateEditor';
import { YearCalendarPanel } from './rate-management/YearCalendarPanel';
import { BarPlansPanel } from './rate-management/BarPlansPanel';
import { BulkUpdatePanel } from './rate-management/BulkUpdatePanel';
import { ChannelMappingPanel } from './rate-management/ChannelMappingPanel';
import { HistoryPanel } from './rate-management/HistoryPanel';
import { PromotionsPanel } from './rate-management/PromotionsPanel';
import { RateCalendarPanel } from './rate-management/RateCalendarPanel';
import { RatePlanDialog } from './rate-management/RatePlanDialog';
import { RatePlansPanel } from './rate-management/RatePlansPanel';
import { SeasonDialog } from './rate-management/SeasonDialog';
import { SeasonalityPanel } from './rate-management/SeasonalityPanel';
import type { RateSectionId, RateViewId } from './rate-management/types';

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

const SECTION_VIEWS: Record<RateSectionId, PageTab<RateViewId>[]> = {
  bar: [{ id: 'bar', label: 'Best Available Rates' }],
  packages: [{ id: 'packages', label: 'Package' }],
  planner: [
    { id: 'yearly', label: 'Yearly calendar', icon: Lucide.CalendarDays },
    { id: 'plans', label: 'Rate plans', icon: Lucide.Layers3 },
    { id: 'seasonality', label: 'Seasonality', icon: Lucide.CalendarRange },
    { id: 'mapping', label: 'Channel mapping', icon: Lucide.Network },
    { id: 'bulk', label: 'Bulk update', icon: Lucide.Zap },
  ],
  restrictions: [{ id: 'restrictions', label: 'Restrictions Rule' }],
  deals: [{ id: 'deals', label: 'Deals and Promo' }],
  activity: [{ id: 'history', label: 'Activity Logs' }],
};

/** The last data a resource returned, so a refresh after a save does not blank the screen while it reloads. */
function useLastData<T>(data: T | null): T | null {
  const [last, setLast] = useState(data);
  if (data !== null && data !== last) setLast(data);
  return data ?? last;
}

type PlanDialog = { kind: 'closed' } | { kind: 'create'; planKind: RatePlanKind } | { kind: 'edit'; plan: RatePlan };
type SeasonEdit = { kind: 'closed' } | { kind: 'create' } | { kind: 'edit'; season: Season };

/**
 * A property's rates, kept on the server: plans and their prices, seasons, the rate and restriction calendar,
 * bulk changes, promotions and the change history. Only the owner and the Property Admin may change them
 * (`rate.update`); everyone else who can open the screen sees it read-only.
 */
export function RateManagement() {
  const { can } = useAuth();
  const canEdit = can('rate.update');
  const propertyId = requireActivePropertyId();
  const [activeView, setActiveView] = useState<RateViewId>('bar');
  const [planDialog, setPlanDialog] = useState<PlanDialog>({ kind: 'closed' });
  const [seasonDialog, setSeasonDialog] = useState<SeasonEdit>({ kind: 'closed' });
  const [ratesPlanId, setRatesPlanId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [connectedChannelIds, setConnectedChannelIds] = useState<string[]>(CHANNELS.map((channel) => channel.id));

  const plans = useApiResource(() => rateApi.plans(propertyId), [propertyId]);
  const seasons = useApiResource(() => rateApi.seasons(propertyId), [propertyId]);
  const categories = useApiResource(() => roomListingApi.list(propertyId), [propertyId]);
  const mealPlans = useApiResource(() => mealPlanApi.list(propertyId), [propertyId]);
  const planData = useLastData(plans.data);
  const seasonData = useLastData(seasons.data);
  const planList = planData ?? [];
  const ratesPlan = planList.find((plan) => plan.id === ratesPlanId);

  const activeSection = SECTIONS[0]!.items.find((section) => SECTION_VIEWS[section.id].some((view) => view.id === activeView))!.id;
  const showViewTabs = activeSection === 'planner';

  /** Saves one change to a plan; the list is read again so every screen shows what the server now holds. */
  const updatePlan = async (plan: RatePlan, body: Parameters<typeof rateApi.updatePlan>[2], done: string) => {
    try {
      await rateApi.updatePlan(propertyId, plan.id, body);
      toast(done, { detail: plan.name, tone: 'success' });
      plans.refresh();
      return true;
    } catch (cause) {
      toast('Could not save the rate plan', { detail: displayError(cause), tone: 'danger' });
      return false;
    }
  };

  const togglePlan = (plan: RatePlan) => void updatePlan(plan, { isActive: !plan.isActive }, plan.isActive ? 'Plan switched off' : 'Plan switched on');

  const removePlan = async (plan: RatePlan) => {
    try {
      await rateApi.removePlan(propertyId, plan.id);
      toast('Rate plan removed', { detail: plan.name, tone: 'success' });
      plans.refresh();
    } catch (cause) {
      toast('Could not remove the rate plan', { detail: displayError(cause), tone: 'danger' });
    }
  };

  const toggleSeason = async (season: Season) => {
    try {
      await rateApi.updateSeason(propertyId, season.id, { isActive: !season.isActive });
      toast(season.isActive ? 'Season paused' : 'Season switched on', { detail: season.name, tone: 'success' });
      seasons.refresh();
    } catch (cause) {
      toast('Could not change the season', { detail: displayError(cause), tone: 'danger' });
    }
  };

  const removeSeason = async (season: Season) => {
    try {
      await rateApi.removeSeason(propertyId, season.id);
      toast('Season removed', { detail: season.name, tone: 'success' });
      seasons.refresh();
    } catch (cause) {
      toast('Could not remove the season', { detail: displayError(cause), tone: 'danger' });
    }
  };

  const loadError = plans.error ?? seasons.error ?? categories.error ?? mealPlans.error;
  const loading = !loadError && (planData === null || seasonData === null || categories.data === null || mealPlans.data === null);
  const categoryList = (categories.data ?? []).map((category) => ({ id: category.id, name: category.name }));

  const editor = (plan: RatePlan) => (
    <PlanRateEditor
      key={plan.id}
      propertyId={propertyId}
      plan={plan}
      plans={planList}
      canEdit={canEdit}
      onBack={() => setRatesPlanId(null)}
      onEditPlan={() => setDetailsOpen(true)}
      onSaved={plans.refresh}
    />
  );

  const content = () => {
    if (!isServerProperty(propertyId)) {
      return <p className="px-4 py-12 text-center text-label text-ink-muted">This sample property is not on the server, so it has no rates. Open a property from the server to manage its rates.</p>;
    }
    if (loadError) {
      return (
        <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <p className="text-body font-semibold text-ink">Could not load the rates</p>
          <p className="text-label text-ink-secondary">{loadError}</p>
        </div>
      );
    }
    if (loading) return <p className="px-4 py-12 text-center text-label text-ink-muted">Loading rates…</p>;
    switch (activeView) {
      case 'bar':
        return ratesPlan ? (
          editor(ratesPlan)
        ) : (
          <BarPlansPanel
            plans={planList.filter((plan) => plan.kind !== 'PACKAGE')}
            allPlans={planList}
            what="plans"
            canEdit={canEdit}
            onOpen={(plan) => setRatesPlanId(plan.id)}
            onToggleStatus={togglePlan}
            onCreate={() => setPlanDialog({ kind: 'create', planKind: planList.some((plan) => plan.kind === 'BAR' && plan.isActive) ? 'DERIVED' : 'BAR' })}
          />
        );
      case 'packages':
        return ratesPlan ? (
          editor(ratesPlan)
        ) : (
          <BarPlansPanel
            plans={planList.filter((plan) => plan.kind === 'PACKAGE')}
            allPlans={planList}
            what="packages"
            canEdit={canEdit}
            onOpen={(plan) => setRatesPlanId(plan.id)}
            onToggleStatus={togglePlan}
            onCreate={() => setPlanDialog({ kind: 'create', planKind: 'PACKAGE' })}
          />
        );
      case 'yearly':
        return <YearCalendarPanel seasons={(seasonData ?? []).filter((season) => season.isActive)} />;
      case 'plans':
        return (
          <RatePlansPanel
            plans={planList}
            canEdit={canEdit}
            onCreate={() => setPlanDialog({ kind: 'create', planKind: 'BAR' })}
            onEdit={(plan) => setPlanDialog({ kind: 'edit', plan })}
            onToggleStatus={togglePlan}
            onRemove={(plan) => void removePlan(plan)}
          />
        );
      case 'seasonality':
        return (
          <SeasonalityPanel
            seasons={seasonData ?? []}
            canEdit={canEdit}
            onAdd={() => setSeasonDialog({ kind: 'create' })}
            onEdit={(season) => setSeasonDialog({ kind: 'edit', season })}
            onToggleStatus={(season) => void toggleSeason(season)}
            onRemove={(season) => void removeSeason(season)}
          />
        );
      case 'restrictions':
        return <RateCalendarPanel propertyId={propertyId} plans={planList} canEdit={canEdit} />;
      case 'mapping':
        return (
          <ChannelMappingPanel
            channels={CHANNELS}
            connectedChannelIds={connectedChannelIds}
            activePlans={planList.filter((plan) => plan.isActive).length}
            onToggle={(channelId) =>
              setConnectedChannelIds((previous) => (previous.includes(channelId) ? previous.filter((id) => id !== channelId) : [...previous, channelId]))
            }
            onSync={(channel) => toast(`${channel.name} sync completed`, { tone: 'success', detail: 'Sample action; no channel was contacted.' })}
          />
        );
      case 'bulk':
        return <BulkUpdatePanel propertyId={propertyId} plans={planList} categories={categoryList} canEdit={canEdit} />;
      case 'deals':
        return <PromotionsPanel propertyId={propertyId} plans={planList} canEdit={canEdit} />;
      case 'history':
        return <HistoryPanel propertyId={propertyId} />;
    }
  };

  return (
    <div className="pms-page gap-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
        <SectionNav
          label="Rate management"
          className="lg:w-[232px]"
          groups={SECTIONS}
          active={activeSection}
          onSelect={(section) => {
            setRatesPlanId(null);
            setActiveView(SECTION_VIEWS[section][0]!.id);
          }}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {!canEdit ? (
            <p role="note" className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg p-3 text-label text-info-text">
              <Lucide.Lock size={15} className="mt-px flex-none" aria-hidden="true" />
              <span>Only the owner and the Property Admin can change rates. You can view them.</span>
            </p>
          ) : null}
          {showViewTabs && (
            <PageTabs label="Section views" idPrefix="rate" panelId="rate-view-panel" tabs={SECTION_VIEWS[activeSection]} active={activeView} onChange={setActiveView} />
          )}

          <div
            id="rate-view-panel"
            {...(showViewTabs ? { role: 'tabpanel', 'aria-labelledby': `rate-tab-${activeView}` } : {})}
            className="pms-card min-w-0 p-3 sm:p-4"
          >
            {content()}
          </div>
        </div>
      </div>

      {planDialog.kind !== 'closed' ? (
        <RatePlanDialog
          key={planDialog.kind === 'edit' ? planDialog.plan.id : `new-${planDialog.planKind}`}
          propertyId={propertyId}
          plan={planDialog.kind === 'edit' ? planDialog.plan : null}
          initialKind={planDialog.kind === 'create' ? planDialog.planKind : planDialog.plan.kind}
          plans={planList}
          categories={categoryList}
          mealPlans={mealPlans.data ?? []}
          onClose={() => setPlanDialog({ kind: 'closed' })}
          onSaved={() => {
            setPlanDialog({ kind: 'closed' });
            plans.refresh();
          }}
        />
      ) : null}
      {detailsOpen && ratesPlan ? (
        <PlanDetailsDialog
          plan={ratesPlan}
          onClose={() => setDetailsOpen(false)}
          onSave={async (changes) => {
            if (await updatePlan(ratesPlan, changes, 'Rate plan saved')) setDetailsOpen(false);
          }}
        />
      ) : null}
      {seasonDialog.kind !== 'closed' ? (
        <SeasonDialog
          propertyId={propertyId}
          season={seasonDialog.kind === 'edit' ? seasonDialog.season : null}
          onClose={() => setSeasonDialog({ kind: 'closed' })}
          onSaved={() => {
            setSeasonDialog({ kind: 'closed' });
            seasons.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

import { useCallback, useMemo, useState } from 'react';
import type { ComponentType } from 'react';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { propertyApi } from '../../../shared/services/propertyApi';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { useApiResource } from '../../../shared/services/useApiResource';
import { CancellationTab } from './tabs/CancellationTab';
import { CategoryAmenitiesTab } from './tabs/CategoryAmenitiesTab';
import { HouseKeepingTab } from './tabs/HouseKeepingTab';
import { MealPlansTab } from './tabs/MealPlansTab';
import { PoliciesTab } from './tabs/PoliciesTab';
import { PostMasterSettingsTab } from './tabs/PostMasterSettingsTab';
import { PropertyAmenitiesTab } from './tabs/PropertyAmenitiesTab';
import { PropertyDetailsTab } from './tabs/PropertyDetailsTab';
import { ReservationSettingsTab } from './tabs/ReservationSettingsTab';
import { RoomSetup2Tab } from './tabs/RoomSetup2Tab';
import { StaffTab } from './tabs/StaffTab';
import { ComingSoon, NoPropertyState, NotStoredNote } from './components/SettingsKit';
import { SectionNav } from '../../../shared/components/ui/SectionNav';
import { SettingsBreadcrumb } from '../../../shared/components/layout/SettingsLayout';
import { settingsNavGroups } from './settingsNav';
import type { SettingsTab } from './settingsNav';
import { TaxCategoryTab } from './tabs/TaxCategoryTab';
import { TaxGeneralSettingTab } from './tabs/TaxGeneralSettingTab';
import { TaxRuleTab } from './tabs/TaxRuleTab';
import { TermsInclusionsTab } from './tabs/TermsInclusionsTab';

/** Tabs that have no screen yet; they show a placeholder card. */
const PLACEHOLDER_TABS: SettingsTab[] = ['payment-terms'];

/** Screens the server does not keep yet: what is changed there is gone after a reload. */
const UNSAVED_TABS: SettingsTab[] = ['reservation-settings', 'post-master-settings', 'tax-category', 'tax-rule', 'general-tax-setting'];

/** Screens that only need the active property and whether the user may change it. */
const PROPERTY_SCREENS: Partial<Record<SettingsTab, ComponentType<{ propertyId: string; canEdit: boolean }>>> = {
  'terms-inclusions': TermsInclusionsTab,
  policies: PoliciesTab,
  'terms-cancellations': CancellationTab,
  'room-setup-2': RoomSetup2Tab,
  'property-amenities': PropertyAmenitiesTab,
  'category-amenities': CategoryAmenitiesTab,
  'meal-plans': MealPlansTab,
  'reservation-settings': ReservationSettingsTab,
  'post-master-settings': PostMasterSettingsTab,
  'house-keeping': HouseKeepingTab,
  staff: StaffTab,
};

/**
 * The Settings screen. On its own it brings its section list. Embedded (the Super Super Admin's view of a property),
 * the section list lives in the surrounding sidebar, so the screen shows only the chosen section: pass it as
 * `activeTab` and say where "back" goes with `onTabChange`.
 */
export function Settings({
  initialTab = 'general',
  activeTab: chosenTab,
  onTabChange,
  embedded = false,
}: {
  initialTab?: SettingsTab;
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
  embedded?: boolean;
}) {
  const { me, can, reload } = useAuth();
  const activePropertyId = me?.activePropertyId;
  // The server only lets people holding `settings.update` (a Property Admin, or anyone above the property in
  // the chain) make changes, so everyone else gets the screens read-only instead of a Save that would be refused.
  const canEditProperty = can('settings.update');
  const navGroups = useMemo(() => settingsNavGroups(can('staff.read')), [can]);

  // The property record feeds only the Property Details tab; the other tabs load their own data.
  const loadProperty = useCallback(
    () => (can('property.read') && activePropertyId ? propertyApi.get(activePropertyId) : Promise.resolve(null)),
    [can, activePropertyId],
  );
  const propertyResource = useApiResource(loadProperty);
  const property = propertyResource.data;

  const [ownTab, setOwnTab] = useState<SettingsTab>(initialTab);
  const activeTab = chosenTab ?? ownTab;
  const setActiveTab = (tab: SettingsTab) => (onTabChange ? onTabChange(tab) : setOwnTab(tab));
  const activeGroup = navGroups.find((g) => g.items.some((i) => i.id === activeTab));
  const activeItem = activeGroup?.items.find((i) => i.id === activeTab);

  const renderScreen = () => {
    if (PLACEHOLDER_TABS.includes(activeTab)) {
      return <ComingSoon title={activeItem?.label ?? 'Settings'} onBack={() => setActiveTab('general')} />;
    }
    if (activeTab === 'tax-category') return <TaxCategoryTab canManage={canEditProperty} />;
    if (activeTab === 'tax-rule') return <TaxRuleTab canManage={canEditProperty} />;
    if (activeTab === 'general-tax-setting') return <TaxGeneralSettingTab canManage={canEditProperty} />;
    if (activeTab === 'general') {
      if (property) {
        return (
          <PropertyDetailsTab
            key={property.id}
            property={property}
            canEdit={canEditProperty}
            onSaved={async () => {
              propertyResource.refresh();
              await reload();
            }}
          />
        );
      }
      return propertyResource.loading ? <PanelLoadState label="Loading property" /> : <NoPropertyState />;
    }
    if (!activePropertyId) return <NoPropertyState />;
    const Screen = PROPERTY_SCREENS[activeTab];
    return Screen ? <Screen key={activePropertyId} propertyId={activePropertyId} canEdit={canEditProperty} /> : null;
  };

  return (
    <div className="pms-page pms-animate-fade-in">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
        {embedded ? null : <SectionNav label="Settings" searchLabel="Find a setting" groups={navGroups} active={activeTab} onSelect={setActiveTab} />}

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <SettingsBreadcrumb group={activeGroup?.title} item={activeItem?.label} />
          {UNSAVED_TABS.includes(activeTab) && activePropertyId && isServerProperty(activePropertyId) && <NotStoredNote />}
          {renderScreen()}
        </div>
      </div>
    </div>
  );
}

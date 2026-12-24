import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { SectionNav, type NavGroup } from '../shared/components/ui/SectionNav';
import { useAuth } from '../shared/features/auth/AuthContext';
import { PosCategoriesPage } from './PosCategories';
import { PosOutletsPage } from './PosOutlets';
import { PosStationsPage } from './PosStations';
import { PosTablesPage } from './PosTables';

type Section = 'categories' | 'outlets' | 'tables' | 'stations';

const SECTIONS: NavGroup<Section>[] = [
  {
    title: 'Dining',
    items: [
      { id: 'outlets', label: 'Outlets', icon: Lucide.Store },
      { id: 'tables', label: 'Tables', icon: Lucide.Grid2x2 },
    ],
  },
  { title: 'Menu', items: [{ id: 'categories', label: 'Menu categories', icon: Lucide.Tags }] },
  { title: 'Kitchen', items: [{ id: 'stations', label: 'Kitchen stations', icon: Lucide.CookingPot }] },
];

/** The set-up of the point of sale: a side list, and one page at a time beside it. */
export function PosSettingsPage() {
  const { can } = useAuth();
  // The menu's categories go with the menu; the rest is the set-up of the place.
  const groups = SECTIONS.filter((group) => can(group.title === 'Menu' ? 'pos.menu' : 'pos.setup'));
  /** The page on show, and the outlet whose tables were asked for. */
  const [target, setTarget] = useState<{ section: Section; outletId?: string }>(() => ({ section: can('pos.setup') ? 'outlets' : 'categories' }));
  const show = (section: Section, outletId?: string) => setTarget({ section, outletId });

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
      <SectionNav label="POS settings" className="lg:w-[232px]" groups={groups} active={target.section} onSelect={(section) => show(section)} />
      <div className="min-w-0 flex-1">
        {target.section === 'outlets' && <PosOutletsPage onTables={(outletId) => show('tables', outletId)} />}
        {target.section === 'tables' && <PosTablesPage outletId={target.outletId} onOutlets={() => show('outlets')} />}
        {target.section === 'categories' && <PosCategoriesPage />}
        {target.section === 'stations' && <PosStationsPage />}
      </div>
    </div>
  );
}

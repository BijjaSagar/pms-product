import * as Lucide from 'lucide-react';
import { SectionNav, type NavGroup } from '../shared/components/ui/SectionNav';
import { useAuth } from '../shared/features/auth/AuthContext';
import { PosCategoriesPage } from './PosCategories';
import { PosOutletsPage } from './PosOutlets';
import { PosStationsPage } from './PosStations';
import { PosTablesPage } from './PosTables';
import { pathOf, useAddress, useSection } from '../shared/navigation/address';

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
  const { parts, open } = useAddress();
  const [section, show] = useSection<Section>(can('pos.setup') ? 'outlets' : 'categories', groups.flatMap((group) => group.items.map((item) => item.id)));

  return (
    <div className="pms-side">
      <SectionNav label="POS settings" groups={groups} active={section} onSelect={show} />
      <div>
        {section === 'outlets' && <PosOutletsPage onTables={(outletId) => open(pathOf('settings', 'tables', outletId))} />}
        {section === 'tables' && <PosTablesPage outletId={parts[2]} onOutlets={() => show('outlets')} />}
        {section === 'categories' && <PosCategoriesPage />}
        {section === 'stations' && <PosStationsPage />}
      </div>
    </div>
  );
}

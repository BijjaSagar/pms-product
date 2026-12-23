import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageTabs, type PageTab } from '../../shared/components/ui/PageTabs';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { PosPage } from '../PosPage';
import { PosChecklistsTab } from './PosChecklists';
import { PosDishSopsTab } from './PosDishSops';

type Tab = 'checklists' | 'dishes';

const TABS: PageTab<Tab>[] = [
  { id: 'checklists', label: 'Checklists', icon: Lucide.ClipboardCheck },
  { id: 'dishes', label: 'Dish SOPs', icon: Lucide.BookOpenText },
];

/** Standard operating procedures: what staff do each day, and how each dish is made. */
export function PosSopPage() {
  const { me } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const [tab, setTab] = useState<Tab>('checklists');
  return (
    <PosPage icon={Lucide.ClipboardCheck} title="SOPs and Checklists" subtitle="What to do each day, and how each dish is made">
      <PageTabs tabs={TABS} active={tab} onChange={setTab} label="SOPs" idPrefix="pos-sop" panelId="pos-sop-panel" />
      <div id="pos-sop-panel" role="tabpanel" aria-labelledby={`pos-sop-tab-${tab}`} className="flex min-w-0 flex-col gap-4">
        {tab === 'checklists' ? <PosChecklistsTab propertyId={propertyId} /> : <PosDishSopsTab propertyId={propertyId} />}
      </div>
    </PosPage>
  );
}

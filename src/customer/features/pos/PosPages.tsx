import * as Lucide from 'lucide-react';
import type { NavTarget } from '../../../shared/config/navigation';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { usePos } from './posContext';
import { PosFloor } from './PosFloor';
import { PosKitchen } from './PosKitchen';
import { PosMenu } from './PosMenu';
import { PosPage } from './PosPage';

export function PosTablesPage({ go }: { go: (target: NavTarget) => void }) {
  return (
    <PosPage icon={Lucide.Armchair} title="Tables" subtitle="Open a table, take the order and ask for the bill">
      <PosFloor go={go} />
    </PosPage>
  );
}

export function PosKitchenPage() {
  const { can } = useAuth();
  const { tickets, stations, advance } = usePos();
  return (
    <PosPage icon={Lucide.ChefHat} title="Kitchen & Bar" subtitle="Tickets for each station: preparing, ready and served">
      <PosKitchen tickets={tickets} stations={stations} canManage={can('kitchen.manage')} onAdvance={advance} />
    </PosPage>
  );
}

export function PosMenuPage() {
  return (
    <PosPage icon={Lucide.UtensilsCrossed} title="Menu" subtitle="Items, prices before tax, tax category and station">
      <PosMenu />
    </PosPage>
  );
}

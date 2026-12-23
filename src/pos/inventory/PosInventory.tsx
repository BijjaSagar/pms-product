import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { OpsError } from '../../shared/components/ui/ops';
import { PageTabs, type PageTab } from '../../shared/components/ui/PageTabs';
import { SelectField } from '../../shared/components/ui/primitives';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { posStockApi } from '../../shared/services/posStockApi';
import { usePos } from '../posContext';
import { Empty, PosPage } from '../PosPage';
import { useServer } from '../useServer';
import { PosCountsTab } from './PosCounts';
import { PosPurchasesTab } from './PosPurchases';
import { PosStockReportTab } from './PosStockReport';
import { PosStockTab } from './PosStock';
import { PosSuppliersTab } from './PosSuppliers';

type Tab = 'stock' | 'purchases' | 'suppliers' | 'counts' | 'report';

const TABS: PageTab<Tab>[] = [
  { id: 'stock', label: 'Stock', icon: Lucide.Package },
  { id: 'purchases', label: 'Purchases', icon: Lucide.Truck },
  { id: 'suppliers', label: 'Suppliers', icon: Lucide.Contact },
  { id: 'counts', label: 'Counts', icon: Lucide.ClipboardList },
  { id: 'report', label: 'Usage and History', icon: Lucide.ChartColumn },
];

/** What each outlet keeps in stock, how it came in and where it went. */
export function PosInventoryPage() {
  const { me } = useAuth();
  const { outlets, loaded } = usePos();
  const propertyId = me?.activePropertyId ?? '';
  const [tab, setTab] = useState<Tab>('stock');
  const [picked, setPicked] = useState('');
  const outletId = outlets.some((outlet) => outlet.id === picked) ? picked : (outlets[0]?.id ?? '');
  const stock = useServer(`items:${propertyId}`, () => posStockApi.items(propertyId), 30_000);
  const items = stock.data;

  return (
    <PosPage
      icon={Lucide.Package}
      title="Inventory"
      subtitle="Stock of each outlet, purchases, counts and wastage"
      action={
        outlets.length > 1 &&
        (tab === 'stock' || tab === 'counts' || tab === 'report') && (
          <Field label="Outlet">
            <SelectField value={outletId} onChange={(e) => setPicked(e.target.value)}>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </SelectField>
          </Field>
        )
      }
    >
      <PageTabs tabs={TABS} active={tab} onChange={setTab} label="Inventory" idPrefix="pos-inventory" panelId="pos-inventory-panel" />
      <div id="pos-inventory-panel" role="tabpanel" aria-labelledby={`pos-inventory-tab-${tab}`} className="flex min-w-0 flex-col gap-4">
        {stock.problem && <OpsError message={stock.problem} onRetry={stock.reload} />}
        {loaded && !outlets.length ? (
          <Empty icon={Lucide.Store} title="No outlet yet" hint="Stock is kept for each outlet. Add the first one in POS Settings." />
        ) : !items ? (
          !stock.problem && <p className="py-8 text-center text-label text-ink-muted">Loading the stock…</p>
        ) : (
          <>
            {tab === 'stock' && <PosStockTab propertyId={propertyId} outletId={outletId} items={items} reload={stock.reload} />}
            {tab === 'purchases' && <PosPurchasesTab propertyId={propertyId} items={items} reloadStock={stock.reload} onSuppliers={() => setTab('suppliers')} />}
            {tab === 'suppliers' && <PosSuppliersTab propertyId={propertyId} />}
            {tab === 'counts' && <PosCountsTab propertyId={propertyId} outletId={outletId} items={items} reloadStock={stock.reload} />}
            {tab === 'report' && <PosStockReportTab propertyId={propertyId} outletId={outletId} />}
          </>
        )}
      </div>
    </PosPage>
  );
}

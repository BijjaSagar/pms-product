import { IconButton, NumberInput, SelectField } from '../../../../shared/components/ui/primitives';
import { useEffect, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { useAuth } from '../../../../shared/features/auth/AuthContext';
import { posApi } from '../../../../shared/services/posApi';
import type { OutletAddonLine, OutletCatalogItem, RoomRequirement } from './types';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { FilterChips, OpsEmpty } from '../../../../shared/components/ui/ops';
import { Field } from '../../../../shared/components/ui/controls';
import { formatINR } from '../../../../shared/utils/currency';
import { plural } from '../../front-desk/deskText';

interface Props {
  requirements: RoomRequirement[];
  addons: OutletAddonLine[];
  noPost: boolean;
  /** The booking is only being looked at: what it has is shown, not what could be added. */
  locked: boolean;
  defaultBillingRoute: OutletAddonLine['billingRoute'];
  onAdd: (item: OutletCatalogItem) => void;
  onUpdate: (id: string, updates: Partial<OutletAddonLine>) => void;
  onRemove: (id: string) => void;
}

export function OutletPOSSection({ requirements, addons, noPost, locked, defaultBillingRoute, onAdd, onUpdate, onRemove }: Props) {
  const { me } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const [activeOutlet, setActiveOutlet] = useState('all');
  const [catalog, setCatalog] = useState<OutletCatalogItem[]>([]);
  const [problem, setProblem] = useState('');

  // The menu is one for the property, so its categories are what the filter offers.
  useEffect(() => {
    let current = true;
    posApi.bookingAddons(propertyId).then(
      (items) => {
        if (!current) return;
        setCatalog(items.map((item) => ({ id: item.id, outletId: item.category, outletName: item.category, name: item.name, description: 'Before tax', unitPrice: Number(item.price) })));
      },
      (error: Error) => current && setProblem(error.message),
    );
    return () => {
      current = false;
    };
  }, [propertyId]);
  const outlets = useMemo(() => Array.from(new Set(catalog.map((item) => item.outletId))), [catalog]);
  const outletNames = useMemo(() => new Map(catalog.map((item) => [item.outletId, item.outletName])), [catalog]);
  const visibleCatalog = catalog.filter((item) => activeOutlet === 'all' || item.outletId === activeOutlet);
  const addonTotal = addons.reduce((sum, addon) => sum + addon.unitPrice * addon.quantity, 0);

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle
        title="Outlet and point of sale charges"
        subtitle={locked ? 'Items from the POS menu on this booking' : 'Add items from the POS menu to this booking'}
        action={<span className="tnum text-label text-ink-secondary">{plural(addons.length, 'item')} · {formatINR(addonTotal)}</span>}
      />

      {noPost && <div className="pms-notice pms-notice-warning flex items-start gap-2" role="status"><Lucide.Info size={16} className="mt-0.5 flex-none" aria-hidden="true" /><span>No post is on: add-ons are settled directly and do not go on the room bill</span></div>}

      {!locked && <div>
        <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-body font-semibold text-ink">Available services</h3><span className="text-label text-ink-secondary">Prices before tax</span></div>
        <div className="mb-2">
          <FilterChips
            label="Filter the menu by category"
            value={activeOutlet}
            onChange={setActiveOutlet}
            options={[{ id: 'all', label: 'All' }, ...outlets.map((id) => ({ id, label: outletNames.get(id) ?? id }))]}
          />
        </div>
        {catalog.length === 0 && <p className="text-label text-ink-secondary">{problem || 'Nothing is on sale on the POS menu yet'}</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
          {visibleCatalog.map((item) => (
            <article key={item.id} className="pms-panel flex items-center justify-between gap-2 !py-2">
              <div className="min-w-0">
                <p className="truncate text-body font-medium text-ink" title={item.name}>{item.name}</p>
                <p className="tnum truncate text-label text-ink-secondary">{formatINR(item.unitPrice)} · {item.outletName}</p>
              </div>
              <IconButton onClick={() => onAdd(item)} aria-label={`Add ${item.name}`} title={`Add ${item.name}`}><Lucide.Plus size={16} /></IconButton>
            </article>
          ))}
        </div>
      </div>}

      <div className={locked ? '' : 'border-t border-hairline pt-3'}>
        <div className="flex items-center justify-between gap-2"><h3 className="text-body font-semibold text-ink">Booking add-ons</h3><span className="text-label text-ink-secondary">Not posted until check-in</span></div>
        {addons.length === 0 ? (
          <OpsEmpty icon={Lucide.PackageOpen} title={locked ? 'No add-ons on this booking' : 'No add-ons selected'} hint={locked ? undefined : 'Choose a service above to add it to this booking'} />
        ) : (
          <div className="flex flex-col divide-y divide-hairline">
            {addons.map((addon) => (
              <div key={addon.id} className="grid grid-cols-1 items-end gap-3 py-3 @xs:grid-cols-2 @2xl:grid-cols-[minmax(0,1fr)_10rem_9rem_5rem_auto]">
                <div className="min-w-0 self-center @xs:col-span-2 @2xl:col-span-1"><p className="truncate text-body font-medium text-ink">{addon.name}</p><p className="tnum text-label text-ink-secondary">{addon.outletName} · {formatINR(addon.unitPrice)} each</p></div>
                <Field label="Room">
                  <SelectField value={addon.roomRequirementId} onChange={(event) => onUpdate(addon.id, { roomRequirementId: event.target.value })}>
                    {requirements.map((room) => <option key={room.id} value={room.id}>Room {room.roomIndex} · {room.category}</option>)}
                  </SelectField>
                </Field>
                <Field label="Bill to">
                  <SelectField value={noPost ? 'Direct Settlement' : addon.billingRoute === 'Default' ? defaultBillingRoute : addon.billingRoute} disabled={noPost} onChange={(event) => onUpdate(addon.id, { billingRoute: event.target.value as OutletAddonLine['billingRoute'] })}>
                    <option value="To Guest">Guest</option><option value="To Company">Company</option><option value="To Travel Agent">Travel agent</option><option value="Direct Settlement">Direct settlement</option>
                  </SelectField>
                </Field>
                <Field label="Quantity">
                  <NumberInput whole min={1} max={99} value={addon.quantity} onChange={(quantity) => onUpdate(addon.id, { quantity })} className="w-full text-center" />
                </Field>
                {!locked && <IconButton variant="plain" onClick={() => onRemove(addon.id)} aria-label={`Remove ${addon.name}`} className="text-ink-secondary hover:text-danger-text"><Lucide.Trash2 size={16} /></IconButton>}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

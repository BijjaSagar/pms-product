import * as Lucide from 'lucide-react';
import type { SyncSettings } from '../../../../shared/types/channelManager';
import { Switch } from '../../../../shared/components/ui/controls';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

interface Props {
  settings: SyncSettings;
  onChange: (key: keyof SyncSettings, value: boolean | string) => void;
}

const RULES: Array<{ key: keyof Pick<SyncSettings, 'availability' | 'rates' | 'restrictions' | 'minStay' | 'stopSell'>; label: string; detail: string; icon: Lucide.LucideIcon }> = [
  { key: 'availability', label: 'Availability', detail: 'Room inventory and allotments', icon: Lucide.BedDouble },
  { key: 'rates', label: 'Rates', detail: 'Base rates and rate-plan changes', icon: Lucide.Tag },
  { key: 'restrictions', label: 'Restrictions', detail: 'Closed-to-arrival and departure rules', icon: Lucide.LockKeyhole },
  { key: 'minStay', label: 'Minimum stay', detail: 'Minimum-night requirements', icon: Lucide.Moon },
  { key: 'stopSell', label: 'Stop sell', detail: 'Close dates to new channel bookings', icon: Lucide.Ban },
];

export function ChannelRestrictionsPanel({ settings, onChange }: Props) {
  return (
    <Card role="region" aria-label="Sync rules">
      <CardTitle title="Sync rules" subtitle="Choose which property changes are sent to connected channels" />
      <div className="pms-rows">
        {RULES.map(({ key, label, detail, icon: Icon }) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2"><Icon size={16} className="flex-none text-ink-secondary" aria-hidden="true" /><div className="min-w-0"><p className="text-label font-medium text-ink">{label}</p><p className="mt-0.5 text-label text-ink-secondary">{detail}</p></div></div>
            <Switch checked={settings[key]} onChange={(next) => onChange(key, next)} label={`Sync ${label}`} />
          </div>
        ))}
      </div>
      <div className="pms-card-foot">Rules are saved locally in this demo. Paused channels will not receive updates.</div>
    </Card>
  );
}

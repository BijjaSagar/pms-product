import * as Lucide from 'lucide-react';
import { inputClass } from '../../../../shared/utils/styling';
import type { SyncSettings } from '../../../../shared/types/channelManager';
import { Field, Switch } from '../../../../shared/components/ui/controls';
import { Button, ListItem, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { Card } from '../../../../shared/components/ui/display';

interface Props {
  settings: SyncSettings;
  expanded: boolean;
  onToggleExpanded: () => void;
  onChange: (key: keyof SyncSettings, value: boolean | string) => void;
  onSave: () => void;
}

const SYNC_OPTIONS: Array<{ key: keyof Pick<SyncSettings, 'availability' | 'rates' | 'restrictions' | 'minStay' | 'stopSell' | 'autoSync'>; label: string; detail: string; icon: Lucide.LucideIcon }> = [
  { key: 'availability', label: 'Availability', detail: 'Room inventory updates', icon: Lucide.BedDouble },
  { key: 'rates', label: 'Rates', detail: 'Rate and plan updates', icon: Lucide.Tag },
  { key: 'restrictions', label: 'Restrictions', detail: 'Arrival / departure rules', icon: Lucide.LockKeyhole },
  { key: 'minStay', label: 'Minimum stay', detail: 'Stay-length requirements', icon: Lucide.Moon },
  { key: 'stopSell', label: 'Stop sell', detail: 'Close dates for sale', icon: Lucide.Ban },
  { key: 'autoSync', label: 'Automatic sync', detail: 'Run every 15 minutes', icon: Lucide.RefreshCw },
];

export function SyncSettingsPanel({ settings, expanded, onToggleExpanded, onChange, onSave }: Props) {
  return (
    <Card role="region" aria-labelledby="sync-settings-title">
      <ListItem type="button" onClick={onToggleExpanded} aria-expanded={expanded} aria-controls="sync-settings-content" className="flex w-full items-center justify-between gap-2 text-left">
        <span className="flex min-w-0 items-center gap-2">
          <Lucide.Settings2 size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
          <span className="min-w-0"><span id="sync-settings-title" className="block text-body font-semibold text-ink">Global sync settings</span><span className="mt-0.5 block text-label text-ink-secondary">Choose which updates are distributed to your channels.</span></span>
        </span>
        <span className="flex flex-none items-center gap-2 text-label font-medium text-ink-secondary"><span className="hidden sm:inline">{settings.autoSync ? 'Auto-sync on' : 'Auto-sync paused'}</span><Lucide.ChevronDown size={16} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} /></span>
      </ListItem>
      {expanded && (
        <div id="sync-settings-content" className="border-t px-3 py-2 sm:px-3 border-hairline">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {SYNC_OPTIONS.map(({ key, label, detail, icon: Icon }) => (
              <div key={key} className="pms-toggle-row flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2"><Icon size={16} className="flex-none text-primary" /><span className="min-w-0"><span className="block font-medium text-ink">{label}</span><span className="mt-0.5 block text-label text-ink-secondary">{detail}</span></span></span>
                <Switch checked={settings[key]} onChange={(next) => onChange(key, next)} label={label} />
              </div>
            ))}
          </div>
          <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
            <Field label="Sync time zone">
              <SelectField value={settings.timeZone} onChange={(event) => onChange('timeZone', event.target.value)} className={`${inputClass()}`}>
                <option value="Asia/Kolkata">(GMT+05:30) India Standard Time</option>
                <option value="UTC">(GMT+00:00) Coordinated Universal Time</option>
                <option value="Europe/Paris">(GMT+01:00) Central European Time</option>
                <option value="America/New_York">(GMT-05:00) Eastern Time</option>
                <option value="Asia/Singapore">(GMT+08:00) Singapore Time</option>
              </SelectField>
            </Field>
            <Field label="Default markup (%)">
              <TextField type="number" min={0} max={100} value={settings.defaultMarkup} onChange={(event) => onChange('defaultMarkup', event.target.value)} className={`${inputClass()}`} />
            </Field>
          </div>
          <div className="mt-2 flex flex-col gap-2 border-t pt-2 sm:flex-row sm:items-center sm:justify-between border-hairline">
            <p className="text-label text-ink-secondary">Settings are stored in this demo session only.</p>
            <Button variant="secondary" type="button" onClick={onSave} ><Lucide.Check size={16} /> Save settings</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

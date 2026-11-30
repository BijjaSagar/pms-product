import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Switch } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { otaChannelApi } from '../../../shared/services/otaChannelApi';
import { platformSettingsApi } from '../../../shared/services/platformSettingsApi';
import type { PlatformSettingsSummary } from '../../../shared/services/platformSettingsApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { WhatsAppPanel } from './WhatsAppPanel';
import type { SettingsArea } from './settingsAreas';

const versionBadge = (version: number | null) =>
  version === null ? <Badge tone="neutral" size="sm">Never saved</Badge> : <Badge tone="info" size="sm">Version {version}</Badge>;

const sameCodes = (a: string[], b: string[]) => a.length === b.length && a.every((code) => b.includes(code));

/** The master list with one switch per channel: which OTAs this property's owner may connect. */
function ChannelsPanel({ propertyId, summary, onSaved }: { propertyId: string; summary: PlatformSettingsSummary; onSaved: () => void }) {
  const { enabledCodes, version } = summary.channels;
  const master = useApiResource(() => otaChannelApi.listAll(), []);
  // What the switches show: the saved list until the person changes something.
  const [edited, setEdited] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const chosen = edited ?? enabledCodes;
  const dirty = edited !== null && !sameCodes(edited, enabledCodes);

  const set = (code: string, on: boolean) => setEdited(on ? [...chosen.filter((c) => c !== code), code] : chosen.filter((c) => c !== code));

  const save = async () => {
    setSaving(true);
    try {
      await platformSettingsApi.saveChannels(propertyId, chosen);
      toast('Channels saved', { detail: `${chosen.length} enabled for ${summary.propertyName}.`, tone: 'success' });
      onSaved();
    } catch (cause) {
      toast('Could not save the channels', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle
        title="OTA channels"
        subtitle="The channels this property's owner may connect. Add or switch off channels in the console's OTA channels list."
        icon={Lucide.Share2}
        badge={versionBadge(version)}
      />
      {master.error && !master.data ? (
        <div role="alert" className="flex flex-col items-start gap-3 py-3 text-body text-danger-text">
          <span>Could not load the OTA list: {master.error}</span>
          <Button variant="secondary" onClick={master.refresh} icon={<Lucide.RefreshCw size={14} />}>
            Try again
          </Button>
        </div>
      ) : !master.data ? (
        <CardSkeleton lines={4} label="Loading channels" />
      ) : master.data.length === 0 ? (
        <p className="py-3 text-body text-ink-secondary">The OTA list is empty. Add channels in the console first.</p>
      ) : (
        <ul className="divide-y divide-divider" aria-label="OTA channels">
          {master.data.map((channel) => {
            const on = chosen.includes(channel.code);
            // A channel switched off in the list cannot be newly enabled; one already enabled may be switched off here.
            const blocked = !channel.isActive && !enabledCodes.includes(channel.code);
            return (
              <li key={channel.code} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">
                    {channel.name}
                    {!channel.isActive ? <Badge tone="neutral" size="sm">Off in the OTA list</Badge> : null}
                  </span>
                  <span className="block text-label text-ink-secondary">
                    {channel.region ?? 'No region'}
                    {!channel.isActive && on ? ' · the owner is not offered it while it is off' : ''}
                  </span>
                </span>
                <Switch label={`${channel.name} enabled for this property`} checked={on} disabled={saving || blocked} onChange={(next) => set(channel.code, next)} />
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3">
        <p className="text-label text-ink-secondary">Every change you save is kept as a new version.</p>
        <span className="flex gap-2">
          <Button variant="secondary" disabled={!dirty || saving} onClick={() => setEdited(null)}>
            Reset
          </Button>
          <Button variant="primary" disabled={!dirty || saving} onClick={() => void save()} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}>
            {saving ? 'Saving…' : 'Save channels'}
          </Button>
        </span>
      </div>
    </Card>
  );
}

/** The panel for one area, with its loading and error states. */
export function AreaPanel({
  area,
  propertyId,
  summary,
  error,
  onRetry,
}: {
  area: SettingsArea;
  propertyId: string;
  summary: PlatformSettingsSummary | null;
  error: string | null;
  onRetry: () => void;
}) {
  if (error && !summary) {
    return (
      <Card>
        <div role="alert" className="flex flex-col items-start gap-3 text-body text-danger-text">
          <span>Could not load the settings: {error}</span>
          <Button variant="secondary" onClick={onRetry} icon={<Lucide.RefreshCw size={14} />}>
            Try again
          </Button>
        </div>
      </Card>
    );
  }
  if (!summary) return <CardSkeleton lines={4} label="Loading settings" />;
  if (area === 'channels') return <ChannelsPanel propertyId={propertyId} summary={summary} onSaved={onRetry} />;
  return <WhatsAppPanel propertyId={propertyId} propertyName={summary.propertyName} connection={summary.whatsapp} onSaved={onRetry} />;
}

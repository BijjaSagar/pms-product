import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton, PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { SettingsHeader, UnsavedBar } from '../../../shared/components/layout/SettingsLayout';
import { Switch } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { otaChannelApi } from '../../../shared/services/otaChannelApi';
import { platformSettingsApi } from '../../../shared/services/platformSettingsApi';
import type { PlatformSettingsSummary } from '../../../shared/services/platformSettingsApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { VersionBadge, WhatsAppPanel } from './WhatsAppPanel';
import type { SettingsArea } from './settingsAreas';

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
      // The switches keep the saved choice until the refreshed summary agrees with it.
      onSaved();
    } catch (cause) {
      toast('Could not save the channels', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const channels = master.data;
  const enabledCount = channels ? channels.filter((channel) => chosen.includes(channel.code)).length : chosen.length;

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader
        title="OTA Channels"
        description="The booking channels this property's owner may connect. Every change you save is kept as a new version."
        action={<VersionBadge version={version} />}
      />

      <Card>
        <CardTitle
          icon={Lucide.Share2}
          title="Channels for this Property"
          subtitle="Add a channel, or switch one off for every property, in the console's OTA channels list."
          badge={channels ? <Badge tone="neutral" size="sm">{enabledCount} of {channels.length} enabled</Badge> : undefined}
        />
        {master.error && !channels ? (
          <div role="alert" className="flex flex-col items-start gap-3 py-2 text-body text-danger-text">
            <span>Could not load the OTA list: {master.error}</span>
            <Button variant="secondary" onClick={master.refresh} icon={<Lucide.RefreshCw size={14} />}>
              Try again
            </Button>
          </div>
        ) : !channels ? (
          <CardSkeleton lines={4} label="Loading channels" />
        ) : channels.length === 0 ? (
          <p className="py-2 text-body text-ink-secondary">The OTA list is empty. Add channels in the console first.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 2xl:grid-cols-3" aria-label="OTA channels">
            {channels.map((channel) => {
              const on = chosen.includes(channel.code);
              // A channel switched off in the list cannot be newly enabled; one already enabled may be switched off here.
              const blocked = !channel.isActive && !enabledCodes.includes(channel.code);
              return (
                <li
                  key={channel.code}
                  className={`flex min-h-[44px] min-w-0 items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${on ? 'border-primary/40 bg-primary/5' : 'border-border bg-surface'} ${blocked ? 'opacity-70' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold leading-snug text-ink">
                      <span className="min-w-0 break-words">{channel.name}</span>
                      {!channel.isActive ? <Badge tone="neutral" size="sm">Off in the OTA list</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-label text-ink-secondary">
                      {channel.region ?? 'No region'}
                      {!channel.isActive && on ? ' · not offered to the owner while it is off' : ''}
                    </span>
                  </span>
                  <Switch label={`${channel.name} enabled for this property`} checked={on} disabled={saving || blocked} onChange={(next) => set(channel.code, next)} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <UnsavedBar dirty={dirty} saving={saving} onSave={() => void save()} onDiscard={() => setEdited(null)} saveLabel="Save Channels" />
    </div>
  );
}

/** The screen for one platform area, with its loading and error states. */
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
      <div role="alert" className="pms-card flex flex-col items-center gap-3 p-8 text-center text-body text-danger-text">
        <span>Could not load the settings: {error}</span>
        <Button variant="secondary" onClick={onRetry} icon={<Lucide.RefreshCw size={14} />}>
          Try again
        </Button>
      </div>
    );
  }
  if (!summary) return <PanelLoadState label="Loading settings" />;
  if (area === 'channels') return <ChannelsPanel propertyId={propertyId} summary={summary} onSaved={onRetry} />;
  return <WhatsAppPanel propertyId={propertyId} propertyName={summary.propertyName} connection={summary.whatsapp} onSaved={onRetry} />;
}

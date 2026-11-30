import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import { toast } from '../../../shared/utils/toast';
import { displayError } from '../../../shared/services/errors';
import { otaChannelApi, type OtaChannel } from '../../../shared/services/otaChannelApi';
import { useApiResource } from '../../../shared/services/useApiResource';

function OtaDialog({ ota, nextOrder, onClose, onSaved }: { ota: OtaChannel | null; nextOrder: number; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(ota?.name ?? '');
  const [region, setRegion] = useState(ota?.region ?? '');
  const [sortOrder, setSortOrder] = useState(String(ota?.sortOrder ?? nextOrder));
  const [isActive, setIsActive] = useState(ota?.isActive ?? true);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const order = Number(sortOrder);
  const errors = {
    name: name.trim().length < 2 ? 'Enter the OTA name.' : undefined,
    sortOrder: !Number.isInteger(order) || order < 0 ? 'Use a whole number, 0 or more.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.sortOrder) return;
    setSaving(true);
    setError(null);
    try {
      const body = { name: name.trim(), region: region.trim(), isActive, sortOrder: order };
      if (ota) await otaChannelApi.update(ota.code, body);
      else await otaChannelApi.create(body);
      toast(ota ? 'OTA updated' : 'OTA added', { detail: `${body.name} ${isActive ? 'can now be enabled for properties.' : 'is hidden from every property.'}`, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={ota ? `Edit ${ota.name}` : 'Add an OTA'}
      subtitle="A property can use only the OTAs you enable for it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={saving}
            icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}
          >
            {saving ? 'Saving…' : ota ? 'Save changes' : 'Add OTA'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 py-2 sm:grid-cols-2">
        <Field label="OTA name" required error={attempted ? errors.name : undefined} className="sm:col-span-2">
          <TextField autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="e.g. Booking.com" />
        </Field>
        <Field label="Region" hint="Shown under the name, e.g. Global or India.">
          <TextField value={region} maxLength={60} onChange={(e) => setRegion(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Position" error={attempted ? errors.sortOrder : undefined} hint="Lowest shows first.">
          <TextField inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} autoComplete="off" />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 sm:col-span-2">
          <span>
            <span className="block text-body font-semibold text-ink">Switched on</span>
            <span className="block text-label text-ink-secondary">Off hides it from every property and stops it being enabled for any.</span>
          </span>
          <Switch label="Switched on" checked={isActive} onChange={setIsActive} />
        </div>
        {error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

type Dialog = { kind: 'none' } | { kind: 'edit'; ota: OtaChannel | null };

/** SUPER_ADMIN only: the master list of OTAs. Each property gets the ones enabled for it in its platform settings. */
export function OtaChannelsAdmin() {
  const otas = useApiResource(() => otaChannelApi.listAll(), []);
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const [busy, setBusy] = useState<string | null>(null);
  const list = otas.data;

  const close = () => setDialog({ kind: 'none' });
  const saved = () => {
    close();
    otas.refresh();
  };

  const toggle = async (ota: OtaChannel, isActive: boolean) => {
    setBusy(ota.code);
    try {
      await otaChannelApi.update(ota.code, { isActive });
      toast(isActive ? 'OTA switched on' : 'OTA switched off', { detail: `${ota.name} is ${isActive ? 'available to enable for properties' : 'hidden from every property'}.`, tone: 'success' });
      otas.refresh();
    } catch (cause) {
      toast('Could not change the OTA', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardTitle
        title="OTA channels"
        subtitle="The booking channels the platform offers. Switch one off to hide it everywhere."
        icon={Lucide.Share2}
        action={
          <Button variant="primary" onClick={() => setDialog({ kind: 'edit', ota: null })} icon={<Lucide.Plus size={14} />}>
            Add OTA
          </Button>
        }
      />

      {!list && otas.loading ? (
        <CardSkeleton lines={5} label="Loading OTAs" />
      ) : otas.error && !list ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the OTAs: {otas.error}
        </p>
      ) : list && list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Lucide.Share2 size={28} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">No OTAs yet</p>
          <p className="text-label text-ink-secondary">Properties have no channels until at least one active OTA exists and is enabled for them.</p>
        </div>
      ) : list ? (
        <div className={`mt-3 ${otas.loading ? 'opacity-60' : ''}`} aria-busy={otas.loading}>
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>OTA</th>
                  <th>REGION</th>
                  <th>POSITION</th>
                  <th>SWITCHED ON</th>
                  <th className="text-right">ACTION</th>
                </tr>
              </thead>
              <tbody>
                {list.map((ota) => (
                  <tr key={ota.code}>
                    <td>
                      <span className="flex items-center gap-2 text-label font-semibold text-ink">
                        {ota.name}
                        {!ota.isActive ? (
                          <Badge tone="neutral" size="sm">
                            Off
                          </Badge>
                        ) : null}
                      </span>
                    </td>
                    <td className="text-label text-ink-secondary">{ota.region ?? '—'}</td>
                    <td className="tnum text-label text-ink-secondary">{ota.sortOrder}</td>
                    <td>
                      <Switch label={`${ota.name} switched on`} checked={ota.isActive} disabled={busy === ota.code} onChange={(next) => void toggle(ota, next)} />
                    </td>
                    <td className="text-right">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <IconButton title={`Edit ${ota.name}`} aria-label={`Edit ${ota.name}`} onClick={() => setDialog({ kind: 'edit', ota })}>
                          <Lucide.Pencil size={14} />
                        </IconButton>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        </div>
      ) : null}

      {dialog.kind === 'edit' ? <OtaDialog ota={dialog.ota} nextOrder={(list?.reduce((m, o) => Math.max(m, o.sortOrder), 0) ?? 0) + 1} onClose={close} onSaved={saved} /> : null}
    </Card>
  );
}

import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, TableContainer } from '../../../shared/components/ui/display';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import { toast } from '../../../shared/utils/toast';
import { displayError } from '../../../shared/services/errors';
import { otaChannelApi, type OtaChannel } from '../../../shared/services/otaChannelApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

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
      subtitle="A property can use only the OTAs you enable for it"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={saving}
            icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}
          >
            {saving ? 'Saving…' : ota ? 'Save changes' : 'Add OTA'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-2 gap-y-2 py-2 sm:grid-cols-2">
        <Field label="OTA name" required error={attempted ? errors.name : undefined} className="sm:col-span-2">
          <TextField autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="e.g. Booking.com" />
        </Field>
        <Field label="Region" hint="Shown under the name, e.g. Global or India">
          <TextField value={region} maxLength={60} onChange={(e) => setRegion(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Position" error={attempted ? errors.sortOrder : undefined} hint="Lowest shows first">
          <TextField inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} autoComplete="off" />
        </Field>
        <div className="pms-panel flex items-center justify-between gap-2 sm:col-span-2">
          <span>
            <span className="block text-body font-medium text-ink">Switched on</span>
            <span className="block text-label text-ink-secondary">Off hides it from every property and stops it being enabled for any.</span>
          </span>
          <Switch label="Switched on" checked={isActive} onChange={setIsActive} />
        </div>
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger sm:col-span-2">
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
    <div className="pms-page">
      <PageHeader
        title="OTA channels"
        subtitle="The booking channels the platform offers. Switch one off to hide it everywhere"
        action={
          <Button variant="primary" onClick={() => setDialog({ kind: 'edit', ota: null })} icon={<Lucide.Plus size={16} />}>
            Add OTA
          </Button>
        }
      />
      <Card>
      {!list && otas.loading ? (
        <CardSkeleton lines={5} label="Loading OTAs" />
      ) : otas.error && !list ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the OTAs: {otas.error}
        </p>
      ) : list && list.length === 0 ? (
        <OpsEmpty icon={Lucide.Share2} title="No OTAs yet" hint="Properties have no channels until at least one active OTA exists and is enabled for them" />
      ) : list ? (
        <TableContainer busy={otas.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>OTA</TableHeaderCell>
                  <TableHeaderCell>Region</TableHeaderCell>
                  <TableHeaderCell>Position</TableHeaderCell>
                  <TableHeaderCell>Switched on</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((ota) => (
                  <TableRow key={ota.code}>
                    <TableCell>
                      <span className="flex items-center gap-2 text-label font-medium text-ink">
                        {ota.name}
                        {!ota.isActive ? (
                          <Badge tone="neutral">
                            Off
                          </Badge>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell className="text-ink-secondary">{ota.region ?? '—'}</TableCell>
                    <TableCell className="tnum text-ink-secondary">{ota.sortOrder}</TableCell>
                    <TableCell>
                      <Switch label={`${ota.name} switched on`} checked={ota.isActive} disabled={busy === ota.code} onChange={(next) => void toggle(ota, next)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center justify-end gap-2">
                        <IconButton title={`Edit ${ota.name}`} aria-label={`Edit ${ota.name}`} onClick={() => setDialog({ kind: 'edit', ota })}>
                          <Lucide.Pencil size={16} />
                        </IconButton>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
      ) : null}

      {dialog.kind === 'edit' ? <OtaDialog ota={dialog.ota} nextOrder={(list?.reduce((m, o) => Math.max(m, o.sortOrder), 0) ?? 0) + 1} onClose={close} onSaved={saved} /> : null}
      </Card>
    </div>
  );
}

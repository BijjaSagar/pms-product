import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { housekeepingStatusApi, type HousekeepingPermissionKey, type HousekeepingStatusDetails, type HousekeepingStatusInput } from '../../../../shared/services/housekeepingStatusApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button, Checkbox, IconButton, SelectField, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { ConfirmDialog, Modal } from '../../../../shared/components/ui/overlays';
import { SegmentedControl } from '../../../../shared/components/ui/SegmentedControl';
import type { SegmentOption } from '../../../../shared/components/ui/SegmentedControl';
import { Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { TableStateRows } from '../../../../shared/components/feedback/Skeleton';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { EmptyNote } from '../../../../shared/components/ui/ops';
import { useKept } from '../../../../shared/navigation/address';

type HkTab = 'configuration' | 'room-assignment';

const TABS: SegmentOption<HkTab>[] = [
  { id: 'configuration', label: 'Configuration', Icon: Lucide.SlidersHorizontal },
  { id: 'room-assignment', label: 'Room assignment', Icon: Lucide.UserCheck },
];

const PERMISSIONS: { key: HousekeepingPermissionKey; label: string }[] = [
  { key: 'NONE', label: 'No permission required' },
  { key: 'CLEAN', label: 'All users who can mark a room as clean' },
  { key: 'DIRTY', label: 'All users who can mark a room as dirty' },
  { key: 'TO_BE_INSPECTED', label: 'All users who can mark room as to be inspected' },
  { key: 'INSPECTED', label: 'All users who can mark a room as inspected' },
  { key: 'UNDER_MAINTENANCE', label: 'All users who can mark a room as under maintenance' },
];

type FlagKey = 'checkinDefault' | 'checkoutDefault' | 'roomChangeDefault' | 'availableForParkingLot' | 'allowCheckin' | 'checkinHardStop';

const DEFAULT_FLAGS: { key: FlagKey; label: string }[] = [
  { key: 'checkinDefault', label: 'Check in' },
  { key: 'checkoutDefault', label: 'Check out' },
  { key: 'roomChangeDefault', label: 'Room change' },
];

const DETAIL_FLAGS: { key: FlagKey; label: string }[] = [
  { key: 'availableForParkingLot', label: 'Available for parking lot' },
  { key: 'allowCheckin', label: 'Allow check in' },
  { key: 'checkinHardStop', label: 'Hard stop' },
];

// palette-allow: the colour a new housekeeping status starts with
const NEW_STATUS_COLOR = '#2e9e5b';

/** What the dialog works on. `id` is null while a new status is being added. */
interface StatusForm extends Record<FlagKey, boolean> {
  id: string | null;
  name: string;
  color: string;
  abbreviation: string;
  description: string;
  permissionRequired: HousekeepingPermissionKey;
}

const EMPTY_FORM: StatusForm = {
  id: null,
  name: '',
  color: NEW_STATUS_COLOR,
  abbreviation: '',
  description: '',
  permissionRequired: 'NONE',
  checkinDefault: false,
  checkoutDefault: false,
  roomChangeDefault: false,
  availableForParkingLot: false,
  allowCheckin: false,
  checkinHardStop: false,
};

const toForm = (s: HousekeepingStatusDetails): StatusForm => ({
  id: s.id,
  name: s.name,
  color: s.color,
  abbreviation: s.abbreviation,
  description: s.description ?? '',
  permissionRequired: s.permissionRequired,
  checkinDefault: s.checkinDefault,
  checkoutDefault: s.checkoutDefault,
  roomChangeDefault: s.roomChangeDefault,
  availableForParkingLot: s.availableForParkingLot,
  allowCheckin: s.allowCheckin,
  checkinHardStop: s.checkinHardStop,
});

function Mark({ on }: { on: boolean }) {
  return on ? <Lucide.Check size={16} className="text-success-text" aria-label="Yes" /> : <span className="text-ink-disabled" aria-label="No">—</span>;
}

function Configuration({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const load = useCallback(() => housekeepingStatusApi.list(propertyId), [propertyId]);
  const resource = useApiResource(load);
  const statuses = resource.data ?? [];

  const [editing, setEditing] = useState<StatusForm | null>(null);
  const [deleting, setDeleting] = useState<HousekeepingStatusDetails | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editing) return;
    if (editing.name.trim() === '' || editing.abbreviation.trim() === '') {
      toast('Name and abbreviation are required', { tone: 'warning' });
      return;
    }
    const body: HousekeepingStatusInput = {
      name: editing.name.trim(),
      color: editing.color,
      abbreviation: editing.abbreviation.trim(),
      description: editing.description.trim() || null,
      permissionRequired: editing.permissionRequired,
      checkinDefault: editing.checkinDefault,
      checkoutDefault: editing.checkoutDefault,
      roomChangeDefault: editing.roomChangeDefault,
      availableForParkingLot: editing.availableForParkingLot,
      allowCheckin: editing.allowCheckin,
      checkinHardStop: editing.checkinHardStop,
    };
    setSaving(true);
    try {
      if (editing.id === null) await housekeepingStatusApi.create(propertyId, body);
      else await housekeepingStatusApi.update(propertyId, editing.id, body);
      resource.refresh();
      setEditing(null);
      toast(editing.id === null ? 'Housekeeping status added' : 'Housekeeping status updated', { tone: 'success' });
    } catch (err) {
      toast('Could not save the housekeeping status', { detail: displayError(err), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (status: HousekeepingStatusDetails) => {
    try {
      await housekeepingStatusApi.remove(propertyId, status.id);
      resource.refresh();
      toast(`Deleted ${status.name}`, { tone: 'success' });
    } catch (err) {
      toast('Could not delete the housekeeping status', { detail: displayError(err), tone: 'danger' });
    }
  };

  const adminOnly = 'Only administrators can change housekeeping statuses';
  const flagBox = ({ key, label }: { key: FlagKey; label: string }) =>
    editing && (
      <Checkbox label={`${label}`} type="checkbox" checked={editing[key]} onChange={(e) => setEditing({ ...editing, [key]: e.target.checked })} />
    );

  return (
    <>
      <Card>
        <CardTitle
          title="Housekeeping statuses"
          subtitle="The statuses a room can have and what each one allows"
          action={
            <Button
              variant="primary"
              type="button"
              onClick={() => setEditing(EMPTY_FORM)}
              disabled={!canEdit}
              title={canEdit ? undefined : adminOnly}
              icon={<Lucide.Plus size={16} />}
            >
              Add status
            </Button>
          }
        />
        <TableContainer>
          <Table className="min-w-[860px] [&_th]:!whitespace-normal [&_th]:align-bottom">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Colour</TableHeaderCell>
                <TableHeaderCell>Display order</TableHeaderCell>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Abbreviation</TableHeaderCell>
                <TableHeaderCell>Check-in default</TableHeaderCell>
                <TableHeaderCell>Check-out default</TableHeaderCell>
                <TableHeaderCell>Room change default</TableHeaderCell>
                <TableHeaderCell>Allow check-in</TableHeaderCell>
                <TableHeaderCell>Check-in hard stop</TableHeaderCell>
                <TableHeaderCell>Available for parking lot</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statuses.map((status) => (
                <TableRow key={status.id} className="border-b border-hairline last:border-b-0">
                  <TableCell>
                    <span
                      className="block h-5 w-8 rounded border border-border"
                      style={{ background: status.color }}
                      aria-label={`Color ${status.color}`}
                    />
                  </TableCell>
                  <TableCell className="text-ink-secondary">{status.displayOrder}</TableCell>
                  <TableCell className="whitespace-nowrap font-semibold text-ink">{status.name}</TableCell>
                  <TableCell className="text-ink-secondary">{status.abbreviation}</TableCell>
                  <TableCell><Mark on={status.checkinDefault} /></TableCell>
                  <TableCell><Mark on={status.checkoutDefault} /></TableCell>
                  <TableCell><Mark on={status.roomChangeDefault} /></TableCell>
                  <TableCell><Mark on={status.allowCheckin} /></TableCell>
                  <TableCell><Mark on={status.checkinHardStop} /></TableCell>
                  <TableCell><Mark on={status.availableForParkingLot} /></TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <IconButton title={`Edit ${status.name}`} onClick={() => setEditing(toForm(status))} disabled={!canEdit}>
                        <Lucide.Pencil size={16} />
                      </IconButton>
                      <IconButton
                        title={`Delete ${status.name}`}
                        onClick={() => setDeleting(status)}
                        disabled={!canEdit}
                        className="hover:text-danger-text"
                      >
                        <Lucide.Trash2 size={16} />
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {statuses.length === 0 && (
                <TableStateRows cols={11} loading={resource.loading} error={resource.error} empty="No housekeeping statuses yet" />
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id === null ? 'Add housekeeping status' : `Edit ${editing?.name}`}
        subtitle="Name, colour and what this status allows"
        wide
      >
        {editing && (
          <div className="flex flex-col gap-2 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Name">
                <TextField value={editing.name} maxLength={60} autoFocus onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </Field>
              <Field label="Color">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={editing.color}
                    aria-label="Color"
                    onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                    className="h-9 w-14 cursor-pointer rounded border border-border bg-transparent p-0.5"
                  />
                  <span className="text-label text-ink-secondary">{editing.color}</span>
                </div>
              </Field>
              <Field label="Abbreviation">
                <TextField value={editing.abbreviation} maxLength={10} onChange={(e) => setEditing({ ...editing, abbreviation: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description">
                  <TextArea rows={2} value={editing.description} maxLength={500} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Permissions required by users to update status of this HK status">
                  <SelectField
                    value={editing.permissionRequired}
                    onChange={(e) => setEditing({ ...editing, permissionRequired: e.target.value as HousekeepingPermissionKey })}
                  >
                    {PERMISSIONS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              </div>
            </div>

            <div>
              <p className="pms-label mb-1">Mark as Default on following actions</p>
              <div className="flex flex-wrap gap-x-2 gap-y-2">{DEFAULT_FLAGS.map(flagBox)}</div>
            </div>

            <div>
              <p className="pms-label mb-1">Additional details</p>
              <div className="flex flex-wrap gap-x-2 gap-y-2">{DETAIL_FLAGS.map(flagBox)}</div>
            </div>

            <div className="flex justify-end gap-2 border-t border-hairline pt-2">
              <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleSave()}
                disabled={saving}
                icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : <Lucide.Save size={16} />}
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? handleDelete(deleting) : undefined)}
        title="Delete housekeeping status"
        body={`Delete ${deleting?.name}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
      />
    </>
  );
}

export function HouseKeepingTab({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const [tab, setTab] = useKept<HkTab>('tab', 'configuration');
  return (
    <div className="pms-page">
      <PageHeader title="Housekeeping" subtitle="Room statuses and who cleans which room" />
      <SegmentedControl label="House keeping sections" options={TABS} value={tab} onChange={setTab} />
      {tab === 'configuration' ? (
        <Configuration propertyId={propertyId} canEdit={canEdit} />
      ) : (
        <Card>
          <CardTitle title="Room assignment" subtitle="Assign rooms to housekeepers" />
          <EmptyNote>This section is coming soon</EmptyNote>
        </Card>
      )}
    </div>
  );
}

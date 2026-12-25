import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ActivationKeyInput } from '../../../shared/components/ui/ActivationKeyInput';
import { Field } from '../../../shared/components/ui/controls';
import { Card, TableContainer } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { PropertyStatusBadge } from '../../../shared/components/ui/PropertyStatusBadge';
import { Button, SelectField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { StaffPanel } from '../../../shared/features/staff/StaffPanel';
import { activationApi } from '../../../shared/services/approvalApi';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import type { PropertySummary } from '../../../shared/services/ownerApi';
import { propertyDirectoryApi } from '../../../shared/services/platformApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate } from '../../../shared/utils/date';

const place = (p: PropertySummary) => [p.city, p.state, p.country].filter(Boolean).join(', ');
/** The Super Super Admin and Relationship Managers add a property for one of their owners, so they pick which. */
function ChooseOwnerDialog({ onClose, onChosen }: { onClose: () => void; onChosen: (ownerId: string) => void }) {
  const owners = useApiResource(() => ownerApi.list(), []);
  const [ownerId, setOwnerId] = useState('');
  const active = (owners.data ?? []).filter((o) => o.isActive);

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a property"
      subtitle="Which owner company is it for?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ownerId} onClick={() => onChosen(ownerId)}>
            Continue
          </Button>
        </>
      }
    >
      <div className="py-2">
        {owners.error ? (
          <p role="alert" className="pms-notice pms-notice-danger">
            Could not load the owners: {owners.error}
          </p>
        ) : (
          <Field label="Owner company" required hint={owners.data && active.length === 0 ? 'Add an owner first; properties belong to an owner' : undefined}>
            <SelectField value={ownerId} onChange={(e) => setOwnerId(e.target.value)} disabled={!owners.data}>
              <option value="">Choose an owner…</option>
              {active.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </SelectField>
          </Field>
        )}
      </div>
    </Modal>
  );
}

/** The owner types the key the platform gave them; a right key switches the property on. */
function ActivateDialog({ property, onClose, onActivated }: { property: PropertySummary; onClose: () => void; onActivated: () => void }) {
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = key.length === 16;

  const activate = async () => {
    if (!complete) {
      setError('Enter all 16 characters of the key.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await activationApi.activate(property.id, key);
      toast('Property activated', { detail: `${property.name} is ready to use.`, tone: 'success' });
      onActivated();
    } catch (cause) {
      // One message for every bad key, so nothing is revealed about which part was wrong.
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Activate this property"
      subtitle={`${property.name} was approved. Enter the activation key you were given`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void activate()}
            disabled={saving || !complete}
            icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}
          >
            {saving ? 'Checking…' : 'Activate'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-2 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void activate();
        }}
      >
        <p className="text-label font-medium text-ink">Activation key</p>
        <ActivationKeyInput
          value={key}
          onChange={(next) => {
            setKey(next);
            setError(null);
          }}
          invalid={error !== null}
          disabled={saving}
          describedBy={error ? 'activation-error' : undefined}
        />
        <p className="pms-helper">Sixteen letters and digits. You can paste the whole key into the first box. Ask Hotel PMX for a new key if it was lost or has expired.</p>
        {error ? (
          <p id="activation-error" role="alert" className="pms-notice pms-notice-danger">
            {error}
          </p>
        ) : null}
        <Button variant="bare" type="submit" className="sr-only" tabIndex={-1}>
          Activate
        </Button>
      </form>
    </Modal>
  );
}

/** Every property the signed-in person reaches, with where each stands and what to do next. */
export function PropertiesPage({ onAddProperty }: { onAddProperty: (ownerId: string) => void }) {
  const { me, switchProperty } = useAuth();
  const properties = useApiResource(() => propertyDirectoryApi.list(), []);
  const [choosing, setChoosing] = useState(false);
  const [team, setTeam] = useState<{ property: PropertySummary; appointAdmin: boolean } | null>(null);
  const [activating, setActivating] = useState<PropertySummary | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const list = properties.data;
  const role = me?.user.role;
  // An owner's person adds to their own company; everyone above chooses an owner first.
  const ownOwnerId = role === 'OWNER' ? me?.user.ownerId : null;
  const showOwner = !ownOwnerId;
  // The platform owner and Relationship Managers open any property to manage its settings; an owner works inside a
  // property (the whole hotel) only once it is active.
  const canOpen = (property: PropertySummary) => role === 'SUPER_ADMIN' || role === 'RM' || property.status === 'ACTIVE';

  const open = async (property: PropertySummary) => {
    setOpening(property.id);
    try {
      await switchProperty(property.id);
    } catch (cause) {
      toast('Could not open the property', { detail: displayError(cause), tone: 'danger' });
      setOpening(null);
    }
  };

  const resubmit = async (property: PropertySummary) => {
    setOpening(property.id);
    try {
      await activationApi.resubmit(property.id);
      toast('Sent for approval again', { detail: `${property.name} is back with Hotel PMX for review.`, tone: 'success' });
      properties.refresh();
    } catch (cause) {
      toast('Could not submit the property', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setOpening(null);
    }
  };

  const closeTeam = () => {
    setTeam(null);
    properties.refresh();
  };

  return (
    <div className="pms-page">
      <PageHeader
        title="Properties"
        subtitle={
          role === 'SUPER_ADMIN'
            ? 'Open a property to set it up; new ones wait under Approvals'
            : role === 'RM'
              ? 'Open one to manage its settings; a new one is reviewed, then switched on with its key'
              : 'A new property is reviewed, then switched on with its activation key'
        }
        action={
          <Button variant="primary" onClick={() => (ownOwnerId ? onAddProperty(ownOwnerId) : setChoosing(true))} icon={<Lucide.Plus size={16} />}>
            Add property
          </Button>
        }
      />
      <Card>
      {!list && properties.loading ? (
        <CardSkeleton lines={5} label="Loading properties" />
      ) : properties.error && !list ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the properties: {properties.error}
        </p>
      ) : list && list.length === 0 ? (
        <OpsEmpty icon={Lucide.Building2} title="No properties yet" hint="Add the first property. Once Hotel PMX approves it and you enter its key, you can start taking bookings" />
      ) : list ? (
        <TableContainer busy={properties.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Property</TableHeaderCell>
                  {showOwner ? <TableHeaderCell>Owner</TableHeaderCell> : null}
                  <TableHeaderCell>Location</TableHeaderCell>
                  <TableHeaderCell>Rooms</TableHeaderCell>
                  <TableHeaderCell>Team</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((property) => {
                  const active = property.status === 'ACTIVE';
                  return (
                    <TableRow key={property.id}>
                      <TableCell>
                        <span className="pms-pair">
                          <span className="font-medium text-ink">{property.name}</span>
                          <span className="text-label text-ink-secondary">
                            {property.code} · added {showDate(property.createdAt)}
                          </span>
                        </span>
                      </TableCell>
                      {showOwner ? <TableCell className="text-ink-secondary">{property.ownerName}</TableCell> : null}
                      <TableCell className="whitespace-nowrap text-ink-secondary">{place(property)}</TableCell>
                      <TableCell className="tnum text-ink-secondary">{property.roomCount}</TableCell>
                      <TableCell className="tnum text-ink-secondary">{property.staffCount}</TableCell>
                      <TableCell>
                        <PropertyStatusBadge status={property.status} />
                        {property.status === 'REJECTED' && property.rejectionReason ? (
                          <span className="mt-1 block max-w-[16rem] whitespace-normal text-label text-danger-text">{property.rejectionReason}</span>
                        ) : null}
                        {property.status === 'PENDING_REVIEW' && role !== 'SUPER_ADMIN' ? (
                          <span className="ml-2 text-label text-ink-secondary">Hotel PMX is reviewing it</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex items-center justify-end gap-2">
                          {active ? (
                            <Button variant="secondary" onClick={() => setTeam({ property, appointAdmin: false })} icon={<Lucide.Users size={16} />}>
                              Team
                            </Button>
                          ) : null}
                          {property.status === 'PENDING_ACTIVATION' && role === 'OWNER' ? (
                            <Button variant="secondary" onClick={() => setActivating(property)} icon={<Lucide.KeyRound size={16} />}>
                              Enter key
                            </Button>
                          ) : null}
                          {property.status === 'REJECTED' && (role === 'OWNER' || role === 'RM') ? (
                            <Button variant="secondary" disabled={opening === property.id} onClick={() => void resubmit(property)} icon={<Lucide.Send size={16} />}>
                              Submit again
                            </Button>
                          ) : null}
                          {canOpen(property) ? (
                            <Button variant="secondary" disabled={opening === property.id} onClick={() => void open(property)} icon={<Lucide.ArrowUpRight size={16} />}>
                              Open
                            </Button>
                          ) : null}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
      ) : null}

      {choosing ? (
        <ChooseOwnerDialog
          onClose={() => setChoosing(false)}
          onChosen={(ownerId) => {
            setChoosing(false);
            onAddProperty(ownerId);
          }}
        />
      ) : null}
      {activating ? (
        <ActivateDialog
          property={activating}
          onClose={() => setActivating(null)}
          onActivated={() => {
            const activated = activating;
            setActivating(null);
            properties.refresh();
            // The property is live: the next step is the person who runs it.
            setTeam({ property: { ...activated, status: 'ACTIVE' }, appointAdmin: true });
          }}
        />
      ) : null}
      {team ? (
        <Modal
          open
          xl
          onClose={closeTeam}
          title={`${team.property.name} · team`}
          subtitle={team.appointAdmin ? 'Appoint the Property Admin first: they run this property day to day and add the rest of the team' : 'The users who work here and their department roles'}
          footer={
            <Button variant="primary" onClick={closeTeam}>
              {team.appointAdmin ? 'Later' : 'Done'}
            </Button>
          }
        >
          <StaffPanel propertyId={team.property.id} />
        </Modal>
      ) : null}
      </Card>
    </div>
  );
}

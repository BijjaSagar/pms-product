import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ActivationKeyInput } from '../../../shared/components/ui/ActivationKeyInput';
import { Field } from '../../../shared/components/ui/controls';
import { Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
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

const place = (p: PropertySummary) => [p.city, p.state, p.country].filter(Boolean).join(', ');
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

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
          <Button variant="primary" disabled={!ownerId} onClick={() => onChosen(ownerId)} icon={<Lucide.ArrowRight size={14} />}>
            Continue
          </Button>
        </>
      }
    >
      <div className="py-2">
        {owners.error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text">
            Could not load the owners: {owners.error}
          </p>
        ) : (
          <Field label="Owner company" required hint={owners.data && active.length === 0 ? 'Add an owner first; properties belong to an owner.' : undefined}>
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
      subtitle={`${property.name} was approved. Enter the activation key you were given.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void activate()}
            disabled={saving || !complete}
            icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.KeyRound size={14} />}
          >
            {saving ? 'Checking…' : 'Activate'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void activate();
        }}
      >
        <p className="text-label font-semibold text-ink">Activation key</p>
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
          <p id="activation-error" role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text">
            {error}
          </p>
        ) : null}
        <button type="submit" className="sr-only" tabIndex={-1}>
          Activate
        </button>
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
    <Card>
      <CardTitle
        title="Properties"
        subtitle={
          role === 'SUPER_ADMIN'
            ? 'Open a property to set it up. Review newly submitted ones under Approvals.'
            : role === 'RM'
              ? "Open a property to manage its settings for your owners. A new property is reviewed by Hotel PMX, then switched on with its activation key."
              : 'A new property is reviewed by Hotel PMX, then switched on with its activation key. After that, open it to work inside it.'
        }
        icon={Lucide.Building2}
        action={
          <Button variant="primary" onClick={() => (ownOwnerId ? onAddProperty(ownOwnerId) : setChoosing(true))} icon={<Lucide.Plus size={14} />}>
            Add property
          </Button>
        }
      />

      {!list && properties.loading ? (
        <CardSkeleton lines={5} label="Loading properties" />
      ) : properties.error && !list ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the properties: {properties.error}
        </p>
      ) : list && list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Lucide.Building2 size={28} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">No properties yet</p>
          <p className="text-label text-ink-secondary">Add the first property. Once Hotel PMX approves it and you enter its key, you can start taking bookings.</p>
        </div>
      ) : list ? (
        <div className={`mt-3 ${properties.loading ? 'opacity-60' : ''}`} aria-busy={properties.loading}>
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>PROPERTY</th>
                  {showOwner ? <th>OWNER</th> : null}
                  <th>LOCATION</th>
                  <th>ROOMS</th>
                  <th>TEAM</th>
                  <th>STATUS</th>
                  <th className="text-right">ACTION</th>
                </tr>
              </thead>
              <tbody>
                {list.map((property) => {
                  const active = property.status === 'ACTIVE';
                  return (
                    <tr key={property.id}>
                      <td>
                        <span className="block text-label font-semibold text-ink">{property.name}</span>
                        <span className="block text-micro text-ink-secondary">
                          {property.code} · added {day(property.createdAt)}
                        </span>
                      </td>
                      {showOwner ? <td className="text-label text-ink-secondary">{property.ownerName}</td> : null}
                      <td className="text-label text-ink-secondary">{place(property)}</td>
                      <td className="tnum text-label text-ink-secondary">{property.roomCount}</td>
                      <td className="tnum text-label text-ink-secondary">{property.staffCount}</td>
                      <td>
                        <PropertyStatusBadge status={property.status} />
                        {property.status === 'REJECTED' && property.rejectionReason ? (
                          <span className="mt-1 block max-w-[16rem] whitespace-normal text-micro text-danger-text">{property.rejectionReason}</span>
                        ) : null}
                        {property.status === 'PENDING_REVIEW' && role !== 'SUPER_ADMIN' ? (
                          <span className="mt-1 block text-micro text-ink-secondary">Hotel PMX is reviewing it.</span>
                        ) : null}
                      </td>
                      <td className="text-right">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          {active ? (
                            <Button variant="secondary" onClick={() => setTeam({ property, appointAdmin: false })} icon={<Lucide.Users size={13} />}>
                              Team
                            </Button>
                          ) : null}
                          {property.status === 'PENDING_ACTIVATION' && role === 'OWNER' ? (
                            <Button variant="primary" onClick={() => setActivating(property)} icon={<Lucide.KeyRound size={13} />}>
                              Enter key
                            </Button>
                          ) : null}
                          {property.status === 'REJECTED' && (role === 'OWNER' || role === 'RM') ? (
                            <Button variant="primary" disabled={opening === property.id} onClick={() => void resubmit(property)} icon={<Lucide.Send size={13} />}>
                              Submit again
                            </Button>
                          ) : null}
                          {canOpen(property) ? (
                            <Button variant="primary" disabled={opening === property.id} onClick={() => void open(property)} icon={<Lucide.ArrowUpRight size={13} />}>
                              Open
                            </Button>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        </div>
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
          subtitle={team.appointAdmin ? 'Appoint the Property Admin first: they run this property day to day and add the rest of the team.' : 'The users who work here and their department roles.'}
          footer={
            <Button variant="primary" onClick={closeTeam}>
              {team.appointAdmin ? 'Later' : 'Done'}
            </Button>
          }
        >
          <div className="py-2">
            <StaffPanel propertyId={team.property.id} />
          </div>
        </Modal>
      ) : null}
    </Card>
  );
}

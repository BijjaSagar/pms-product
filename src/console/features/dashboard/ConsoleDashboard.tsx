import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import type { SummaryItem } from '../../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import { platformApi, propertyDirectoryApi } from '../../../shared/services/platformApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import type { ConsoleView } from '../../layout/consoleNav';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate } from '../../../shared/utils/date';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { LatestActivity } from '../../../shared/features/activity-log/LatestActivity';
import { PROPERTY_STATUS, propertyStatusLabel } from '../../../shared/utils/propertyStatus';
import type { PropertySummary } from '../../../shared/services/ownerApi';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Failure({ message }: { message: string }) {
  return (
    <p role="alert" className="py-2 text-center text-label text-danger-text">
      Could not load this: {message}
    </p>
  );
}

const SHOWN = 12;

/** The properties this person looks after, newest first, with where each one stands. */
function PropertiesCard({ properties, error, onAll }: { properties: PropertySummary[] | null; error: string | null; onAll: () => void }) {
  const rows = (properties ?? []).slice(0, SHOWN);
  return (
    <Card>
      <CardTitle title="Properties" action={<Button variant="secondary" onClick={onAll}>View all</Button>} />
      {error && !properties ? (
        <Failure message={error} />
      ) : !properties ? (
        <CardSkeleton lines={5} label="Loading the properties" />
      ) : rows.length === 0 ? (
        <EmptyNote>No properties yet</EmptyNote>
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Property</TableHeaderCell>
                <TableHeaderCell>Owner</TableHeaderCell>
                <TableHeaderCell className="text-right">Rooms</TableHeaderCell>
                <TableHeaderCell className="text-right">Team</TableHeaderCell>
                <TableHeaderCell className="text-right">Status</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((property) => (
                <TableRow key={property.id}>
                  <TableCell className="font-medium text-ink">{property.name}</TableCell>
                  <TableCell className="text-ink-secondary">{property.ownerName}</TableCell>
                  <TableCell className="tnum text-right text-ink-secondary">{property.roomCount}</TableCell>
                  <TableCell className="tnum text-right text-ink-secondary">{property.staffCount}</TableCell>
                  <TableCell className="text-right">
                    <Badge tone={PROPERTY_STATUS[property.status].tone}>{propertyStatusLabel(property.status)}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}

/** The Super Super Admin: the whole platform in six figures. */
function PlatformDashboard({ go }: { go: (view: ConsoleView) => void }) {
  const overview = useApiResource(() => platformApi.overview(), []);
  const properties = useApiResource(() => propertyDirectoryApi.list(), []);
  const data = overview.data;
  if (overview.error && !data) return <Failure message={overview.error} />;
  if (!data) return <CardSkeleton lines={4} label="Loading the platform" />;

  const items: SummaryItem[] = [
    { label: 'Relationship managers', value: String(data.relationshipManagers), hint: 'Active', tone: 'primary' },
    { label: 'Owners', value: String(data.owners), hint: data.owners === 0 ? 'None yet' : data.unassignedOwners > 0 ? `${data.unassignedOwners} without a manager` : 'All have a manager', tone: data.unassignedOwners > 0 ? 'warning' : data.owners === 0 ? 'neutral' : 'success' },
    { label: 'Properties', value: String(data.properties), hint: 'Across every owner', tone: 'info' },
    { label: 'Rooms', value: String(data.rooms), hint: 'Across every property', tone: 'neutral' },
    { label: 'Staff', value: String(data.staff), hint: `${data.signedIn} signed in now`, tone: 'success' },
    { label: 'Awaiting approval', value: String(data.pendingApprovals), hint: data.awaitingActivation > 0 ? `${data.awaitingActivation} waiting for their key` : 'Submitted by owners', tone: data.pendingApprovals > 0 ? 'warning' : 'neutral' },
  ];
  return (
    <div className="pms-page">
      <SummaryStrip items={items} label="Platform at a glance" />
      {data.pendingApprovals > 0 ? (
        <div className="pms-notice pms-notice-warning flex flex-wrap items-center justify-between gap-2" role="status">
          <span>{plural(data.pendingApprovals, 'property is', 'properties are')} waiting for approval</span>
          <Button variant="primary" onClick={() => go('approvals')} icon={<Lucide.ClipboardCheck size={16} />}>
            Review
          </Button>
        </div>
      ) : null}
      <div className="pms-fill grid grid-cols-1 gap-3 xl:grid-cols-2">
        <PropertiesCard properties={properties.data} error={properties.error} onAll={() => go('properties')} />
        <LatestActivity onAll={() => go('activity')} />
      </div>
    </div>
  );
}

/** A Relationship Manager: their owners and what those own. */
function ManagerDashboard({ go }: { go: (view: ConsoleView) => void }) {
  const owners = useApiResource(() => ownerApi.list(), []);
  const properties = useApiResource(() => propertyDirectoryApi.list(), []);
  const error = owners.error ?? properties.error;
  if (error && (!owners.data || !properties.data)) return <Failure message={error} />;
  if (!owners.data || !properties.data) return <CardSkeleton lines={4} label="Loading your owners" />;

  const items: SummaryItem[] = [
    { label: 'Your owners', value: String(owners.data.length), hint: `${owners.data.filter((o) => !o.isActive).length} switched off`, tone: 'primary' },
    { label: 'Properties', value: String(properties.data.length), hint: 'Owned by your owners', tone: 'info' },
    { label: 'Rooms', value: String(properties.data.reduce((sum, p) => sum + p.roomCount, 0)), hint: 'Across those properties', tone: 'neutral' },
    { label: 'Team members', value: String(properties.data.reduce((sum, p) => sum + p.staffCount, 0)), hint: 'Working at those properties', tone: 'success' },
  ];
  return (
    <div className="pms-page">
      <SummaryStrip items={items} label="Your owners at a glance" />
      <div className="pms-fill grid grid-cols-1 gap-3 xl:grid-cols-2">
        <PropertiesCard properties={properties.data} error={properties.error} onAll={() => go('properties')} />
        <LatestActivity onAll={() => go('activity')} />
      </div>
    </div>
  );
}

/** An owner: one view of today across all of the company's properties. */
function OwnerDashboard({ ownerId, go }: { ownerId: string; go: (view: ConsoleView) => void }) {
  const { switchProperty } = useAuth();
  const overview = useApiResource(() => ownerApi.overview(ownerId), [ownerId]);
  const directory = useApiResource(() => propertyDirectoryApi.list(), []);
  const notActive = (directory.data ?? []).filter((p) => p.status !== 'ACTIVE');
  const [opening, setOpening] = useState<string | null>(null);
  const data = overview.data;
  if (overview.error && !data) return <Failure message={overview.error} />;
  if (!data) return <CardSkeleton lines={5} label="Loading your properties" />;

  const { totals } = data;
  const items: SummaryItem[] = [
    { label: 'Properties', value: String(totals.properties), hint: plural(totals.rooms, 'room'), tone: 'primary' },
    { label: 'Occupancy today', value: `${totals.occupancyPercent}%`, hint: `${totals.occupiedRooms} of ${totals.rooms} rooms`, tone: 'info' },
    { label: 'Arrivals today', value: String(totals.arrivals), hint: 'Still to check in', tone: 'success' },
    { label: 'Departures today', value: String(totals.departures), hint: 'Still to check out', tone: 'warning' },
    { label: 'In house', value: String(totals.inHouse), hint: 'Reservations checked in', tone: 'neutral' },
  ];

  const open = async (propertyId: string) => {
    setOpening(propertyId);
    try {
      await switchProperty(propertyId);
    } catch (cause) {
      toast('Could not open the property', { detail: displayError(cause), tone: 'danger' });
      setOpening(null);
    }
  };

  return (
    <div className="pms-page">
      <SummaryStrip items={items} label="Your company today" />
      {notActive.length > 0 ? (
        <Card>
          <CardTitle
            title={`${plural(notActive.length, 'property', 'properties')} not active yet`}
            subtitle={notActive.map((p) => `${p.name}: ${propertyStatusLabel(p.status).toLowerCase()}`).join(' · ')}
            action={
              <Button variant="primary" onClick={() => go('properties')}>
                See properties
              </Button>
            }
          />
        </Card>
      ) : null}
      <Card>
        <CardTitle title="By property" subtitle={`${showDate(data.businessDate)} · open a property to work inside it`} />
        {data.properties.length === 0 ? (
          <EmptyNote>No properties yet. Add one from Properties</EmptyNote>
        ) : (
          <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Property</TableHeaderCell>
                    <TableHeaderCell>Rooms</TableHeaderCell>
                    <TableHeaderCell>Occupied</TableHeaderCell>
                    <TableHeaderCell>Arrivals</TableHeaderCell>
                    <TableHeaderCell>Departures</TableHeaderCell>
                    <TableHeaderCell>In house</TableHeaderCell>
                    <TableHeaderCell className="text-right">Action</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.properties.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <span className="block font-medium text-ink">{p.name}</span>
                        <span className="block text-label text-ink-secondary">{[p.city, p.country].filter(Boolean).join(', ')}</span>
                      </TableCell>
                      <TableCell className="tnum text-ink-secondary">{p.rooms}</TableCell>
                      <TableCell className="tnum text-ink-secondary">
                        {p.occupiedRooms} ({p.occupancyPercent}%)
                      </TableCell>
                      <TableCell className="tnum text-ink-secondary">{p.arrivals}</TableCell>
                      <TableCell className="tnum text-ink-secondary">{p.departures}</TableCell>
                      <TableCell className="tnum text-ink-secondary">{p.inHouse}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="secondary" disabled={opening === p.id} onClick={() => void open(p.id)} icon={<Lucide.ArrowUpRight size={16} />}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
        )}
      </Card>
      <LatestActivity onAll={() => go('activity')} />
    </div>
  );
}

/** The dashboard for whoever is signed in to the console. */
export function ConsoleDashboard({ go }: { go: (view: ConsoleView) => void }) {
  const { me } = useAuth();
  if (me?.user.role === 'OWNER' && me.user.ownerId) return <OwnerDashboard ownerId={me.user.ownerId} go={go} />;
  if (me?.user.role === 'RM') return <ManagerDashboard go={go} />;
  return <PlatformDashboard go={go} />;
}

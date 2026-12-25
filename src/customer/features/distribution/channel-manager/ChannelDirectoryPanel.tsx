import { Button, ListItem, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel } from '../../../../shared/types/channelManager';
import { Badge, Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { EmptyNote } from '../../../../shared/components/ui/ops';

interface Props {
  channels: Channel[];
  selectedChannelId: string;
  syncingChannelIds: string[];
  globalSyncing: boolean;
  onSelect: (channelId: string) => void;
  onSync: (channel: Channel) => void;
  onReconnect: (channel: Channel) => void;
}

const STATUS_LABEL: Record<Channel['status'], string> = {
  connected: 'Connected',
  error: 'Needs attention',
  paused: 'Paused',
};

export function ChannelDirectoryPanel({ channels, selectedChannelId, syncingChannelIds, globalSyncing, onSelect, onSync, onReconnect }: Props) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Channel['status']>('all');
  const filtered = useMemo(() => channels.filter((channel) => {
    const matchesQuery = `${channel.name} ${channel.code}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (statusFilter === 'all' || channel.status === statusFilter);
  }), [channels, query, statusFilter]);

  return (
    <Card role="region" aria-label="Channel connections">
      <CardTitle title="Channel connections"
        action={<><div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <TextField aria-label="Search channels" icon={<Lucide.Search size={16} aria-hidden="true" />} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels" className="w-full sm:w-48" />
          <SelectField aria-label="Filter channels by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="w-40">
              <option value="all">All statuses</option><option value="connected">Connected</option><option value="error">Needs attention</option><option value="paused">Paused</option>
            </SelectField>
        </div></>}
      />

      <TableContainer>
        <Table className="min-w-[680px]">
          <TableHeader><TableRow><TableHeaderCell>Channel</TableHeaderCell><TableHeaderCell>Connection</TableHeaderCell><TableHeaderCell>Active rooms</TableHeaderCell><TableHeaderCell>Bookings MTD</TableHeaderCell><TableHeaderCell>Sync success</TableHeaderCell><TableHeaderCell>Last sync</TableHeaderCell><TableHeaderCell className="text-right">Action</TableHeaderCell></TableRow></TableHeader>
          <TableBody>
            {filtered.map((channel) => {
              const selected = channel.id === selectedChannelId;
              const syncing = globalSyncing || syncingChannelIds.includes(channel.id);
              return (
                <TableRow key={channel.id} className={selected ? 'bg-primary/[0.04]' : undefined}>
                  <TableCell>
                    <ListItem type="button" onClick={() => onSelect(channel.id)} className="!px-0" aria-pressed={selected}>
                      <ChannelLogo channel={channel} />
                      <span className="truncate font-medium text-ink">{channel.name}</span>
                    </ListItem>
                  </TableCell>
                  <TableCell><Badge tone={channel.status === 'connected' ? 'success' : channel.status === 'error' ? 'danger' : 'neutral'}>{STATUS_LABEL[channel.status]}</Badge></TableCell>
                  <TableCell className="tnum font-medium">{channel.activeRooms}</TableCell>
                  <TableCell className="tnum font-medium">{channel.bookingsMtd}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2"><span className="tnum w-9 font-medium">{channel.syncSuccess}%</span><span className="h-1.5 w-10 overflow-hidden rounded-full bg-subtle"><span className="block h-full rounded-full bg-primary" style={{ width: `${channel.syncSuccess}%` }} /></span></div>
                  </TableCell>
                  <TableCell className={`whitespace-nowrap text-label ${channel.status === 'error' ? 'font-medium text-danger-text' : 'text-ink-secondary'}`}>{channel.lastSync}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      {channel.status === 'error' ? (
                        <Button variant="secondary" type="button" onClick={() => onReconnect(channel)} >Reconnect</Button>
                      ) : (
                        <Button variant="secondary" type="button" onClick={() => onSync(channel)} disabled={channel.status === 'paused' || syncing} className="disabled:opacity-50"><Lucide.RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />{syncing ? 'Syncing' : 'Sync'}</Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filtered.length === 0 && <TableRow><TableCell colSpan={7}><EmptyNote>No channels match these filters</EmptyNote></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <div className="pms-card-foot flex justify-between">
        <span>{filtered.length} of {channels.length} channels</span><span>Select a row to view details</span>
      </div>
    </Card>
  );
}

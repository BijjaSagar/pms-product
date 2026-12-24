import { Button, ListItem, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel } from '../../../../shared/types/channelManager';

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
    <section className="pms-card min-w-0 overflow-hidden" aria-labelledby="channel-directory-title">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 border-border">
        <div className="flex items-center gap-2">
          <Lucide.Network size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2">
              <h2 id="channel-directory-title" className="text-title font-semibold text-ink tracking-tight">Channel connections</h2>
              <span className="flex items-center gap-2 rounded-md bg-success-bg px-3 py-0.5 text-micro font-semibold text-success-text border border-success-border/60">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-success-text"></span>
                </span>
                Live feed
              </span>
            </div>
            <p className="text-label text-ink-secondary mt-0.5">Monitor health and run a channel sync.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1 sm:w-40 sm:flex-none">
            <span className="sr-only">Search channels</span>
            <Lucide.Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary" />
            <TextField value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels" className="w-full pl-8 pr-2" />
          </label>
          <label>
            <span className="sr-only">Filter channels by status</span>
            <SelectField value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="max-w-[130px]">
              <option value="all">All statuses</option><option value="connected">Connected</option><option value="error">Needs attention</option><option value="paused">Paused</option>
            </SelectField>
          </label>
        </div>
      </div>

      <div className="pms-table-scroll overflow-x-auto">
        <table className="pms-table min-w-[720px]">
          <thead><tr><th>Channel</th><th>Connection</th><th>Active rooms</th><th>Bookings MTD</th><th>Sync success</th><th>Last sync</th><th className="text-right">Action</th></tr></thead>
          <tbody>
            {filtered.map((channel) => {
              const selected = channel.id === selectedChannelId;
              const syncing = globalSyncing || syncingChannelIds.includes(channel.id);
              const statusStyle = channel.status === 'connected'
                ? { color: 'var(--color-success-text)', background: 'var(--color-success-bg)', borderColor: 'var(--color-success-border)' }
                : channel.status === 'error'
                  ? { color: 'var(--color-danger-text)', background: 'var(--color-danger-bg)', borderColor: 'var(--color-danger-border)' }
                  : { color: 'var(--color-ink-secondary)', background: 'var(--color-muted-surface)', borderColor: 'var(--color-border)' };
              return (
                <tr key={channel.id} className={selected ? 'bg-primary/[0.04]' : undefined}>
                  <td>
                    <ListItem type="button" onClick={() => onSelect(channel.id)} className="flex items-center gap-2 text-left" aria-pressed={selected}>
                      <ChannelLogo channel={channel} />
                      <span className="min-w-0"><span className="block truncate font-medium text-ink">{channel.name}</span><span className="mt-0.5 block text-micro uppercase tracking-wider text-ink-secondary">{channel.code}</span></span>
                    </ListItem>
                  </td>
                  <td><span className="inline-flex items-center gap-2 rounded-md border px-3 py-1 text-label font-medium" style={statusStyle}><span className={`h-1.5 w-1.5 rounded-full ${channel.status === 'connected' ? 'bg-success-text' : channel.status === 'error' ? 'bg-danger-text' : 'bg-ink-disabled'}`} />{STATUS_LABEL[channel.status]}</span></td>
                  <td className="tnum font-medium">{channel.activeRooms}</td>
                  <td className="tnum font-medium">{channel.bookingsMtd}</td>
                  <td>
                    <div className="flex items-center gap-2"><span className="tnum w-9 font-medium">{channel.syncSuccess}%</span><span className="h-1.5 w-16 overflow-hidden rounded-full bg-subtle"><span className="block h-full rounded-full bg-primary" style={{ width: `${channel.syncSuccess}%` }} /></span></div>
                  </td>
                  <td className={`whitespace-nowrap text-label ${channel.status === 'error' ? 'font-medium text-danger-text' : 'text-ink-secondary'}`}>{channel.lastSync}</td>
                  <td>
                    <div className="flex justify-end">
                      {channel.status === 'error' ? (
                        <Button variant="primary" type="button" onClick={() => onReconnect(channel)} >Reconnect</Button>
                      ) : (
                        <Button variant="secondary" type="button" onClick={() => onSync(channel)} disabled={channel.status === 'paused' || syncing} className="disabled:opacity-50"><Lucide.RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />{syncing ? 'Syncing' : 'Sync'}</Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={7} className="py-9 text-center text-label text-ink-secondary">No channels match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between border-t px-4 py-3 text-label text-ink-secondary sm:px-5 border-divider">
        <span>{filtered.length} of {channels.length} channels</span><span>Select a row to view details</span>
      </div>
    </section>
  );
}

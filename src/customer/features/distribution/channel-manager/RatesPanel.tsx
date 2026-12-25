import { SelectField } from '../../../../shared/components/ui/primitives';
import { useMemo } from 'react';
import * as Lucide from 'lucide-react';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel, ChannelPerformance } from '../../../../shared/types/channelManager';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { EmptyNote } from '../../../../shared/components/ui/ops';

interface Props {
  channels: Channel[];
  performance: ChannelPerformance[];
  channelFilter: string;
  onChannelFilterChange: (channelId: string) => void;
}

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export function RatesPanel({ channels, performance, channelFilter, onChannelFilterChange }: Props) {
  const totals = useMemo(() => performance.reduce((sum, item) => ({
    bookings: sum.bookings + item.bookings,
    roomNights: sum.roomNights + item.roomNights,
    revenue: sum.revenue + item.revenue,
  }), { bookings: 0, roomNights: 0, revenue: 0 }), [performance]);
  const rows = performance.filter((item) => channelFilter === 'all' || item.channelId === channelFilter);

  return (
    <Card role="region" aria-label="Channel performance">
      <CardTitle title="Channel performance" subtitle="Booking contribution and channel revenue · last 30 days"
        action={<><SelectField aria-label="Channel" value={channelFilter} onChange={(event) => onChannelFilterChange(event.target.value)} className="w-40"><option value="all">All channels</option>{channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</SelectField></>}
      />

      <div className="grid grid-cols-3 gap-3 pb-(--card-pad)">
        <div className="min-w-0"><p className="pms-label">Bookings</p><p className="mt-1 text-disp2 font-semibold text-ink tnum">{totals.bookings}</p></div>
        <div className="min-w-0"><p className="pms-label">Room nights</p><p className="mt-1 text-disp2 font-semibold text-ink tnum">{totals.roomNights}</p></div>
        <div className="min-w-0"><p className="pms-label">Revenue</p><p className="mt-1 truncate text-disp2 font-semibold text-ink tnum">{money(totals.revenue)}</p></div>
      </div>

      <TableContainer>
        <Table className="min-w-[620px]">
          <TableHeader><TableRow><TableHeaderCell>Channel</TableHeaderCell><TableHeaderCell>Bookings</TableHeaderCell><TableHeaderCell>Room nights</TableHeaderCell><TableHeaderCell>Booking share</TableHeaderCell><TableHeaderCell className="text-right">Revenue</TableHeaderCell></TableRow></TableHeader>
          <TableBody>
            {rows.map((row) => {
              const channel = channels.find((item) => item.id === row.channelId);
              const share = totals.bookings ? Math.round((row.bookings / totals.bookings) * 100) : 0;
              if (!channel) return null;
              return (
                <TableRow key={row.channelId}>
                  <TableCell><div className="flex items-center gap-2"><ChannelLogo channel={channel} /><span className="font-medium">{channel.name}</span></div></TableCell>
                  <TableCell className="tnum font-medium">{row.bookings}</TableCell>
                  <TableCell className="tnum">{row.roomNights}</TableCell>
                  <TableCell className="min-w-[180px]"><div className="flex items-center gap-2"><span className="w-8 flex-none text-label font-medium tnum">{share}%</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle"><span className="block h-full rounded-full bg-primary transition-colors" style={{ width: `${share}%` }} /></span></div></TableCell>
                  <TableCell className="text-right font-medium tnum">{money(row.revenue)}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && <TableRow><TableCell colSpan={5}><EmptyNote>No performance data for this channel</EmptyNote></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <div className="pms-card-foot flex items-start gap-2"><Lucide.Info size={16} className="mt-0.5 flex-none" /><span>Shares are calculated from the sample 30-day booking totals shown above.</span></div>
    </Card>
  );
}

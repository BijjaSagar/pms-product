import { SelectField } from '../../../../shared/components/ui/primitives';
import { useMemo } from 'react';
import * as Lucide from 'lucide-react';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel, ChannelPerformance } from '../../../../shared/types/channelManager';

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
    <section className="pms-card overflow-hidden" aria-labelledby="channel-performance-title">
      <div className="flex flex-col gap-3 border-b px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 border-border">
        <div className="flex items-center gap-2">
          <Lucide.TrendingUp size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
          <div>
            <h2 id="channel-performance-title" className="text-title font-semibold text-ink ">Channel performance</h2>
            <p className="text-label text-ink-secondary mt-0.5">Booking contribution and channel revenue · last 30 days</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-label font-medium text-ink-secondary"><span>Channel</span><SelectField value={channelFilter} onChange={(event) => onChannelFilterChange(event.target.value)} ><option value="all">All channels</option>{channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</SelectField></label>
      </div>

      <div className="grid grid-cols-3 gap-2 border-b p-3 sm:gap-3 sm:p-4 border-divider">
        <div className="rounded-control p-3 bg-subtle"><p className="text-micro font-medium text-ink-secondary">Bookings</p><p className="mt-1 text-disp2 font-semibold text-ink tnum">{totals.bookings}</p></div>
        <div className="rounded-control p-3 bg-subtle"><p className="text-micro font-medium text-ink-secondary">Room nights</p><p className="mt-1 text-disp2 font-semibold text-ink tnum">{totals.roomNights}</p></div>
        <div className="rounded-control p-3 bg-subtle"><p className="text-micro font-medium text-ink-secondary">Revenue</p><p className="mt-1 truncate text-disp2 font-semibold text-ink tnum">{money(totals.revenue)}</p></div>
      </div>

      <div className="pms-table-scroll overflow-x-auto">
        <table className="pms-table min-w-[620px]">
          <thead><tr><th>Channel</th><th>Bookings</th><th>Room nights</th><th>Booking share</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const channel = channels.find((item) => item.id === row.channelId);
              const share = totals.bookings ? Math.round((row.bookings / totals.bookings) * 100) : 0;
              if (!channel) return null;
              return (
                <tr key={row.channelId}>
                  <td><div className="flex items-center gap-2"><ChannelLogo channel={channel} /><span className="font-medium">{channel.name}</span></div></td>
                  <td className="tnum font-medium">{row.bookings}</td>
                  <td className="tnum">{row.roomNights}</td>
                  <td className="min-w-[180px]"><div className="flex items-center gap-2"><span className="w-8 flex-none text-label font-medium tnum">{share}%</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle"><span className="block h-full rounded-full bg-primary transition-colors" style={{ width: `${share}%` }} /></span></div></td>
                  <td className="text-right font-medium tnum">{money(row.revenue)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={5} className="py-9 text-center text-label text-ink-secondary">No performance data for this channel.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-start gap-2 border-t px-4 py-3 text-label text-ink-secondary sm:px-5 border-divider"><Lucide.Info size={16} className="mt-0.5 flex-none" /><span>Shares are calculated from the sample 30-day booking totals shown above.</span></div>
    </section>
  );
}

import { Button, SelectField } from '../../../../shared/components/ui/primitives';
import * as Lucide from 'lucide-react';
import { formatStayDates } from '../../../../shared/mocks/channelManager';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel, ChannelBooking } from '../../../../shared/types/channelManager';

interface Props {
  channels: Channel[];
  bookings: ChannelBooking[];
  channelFilter: string;
  onChannelFilterChange: (channelId: string) => void;
  onViewAll: () => void;
}

const CAMPAIGNS = [
  { name: 'Advance Purchase', detail: '15% off · Book 14+ days ahead', channelCount: 5, status: 'Active' },
  { name: 'Member Rate', detail: '10% loyalty discount · All room types', channelCount: 6, status: 'Active' },
  { name: 'Weekend Escape', detail: 'Breakfast included · Fri–Sun stays', channelCount: 3, status: 'Scheduled' },
];

export function PromotionsPanel({ channels, bookings, channelFilter, onChannelFilterChange, onViewAll }: Props) {
  const visibleBookings = bookings.filter((booking) => channelFilter === 'all' || booking.channelId === channelFilter);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
      <section className="pms-card overflow-hidden" aria-labelledby="recent-channel-bookings-title">
        <div className="flex flex-col gap-3 border-b px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 border-border">
          <div className="flex items-center gap-2">
            <Lucide.CalendarCheck size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
            <div>
              <h2 id="recent-channel-bookings-title" className="text-title font-semibold text-ink ">Recent channel bookings</h2>
              <p className="text-label text-ink-secondary mt-0.5">Latest reservations received from connected OTAs</p>
            </div>
          </div>
          <div className="flex gap-2"><label><span className="sr-only">Filter bookings by channel</span><SelectField value={channelFilter} onChange={(event) => onChannelFilterChange(event.target.value)} ><option value="all">All channels</option>{channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</SelectField></label><Button variant="secondary" type="button" onClick={onViewAll} >View all</Button></div>
        </div>
        <div className="pms-table-scroll overflow-x-auto">
          <table className="pms-table min-w-[620px]">
            <thead><tr><th>Channel</th><th>Booking</th><th>Guest</th><th>Room</th><th>Stay dates</th><th>Status</th></tr></thead>
            <tbody>
              {visibleBookings.map((booking) => {
                const channel = channels.find((item) => item.id === booking.channelId);
                return <tr key={booking.id}><td><div className="flex items-center gap-2"><ChannelLogo channel={channel ?? { name: booking.channelId, logoBg: 'var(--color-primary)', logoText: '•' }} /><span className="font-medium">{channel?.name ?? booking.channelId}</span></div></td><td className="font-mono text-label">{booking.id}</td><td className="font-medium">{booking.guestName}</td><td>{booking.roomType}</td><td className="whitespace-nowrap">{formatStayDates(booking.checkIn, booking.checkOut)}</td><td><span className={`rounded-md px-2 py-1 text-label font-medium ${booking.status === 'Confirmed' ? 'bg-success-bg text-success-text' : booking.status === 'Pending' ? 'bg-warning-bg text-warning-text' : 'bg-subtle text-ink-secondary'}`}>{booking.status}</span></td></tr>;
              })}
              {visibleBookings.length === 0 && <tr><td colSpan={6} className="py-9 text-center text-label text-ink-secondary">No bookings for this channel.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pms-card overflow-hidden" aria-labelledby="channel-promotions-title">
        <div className="flex items-center gap-2 border-b px-4 py-4 sm:px-5 border-border">
          <Lucide.Sparkles size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
          <div>
            <h2 id="channel-promotions-title" className="text-title font-semibold text-ink ">Promotions</h2>
            <p className="text-label text-ink-secondary mt-0.5">Rate offers currently configured for distribution</p>
          </div>
        </div>
        <div className="divide-y border-divider">
          {CAMPAIGNS.map((campaign) => <article key={campaign.name} className="flex items-start justify-between gap-3 px-4 py-4 sm:px-5"><div className="flex min-w-0 gap-3"><Lucide.Sparkles size={16} className="flex-none text-ink-secondary" aria-hidden="true" /><div className="min-w-0"><h3 className="truncate text-title font-medium text-ink">{campaign.name}</h3><p className="mt-1 text-label text-ink-secondary">{campaign.detail}</p><p className="mt-2 text-micro text-ink-secondary">{campaign.channelCount} channel{campaign.channelCount === 1 ? '' : 's'}</p></div></div><span className={`flex-none rounded-md px-2 py-1 text-micro font-medium ${campaign.status === 'Active' ? 'bg-success-bg text-success-text' : 'bg-info-bg text-info-text'}`}>{campaign.status}</span></article>)}
        </div>
        <div className="border-t px-4 py-3 text-label text-ink-secondary sm:px-5 border-divider">Promotion setup is sample data in this demo.</div>
      </section>
    </div>
  );
}

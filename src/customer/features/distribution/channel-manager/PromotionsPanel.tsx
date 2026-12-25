import { Button, SelectField } from '../../../../shared/components/ui/primitives';
import * as Lucide from 'lucide-react';
import { formatStayDates } from '../../../../shared/mocks/channelManager';
import { ChannelLogo } from '../../../../shared/components/ui/ChannelLogo';
import type { Channel, ChannelBooking } from '../../../../shared/types/channelManager';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { EmptyNote } from '../../../../shared/components/ui/ops';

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
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
      <Card role="region" aria-label="Recent channel bookings">
        <CardTitle title="Recent channel bookings" subtitle="Latest reservations received from connected OTAs"
        action={<><div className="flex gap-2"><SelectField aria-label="Filter bookings by channel" value={channelFilter} onChange={(event) => onChannelFilterChange(event.target.value)} className="w-40"><option value="all">All channels</option>{channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</SelectField><Button variant="secondary" type="button" onClick={onViewAll} >View all</Button></div></>}
      />
        <TableContainer>
          <Table className="min-w-[620px]">
            <TableHeader><TableRow><TableHeaderCell>Channel</TableHeaderCell><TableHeaderCell>Booking</TableHeaderCell><TableHeaderCell>Guest</TableHeaderCell><TableHeaderCell>Room</TableHeaderCell><TableHeaderCell>Stay dates</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell></TableRow></TableHeader>
            <TableBody>
              {visibleBookings.map((booking) => {
                const channel = channels.find((item) => item.id === booking.channelId);
                return <TableRow key={booking.id}><TableCell><div className="flex items-center gap-2"><ChannelLogo channel={channel ?? { name: booking.channelId, logoBg: 'var(--color-primary)', logoText: '•' }} /><span className="font-medium">{channel?.name ?? booking.channelId}</span></div></TableCell><TableCell>{booking.id}</TableCell><TableCell className="font-medium">{booking.guestName}</TableCell><TableCell>{booking.roomType}</TableCell><TableCell className="whitespace-nowrap">{formatStayDates(booking.checkIn, booking.checkOut)}</TableCell><TableCell><span className={`rounded-control px-2 py-1 text-label font-medium ${booking.status === 'Confirmed' ? 'bg-success-bg text-success-text' : booking.status === 'Pending' ? 'bg-warning-bg text-warning-text' : 'bg-subtle text-ink-secondary'}`}>{booking.status}</span></TableCell></TableRow>;
              })}
              {visibleBookings.length === 0 && <TableRow><TableCell colSpan={6}><EmptyNote>No bookings for this channel</EmptyNote></TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Card role="region" aria-label="Promotions">
        <CardTitle title="Promotions" subtitle="Rate offers currently configured for distribution" />
        <div className="pms-rows">
          {CAMPAIGNS.map((campaign) => <article key={campaign.name} className="flex items-start justify-between gap-2"><div className="flex min-w-0 gap-2"><Lucide.Sparkles size={16} className="flex-none text-ink-secondary" aria-hidden="true" /><div className="min-w-0"><h3 className="truncate text-body font-semibold text-ink">{campaign.name}</h3><p className="mt-1 text-label text-ink-secondary">{campaign.detail}</p><p className="mt-1 text-label text-ink-secondary">{campaign.channelCount} channel{campaign.channelCount === 1 ? '' : 's'}</p></div></div><span className={`flex-none rounded-control px-2 py-1 text-label font-medium ${campaign.status === 'Active' ? 'bg-success-bg text-success-text' : 'bg-info-bg text-info-text'}`}>{campaign.status}</span></article>)}
        </div>
        <div className="pms-card-foot">Promotion setup is sample data in this demo.</div>
      </Card>
    </div>
  );
}

import { useState, type ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavTarget } from '../../../shared/config/navigation';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { CloseBookingDialog } from '../reservations/CloseBookingDialog';
import { StepNotice } from '../reservations/StayStepParts';
import { ConfirmBookingDialog, MoreTimeDialog } from './DeskDialogs';
import { useNow } from './deskHooks';
import { guestsText, roomText, rupees, stayBooking, stayText, timeLeft, when } from './deskText';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { useKept } from '../../../shared/navigation/address';

type Tab = 'holds' | 'waitlist' | 'quotes';
type Asking = { row: Booking; what: 'confirm' | 'time' | 'release'; latest?: string };

const BY_ITSELF = [
  'A hold ends at its time, and the room can be sold again. A hold with money on it stays until someone decides.',
  'A quote ends on its last day. It never keeps a room.',
  'When a room comes free, the waitlist shows it here, the longest waiting guest first.',
  'A booking without a guarantee is let go on the evening of the arrival day, unless the guest is coming late.',
];

export function HoldsPage({ go }: { go: (target: NavTarget) => void }) {
  const { can } = useAuth();
  const lists = useApiResource(() => deskApi.pipeline(), []);
  const [tab, setTab] = useKept<Tab>('tab', 'holds');
  const [asking, setAsking] = useState<Asking | null>(null);
  const now = useNow();
  const data = lists.data;
  const edit = can('reservation.update');
  const close = () => setAsking(null);
  const release = (row: Booking, label: string) => can('reservation.cancel') ? <Button variant="secondary" onClick={() => setAsking({ row, what: 'release' })}>{label}</Button> : null;

  const rows: Array<{ row: Booking; state: ReactNode; needs: ReactNode; actions: ReactNode }> = !data ? [] : tab === 'holds'
    ? data.holds.map((row) => {
      const due = Number(row.advanceDue ?? 0) - Number(row.paid);
      const over = row.releaseAt !== null && Date.parse(row.releaseAt) - now < 3 * 3_600_000;
      return {
        row,
        state: row.releaseAt
          ? <><p className="font-medium text-ink">{when(row.releaseAt)}</p><p className={`text-label ${over ? 'font-medium text-danger-text' : 'text-ink-secondary'}`}>{Number(row.paid) > 0 ? 'Kept, money was paid' : timeLeft(row.releaseAt, now)}</p></>
          : <Badge tone="warning">No end time yet</Badge>,
        needs: due > 0 ? `${rupees(due)} advance` : 'A guarantee',
        actions: <>{edit ? <><Button variant="secondary" onClick={() => setAsking({ row, what: 'confirm' })}>{due > 0 ? 'Take advance' : 'Confirm'}</Button><Button variant="secondary" onClick={() => setAsking({ row, what: 'time', latest: row.latestEnd })}>{row.releaseAt ? 'Give more time' : 'Set an end time'}</Button></> : null}{release(row, 'Release')}</>,
      };
    })
    : tab === 'waitlist'
      ? data.waitlist.map((row) => ({
        row,
        state: <Badge tone={row.roomFree ? 'success' : 'neutral'}>{row.roomFree ? 'A room is free now' : 'No room free'}</Badge>,
        needs: `Waiting since ${when(row.createdAt)}`,
        actions: <>{edit ? <Button variant="secondary" disabled={!row.roomFree} onClick={() => setAsking({ row, what: 'confirm' })}>Book now</Button> : null}{release(row, 'Take off')}</>,
      }))
      : data.quotes.map((row) => ({
        row,
        state: <><p className="font-medium text-ink">{row.releaseAt ? when(row.releaseAt) : 'No last day'}</p>{row.roomFree ? null : <Badge tone="danger">No room free now</Badge>}</>,
        needs: `${rupees(row.totalAmount)} in all`,
        actions: <>{edit ? <Button variant="secondary" disabled={!row.roomFree} onClick={() => setAsking({ row, what: 'confirm' })}>Make booking</Button> : null}{release(row, 'Drop')}</>,
      }));
  const heads = { holds: ['Hold ends', 'To confirm it needs'], waitlist: ['Rooms', 'Asked'], quotes: ['Good until', 'Price'] }[tab];
  const guest = (row: Booking) => (
    <>
      <Button variant="bare" className="block cursor-pointer text-left text-body font-medium text-ink hover:underline" onClick={() => go({ view: 'booking', focusId: row.id })}>{row.guestName}</Button>
      <p className="text-label text-ink-secondary">{row.bookingCode}{row.guestPhone ? ` · ${row.guestPhone}` : ''}</p>
    </>
  );

  return (
    <div className="pms-page">
      <PageHeader title="Holds & waitlist" subtitle="Rooms kept for a while, guests who wait for one, and prices we gave" action={<>
        <Button variant="secondary" icon={<Lucide.RefreshCw size={16} />} onClick={lists.refresh}>Refresh</Button>
        {can('reservation.create') ? <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => go({ view: 'new-reservation' })}>New booking</Button> : null}
      </>} />
      {lists.error ? <StepNotice tone="danger" text={lists.error} /> : null}
      {!data ? (lists.error ? null : <PanelLoadState label="Reading the lists" />) : (
        <Card className="pms-fill">
          <PageTabs<Tab>
            label="Lists" idPrefix="holds" panelId="holds-panel" active={tab} onChange={setTab}
            tabs={[{ id: 'holds', label: 'Holds', badge: data.holds.length }, { id: 'waitlist', label: 'Waitlist', badge: data.waitlist.length }, { id: 'quotes', label: 'Quotes', badge: data.quotes.length }]}
          />
          <div id="holds-panel" role="tabpanel" aria-labelledby={`holds-tab-${tab}`}>
            {rows.length === 0 ? <EmptyNote>{{ holds: 'Nothing is on hold', waitlist: 'Nobody is waiting for a room', quotes: 'No quote is open' }[tab]}</EmptyNote> : (
              <>
                <ul className="pms-rows lg:hidden">
                  {rows.map(({ row, state, needs, actions }) => (
                    <li key={row.id} className="text-body">
                      <div className="flex items-start justify-between gap-2"><div className="min-w-0">{guest(row)}</div><div className="flex-none text-right">{state}</div></div>
                      <p className="mt-1 text-ink">{roomText(row).type} · {stayText(row)}</p>
                      <p className="text-label text-ink-secondary">{needs}</p>
                      <div className="mt-2 flex flex-wrap gap-2 [&>button]:flex-1">{actions}</div>
                    </li>
                  ))}
                </ul>
                <TableContainer className="hidden lg:block"><Table>
                    <TableHeader><TableRow>{['Guest', 'Stay', 'Room', ...heads].map((name) => <TableHeaderCell key={name} scope="col">{name}</TableHeaderCell>)}<TableHeaderCell scope="col"><span className="sr-only">Actions</span></TableHeaderCell></TableRow></TableHeader>
                    <TableBody>
                      {rows.map(({ row, state, needs, actions }) => (
                        <TableRow key={row.id}>
                          <TableCell>{guest(row)}</TableCell>
                          <TableCell><p className="text-ink">{stayText(row)}</p><p className="text-label text-ink-secondary">{guestsText(row)}</p></TableCell>
                          <TableCell className="text-ink">{roomText(row).type}</TableCell>
                          <TableCell>{state}</TableCell>
                          <TableCell className="text-ink">{needs}</TableCell>
                          <TableCell><span className="flex justify-end gap-2">{actions}</span></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table></TableContainer>
              </>
            )}
          </div>
        </Card>
      )}
      <Card>
        <CardTitle title="What happens by itself" />
        <ul className="flex flex-col gap-2 text-body text-ink-secondary">{BY_ITSELF.map((text) => <li key={text} className="flex gap-2"><Lucide.Circle size={8} className="mt-1 flex-none" aria-hidden="true" />{text}</li>)}</ul>
      </Card>
      {asking?.what === 'confirm' ? <ConfirmBookingDialog row={asking.row} onDone={lists.refresh} onClose={close} /> : null}
      {asking?.what === 'time' ? <MoreTimeDialog row={asking.row} latest={asking.latest} onDone={lists.refresh} onClose={close} /> : null}
      {asking?.what === 'release' ? <CloseBookingDialog kind="cancel" booking={stayBooking(asking.row)} onDone={lists.refresh} onClose={close} /> : null}
    </div>
  );
}

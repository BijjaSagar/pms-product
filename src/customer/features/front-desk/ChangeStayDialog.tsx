import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field, Tabs } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { stayApi, type StayBill, type StayOptions } from '../../../shared/services/stayApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { shiftDate } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { useDeskChange } from './deskHooks';
import { day, hotelToday, rupees, stayText } from './deskText';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

type Change = 'longer' | 'early' | 'move';
const ROWS: Array<[keyof StayBill, string]> = [['nights', 'Nights'], ['room', 'Room'], ['tax', 'GST'], ['other', 'Other charges'], ['total', 'Total'], ['toPay', 'To pay']];

/** A guest in house stays longer, leaves early or moves, with the bill before and after. */
export function ChangeStayDialog({ row, onDone, onClose, onPay }: { row: Booking; onDone: () => void; onClose: () => void; onPay?: () => void }) {
  const tomorrow = shiftDate(hotelToday(), 1);
  const [change, setChange] = useState<Change>('longer');
  const first = row.checkOut > hotelToday() ? row.checkOut : hotelToday();
  const latestEarly = shiftDate(row.checkOut, -1);
  const [date, setDate] = useState(shiftDate(first, 1));
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [lineId, setLineId] = useState(row.rooms[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const { busy, error, setError, run, dialog } = useDeskChange();
  const until = change === 'move' ? (row.checkOut > tomorrow ? row.checkOut : tomorrow) : date;
  const valid = change === 'move' || (change === 'longer' ? date > row.checkOut : date >= tomorrow && date <= latestEarly);
  const options = useApiResource<StayOptions | null>(() => (valid ? stayApi.options(row.id, until) : Promise.resolve(null)), [row.id, until, valid]);
  // While another date is being read, the answer for the last one must not be saved.
  const known = options.loading ? null : options.data;
  const blocked = change === 'longer' ? (known?.lines ?? []).filter((line) => line.problem) : [];
  const typeOf = (id: string) => row.rooms.find((line) => line.id === id)?.roomCategoryId;
  const roomsFor = (id: string) => (known?.rooms ?? []).filter((room) => room.typeId === typeOf(id));
  const pick = (id: string, label: string) => (
    <Field key={id} label={label} required>
      <SelectField value={moves[id] ?? ''} onChange={(event) => setMoves({ ...moves, [id]: event.target.value })}>
        <option value="">{roomsFor(id).length === 0 ? 'No room of this type is free' : 'Choose a room'}</option>
        {roomsFor(id).map((room) => <option key={room.number} value={room.number}>{room.number} · {room.status}{room.ready ? '' : ', not ready'}</option>)}
      </SelectField>
    </Field>
  );
  const taken = blocked.map((line) => moves[line.lineId]);
  const ready = !!known && valid && (change === 'move' ? !!moves[lineId] && reason.trim().length >= 3 : taken.every(Boolean) && new Set(taken).size === taken.length);

  const save = (andPay: boolean) => run(async (overrideReason) => {
    if (change === 'move') {
      await deskApi.chooseRoom(row.id, lineId, { roomNumber: moves[lineId]!, moveReason: reason.trim(), ...(overrideReason ? { overrideReason } : {}) });
      toast.success('Guest moved', { detail: `Room ${moves[lineId]}. A cleaning job is made for the old room.` });
    } else {
      const moving = new Set(blocked.map((line) => line.lineId));
      const saved = await deskApi.change(row, {
        checkOut: date,
        ...(moving.size > 0 ? {
          rooms: row.rooms.map((line) => ({
            id: line.id, roomCategoryId: line.roomCategoryId, roomNumber: moving.has(line.id) ? moves[line.id] : line.roomNumber, adults: line.adults, children: line.children, infants: line.infants,
            nightlyRate: Number(line.nightlyRate), ratePlan: line.ratePlan, mealPlan: line.mealPlan, billingRoute: line.billingRoute, occupants: line.occupants,
          })),
        } : {}),
        ...(overrideReason ? { overrideReason, acceptRoomNotReady: true } : {}),
      });
      toast.success('Stay changed', { detail: `${stayText(saved)} · ${rupees(saved.totalAmount)}` });
    }
    onClose();
    onDone();
    if (andPay) onPay?.();
  });
  const open = Number(known?.after.toPay ?? 0);

  return (
    <>
      <Modal
        open wide onClose={busy ? () => undefined : onClose} title="Change the stay" subtitle={`${row.bookingCode} · ${row.guestName} · ${stayText(row)}`}
        footer={
          <>
            <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</Button>
            {change === 'longer' && onPay && open > 0 ? <Button variant="secondary" type="button" icon={<Lucide.Wallet size={16} aria-hidden="true" />} disabled={busy || !ready} onClick={() => void save(true)}>Save and take payment</Button> : null}
            <Button variant="primary" type="button" disabled={busy || !ready} onClick={() => void save(false)}>{busy ? 'Saving…' : 'Save the change'}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <Tabs<Change>
            label="What changes" active={change}
            onChange={(next) => { setChange(next); setMoves({}); setError(''); setDate(next === 'early' ? latestEarly : shiftDate(first, 1)); }}
            tabs={[{ id: 'longer', label: 'Stay longer' }, { id: 'early', label: 'Leave early' }, { id: 'move', label: 'Move room' }]}
          />
          {change === 'move' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {row.rooms.length > 1 ? <Field label="Which room"><SelectField value={lineId} onChange={(event) => setLineId(event.target.value)}>{row.rooms.map((line) => <option key={line.id} value={line.id}>{line.roomNumber} · {line.roomCategory}</option>)}</SelectField></Field> : null}
              {pick(lineId, `From ${row.rooms.find((line) => line.id === lineId)?.roomNumber ?? 'the room'} to`)}
              <Field label="Why does the guest move?" required><TextField maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
            </div>
          ) : change === 'early' && latestEarly < tomorrow ? <StepNotice tone="info" text="The guest leaves tomorrow or is already due. To leave today, use Check out: it asks which nights are charged." /> : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Leaves now on"><TextField disabled value={day(row.checkOut)} /></Field>
              <Field label="New departure" required hint={change === 'early' ? 'To leave today, use Check out' : undefined}><TextField type="date" min={change === 'early' ? tomorrow : shiftDate(first, 1)} max={change === 'early' ? latestEarly : undefined} value={date} onChange={(event) => { setDate(event.target.value); setMoves({}); }} /></Field>
              {blocked.map((line) => pick(line.lineId, `Room ${line.number} is taken. Move to`))}
            </div>
          )}
          {change === 'move' ? <p className="text-label text-ink-secondary">The price stays the same. The old room gets a cleaning job.</p> : null}
          {known && change !== 'move' ? (
            <Table>
              <caption className="pb-1 text-left text-label font-medium text-ink-secondary">What changes</caption>
              <TableHeader><TableRow><TableHeaderCell scope="col"><span className="sr-only">Item</span></TableHeaderCell><TableHeaderCell scope="col" className="text-right">Now</TableHeaderCell><TableHeaderCell scope="col" className="text-right">After</TableHeaderCell></TableRow></TableHeader>
              <TableBody>
                {ROWS.filter(([key]) => key !== 'other' || Number(known.after.other) !== 0).map(([key, label]) => (
                  <TableRow key={key}>
                    <TableHeaderCell scope="row">{label}</TableHeaderCell>
                    <TableCell className="tnum text-right">{key === 'nights' ? known.now[key] : rupees(known.now[key])}</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">{key === 'nights' ? known.after[key] : rupees(known.after[key])}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : options.loading && valid ? <p role="status" className="text-label text-ink-secondary">Working out the price…</p> : null}
          {change === 'longer' && known ? <p className="text-label text-ink-secondary">An added night costs what the hotel asks for that date, unless this booking has a price of its own.</p> : null}
          {error || options.error ? <StepNotice tone="danger" text={error || options.error!} /> : null}
        </div>
      </Modal>
      {dialog}
    </>
  );
}

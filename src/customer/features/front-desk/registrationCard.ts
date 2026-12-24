import type { Booking } from '../../../shared/services/deskApi';
import type { GuestRecord } from '../../../shared/services/stayApi';
import { requireActivePropertyId, requireProperty } from '../../../shared/services/propertyAccess';
import { printHtml } from '../../../shared/utils/printHtml';
import { day, freeUntil, guestsText, nightsOf, rupees } from './deskText';

const e = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The card the guest signs at arrival: what the hotel knows is filled in, the rest is left to write. */
function registrationCard(row: Booking, hotel: { name: string; address: string }, guests: GuestRecord[]): string {
  const [first, ...more] = guests;
  const ending = (digits: string | null | undefined) => (digits ? `ending in ${digits}` : '');
  const cell = (label: string, value = '', wide = false) => `<div class="c${wide ? ' w' : ''}"><span>${e(label)}</span><b>${e(value)}</b></div>`;
  const rooms = row.rooms.map((line) => `${line.roomCategory ?? 'Room'}${line.roomNumber && line.roomChosen ? ` ${line.roomNumber}` : ''}`).join(', ');
  const others = more.length > 0 ? more.map((guest) => guest.fullName) : row.rooms.flatMap((line) => line.occupants.map((person) => person.name)).filter((name) => name && name !== row.guestName);
  const lines = Array.from({ length: Math.max(0, Math.min(6, row.adults + row.children - 1)) }, (_, index) => `<tr><td>${e(others[index])}</td><td></td><td>${e(more[index]?.nationality)}</td><td>${e(ending(more[index]?.idLast4))}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Registration card ${e(row.bookingCode)}</title><style>
  :root{
    --ink: #111; /* palette-allow */
    --line: #999; /* palette-allow */
    --text: #444; /* palette-allow */
  }
  @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:12px/1.45 system-ui,Arial,sans-serif;color:var(--ink);margin:0}
  header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid var(--ink);padding-bottom:8px}h1{font-size:18px;margin:0}h2{font-size:13px;margin:16px 0 6px}
  .g{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--line);border-left:1px solid var(--line)}.c{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:5px 7px;min-height:42px}
  .c.w{grid-column:1/-1}.c span{display:block;font-size:10px;color:var(--text)}.c b{font-weight:600;overflow-wrap:anywhere}
  table{width:100%;border-collapse:collapse}td,th{border:1px solid var(--line);padding:5px 7px;height:26px;text-align:left}th{font-size:10px;color:var(--text);font-weight:400}
  .s{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:56px}.s div{border-top:1px solid var(--ink);padding-top:4px}p{margin:8px 0}
  </style></head><body>
  <header><div><h1>${e(hotel.name)}</h1><div>${e(hotel.address)}</div></div><div style="text-align:right"><b>Guest registration card</b><br>${e(row.bookingCode)}</div></header>
  <h2>Guest</h2><div class="g">${cell('Full name', first?.fullName || row.guestName)}${cell('Mobile', first?.phone ?? row.guestPhone ?? '')}${cell('Email', row.guestEmail ?? '')}${cell('Nationality', first?.nationality ?? row.guestNationality ?? '')}${cell('Date of birth', first?.dob ?? '')}${cell('Reason for the visit', row.visitReason ?? '')}${cell('Home address', first?.address ?? '', true)}${cell('Coming from', first?.comingFrom ?? '')}${cell('Going to', first?.goingTo ?? '')}${cell('Vehicle number')}</div>
  <h2>ID shown at check-in</h2><div class="g">${cell('Kind of ID', first?.idType ?? '')}${cell('ID number', ending(first?.idLast4))}${cell('Valid until', first?.idExpires ?? '')}${cell('For guests from abroad: visa number', ending(first?.visaLast4))}${cell('Visa valid until', first?.visaExpires ?? '')}${cell('Arrived in India on', first?.arrivedIndiaOn ?? '')}</div>
  <h2>Stay</h2><div class="g">${cell('Arrival', `${day(row.checkIn)} ${row.checkInTime ?? ''}`)}${cell('Departure', `${day(row.checkOut)} ${row.checkOutTime ?? ''}`)}${cell('Nights', String(nightsOf(row)))}${cell('Room', rooms)}${cell('Guests', guestsText(row))}${cell('Total with GST', `${rupees(row.totalAmount)}, paid ${rupees(row.paid)}`)}</div>
  ${lines ? `<h2>Other guests</h2><table><tr><th>Name</th><th>Age</th><th>Nationality</th><th>ID number</th></tr>${lines}</table>` : ''}
  ${row.terms ? `<p>Cancellation: ${freeUntil(row.terms) ? `free until ${e(freeUntil(row.terms)!)}, then ` : ''}${e(row.terms.late)} Not arriving: ${e(row.terms.noShow)}</p>` : ''}
  <p>The details above are correct, and I follow the rules of the hotel.</p>
  <div class="s"><div>Signature of the guest, date</div><div>For the hotel</div></div></body></html>`;
}

/** Prints the card of a booking, headed with the hotel's own name and address. */
export function printRegistrationCard(row: Booking, guests: GuestRecord[] = []): void {
  const hotel = requireProperty(requireActivePropertyId());
  const address = [hotel.addressLine1, hotel.addressLine2, hotel.city, hotel.state, hotel.postalCode].filter(Boolean).join(', ');
  printHtml(registrationCard(row, { name: hotel.name, address }, guests));
}

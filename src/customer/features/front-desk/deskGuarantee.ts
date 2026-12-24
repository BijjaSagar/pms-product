import type { Guarantee } from '../../../shared/services/deskApi';
import { rupees } from './deskText';

/** The ways a booking can be guaranteed; `releaseTime` is when the hotel lets go of a room without one. */
export function guaranteeOptions(advance: string | number, advanceText: string, releaseTime: string | null, channel: boolean, mayTakeMoney: boolean): Array<{ value: Guarantee; title: string; text: string; disabled?: string }> {
  return [
    { value: 'ADVANCE', title: 'Advance payment', text: Number(advance) > 0 ? `${rupees(advance)} now (${advanceText.toLowerCase()}).` : 'The guest pays something now.', disabled: mayTakeMoney ? undefined : 'You may not take payments.' },
    { value: 'COMPANY', title: 'Company guarantee', text: 'A company promises to pay.' },
    { value: 'CHANNEL', title: 'Paid through the channel', text: 'The travel site or agent has the money.', disabled: channel ? undefined : 'Only for a booking from a travel site or agent.' },
    { value: 'NONE', title: 'No guarantee', text: `The room is let go ${releaseTime ? `at ${releaseTime}` : 'on the evening'} ${releaseTime ? 'on' : 'of'} the arrival day.` },
  ];
}
export const isChannel = (source: string | null | undefined): boolean => !['direct', 'corp', 'corporate'].includes((source ?? 'Direct').toLowerCase());

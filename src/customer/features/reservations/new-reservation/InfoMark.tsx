import { Info } from 'lucide-react';

/** The "i" of a button that explains something: white on a filled blue disc. */
export function InfoMark() {
  return <Info size={18} className="fill-info-fill text-info-foreground [&>circle]:stroke-info-fill" aria-hidden="true" />;
}

import * as Lucide from 'lucide-react';
import { Button } from '../../../shared/components/ui/primitives';

/** The stages of a check-in or check-out. A stage already reached can be opened again. */
export function Steps({ label, names, at, reached, onGo }: { label: string; names: string[]; at: number; reached: number; onGo: (step: number) => void }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label={label}>
      {names.map((name, index) => (
        <li key={name} className="flex items-center gap-2">
          {index > 0 ? <span className="h-px w-6 bg-divider sm:w-12" aria-hidden="true" /> : null}
          <Button variant="bare" disabled={index > reached || index === at} aria-current={index === at ? 'step' : undefined} onClick={() => onGo(index)}
            className={`flex items-center gap-2 text-body ${index === at ? 'font-semibold text-ink' : index <= reached ? 'cursor-pointer text-ink hover:underline' : 'text-ink-secondary'}`}
          >
            <span className={`grid size-6 flex-none place-items-center rounded-full border text-label font-semibold ${index < at ? 'border-success-border bg-success-bg text-success-text' : index === at ? 'border-primary text-primary' : 'border-border text-ink-secondary'}`}>
              {index < at ? <Lucide.Check size={16} aria-label="Done" /> : index + 1}
            </span>
            {name}
          </Button>
        </li>
      ))}
    </ol>
  );
}

export function CheckLine({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className="flex items-start gap-2 text-body text-ink">
      {ok ? <Lucide.CircleCheck size={16} className="mt-0.5 flex-none text-success-text" aria-label="Done" /> : <Lucide.CircleAlert size={16} className="mt-0.5 flex-none text-warning-text" aria-label="Open" />}
      {children}
    </li>
  );
}

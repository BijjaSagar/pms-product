import * as Lucide from 'lucide-react';
import { CARD, FIELD, FIELD_INVALID, HEADING } from '../../../components/brand/brandStyles';

interface ActivationKeyStepProps {
  value: string;
  onChange: (value: string) => void;
  /** Why the key was refused, once the user has tried to continue. */
  error: string | null;
  verified: boolean;
  disabled: boolean;
}

/** The activation key that unlocks adding this property. The server holds the key and checks it. */
export function ActivationKeyStep({ value, onChange, error, verified, disabled }: ActivationKeyStepProps) {
  return (
    <section className={CARD}>
      <header className="flex items-center gap-3 border-b border-border/70 px-5 py-4">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Lucide.KeyRound size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className={`text-[15px] font-semibold leading-tight tracking-[-0.02em] text-ink ${HEADING}`}>Activation key</h3>
          <p className="text-[12px] text-ink-secondary">Enter the key you were given for this property</p>
        </div>
      </header>
      <div className="p-5">
        <label htmlFor="activation-key" className="block text-[13px] font-medium text-ink">
          Activation key
        </label>
        <input
          id="activation-key"
          className={`${error ? FIELD_INVALID : FIELD} mt-1.5 w-full font-mono tracking-[0.08em]`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          maxLength={200}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          placeholder="Enter your activation key"
        />
        {error ? <p className="mt-1 text-[12px] text-danger-text">{error}</p> : null}
        {verified && !error ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-success-text">
            <Lucide.CheckCircle2 size={14} aria-hidden="true" /> Key accepted
          </p>
        ) : null}
      </div>
    </section>
  );
}

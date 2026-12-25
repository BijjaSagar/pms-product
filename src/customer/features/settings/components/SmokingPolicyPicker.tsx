import * as Lucide from 'lucide-react';
import type { SmokingPolicyKey } from '../../../../shared/services/roomListingApi';
import { Button } from '../../../../shared/components/ui/primitives';

const POLICIES: { key: SmokingPolicyKey; name: string; description: string; icon: Lucide.LucideIcon }[] = [
  { key: 'ALL_NON_SMOKING', name: 'All rooms non smoking', description: 'Smoking is not allowed in any room', icon: Lucide.CigaretteOff },
  { key: 'SMOKING_PERMITTED', name: 'Smoking permitted in rooms', description: 'Guests may smoke in their rooms', icon: Lucide.Cigarette },
];

/** Two exclusive choices. Choosing the selected one again, or Clear, leaves the policy unset. */
export function SmokingPolicyPicker({
  value,
  disabled,
  onChange,
}: {
  value: SmokingPolicyKey | null;
  disabled: boolean;
  onChange: (next: SmokingPolicyKey | null) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Smoking policy">
        {POLICIES.map(({ key, name, description, icon: Icon }) => {
          const selected = value === key;
          return (
            <Button variant="bare"
              key={key}
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(selected ? null : key)}
              className={`flex items-center gap-2 pms-choice text-left disabled:cursor-not-allowed disabled:opacity-70 ${
                selected ? 'is-on ring-1 ring-primary' : ''
              }`}
            >
              <span
                className={`flex h-8 w-8 flex-none items-center justify-center rounded-control ${
                  selected ? 'bg-primary text-primary-foreground' : 'bg-subtle text-ink-secondary'
                }`}
              >
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium text-ink">{name}</span>
                <span className="block text-label text-ink-secondary">{description}</span>
              </span>
              {selected ? <Lucide.CheckCircle2 size={16} className="flex-none text-primary" aria-hidden="true" /> : null}
            </Button>
          );
        })}
      </div>
      {value !== null ? (
        <div>
          <Button variant="secondary" onClick={() => onChange(null)} disabled={disabled}>
            Clear policy
          </Button>
        </div>
      ) : (
        <p className="text-label text-ink-secondary">No policy is set.</p>
      )}
    </div>
  );
}

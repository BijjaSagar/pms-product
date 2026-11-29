import { Field } from '../../../shared/components/ui/controls';
import { SelectField } from '../../../shared/components/ui/primitives';
import { userApi } from '../../../shared/services/userApi';
import { useApiResource } from '../../../shared/services/useApiResource';

export const NO_MANAGER = '';

/** Only the Super Super Admin chooses a manager; for a Relationship Manager an owner is always their own. */
export function ManagerSelect({ value, onChange, disabled, hint }: { value: string; onChange: (id: string) => void; disabled?: boolean; hint?: string }) {
  const managers = useApiResource(() => userApi.list('RM'), []);
  return (
    <Field label="Relationship manager" hint={hint ?? 'Leave empty to look after this owner directly from the platform.'}>
      <SelectField value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled || !managers.data}>
        <option value={NO_MANAGER}>No manager</option>
        {(managers.data ?? []).map((m) => (
          <option key={m.id} value={m.id} disabled={!m.isActive}>
            {m.name} ({m.ownerCount}/{m.maxOwners} owners){m.isActive ? '' : ' · off'}
          </option>
        ))}
      </SelectField>
    </Field>
  );
}

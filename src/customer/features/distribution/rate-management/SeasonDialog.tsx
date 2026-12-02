import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, TextField } from '../../../../shared/components/ui/primitives';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { Season } from '../../../../shared/services/rateApi';
import { shiftDate } from '../../../../shared/utils/date';
import { toast } from '../../../../shared/utils/toast';

interface Props {
  propertyId: string;
  season: Season | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Adds a season, or changes one. The server refuses one that overlaps another active season. */
export function SeasonDialog({ propertyId, season, onClose, onSaved }: Props) {
  const [name, setName] = useState(season?.name ?? '');
  const [startDate, setStartDate] = useState(season?.startDate ?? shiftDate(BUSINESS_DATE, 30));
  const [endDate, setEndDate] = useState(season?.endDate ?? shiftDate(BUSINESS_DATE, 44));
  const [adjustment, setAdjustment] = useState(String(season?.adjustmentPct ?? 20));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const pct = Number(adjustment);
    if (name.trim().length < 2) return setError('Enter a season name.');
    if (!startDate || !endDate || startDate > endDate) return setError('Choose a valid date range.');
    if (!Number.isFinite(pct) || pct < -90 || pct > 500) return setError('The adjustment must be between -90% and 500%.');
    setError('');
    setSaving(true);
    const body = { name: name.trim(), startDate, endDate, adjustmentPct: pct };
    try {
      if (season) await rateApi.updateSeason(propertyId, season.id, body);
      else await rateApi.createSeason(propertyId, body);
      toast(season ? 'Season saved' : 'Season added', { detail: body.name, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={season ? `Edit ${season.name}` : 'Add seasonal pricing'}
      subtitle="Every base price in the date range moves by this percentage."
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="button" onClick={() => void save()} disabled={saving} icon={<Lucide.Check size={14} />}>
            {season ? 'Save season' : 'Add season'}
          </Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Season name" required className="sm:col-span-2">
          <TextField autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="e.g. Winter holidays" />
        </Field>
        <Field label="Start date" required>
          <TextField type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </Field>
        <Field label="End date" required>
          <TextField type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} />
        </Field>
        <Field label="Adjustment (%)" required hint="Negative lowers prices, positive raises them." className="sm:col-span-2">
          <TextField type="number" inputMode="decimal" value={adjustment} min={-90} max={500} step={0.5} onChange={(event) => setAdjustment(event.target.value)} />
        </Field>
      </div>
      {error && <p className="mt-3 text-label font-medium text-danger-text" role="alert">{error}</p>}
    </Modal>
  );
}

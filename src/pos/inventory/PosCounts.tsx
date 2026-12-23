import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Card, CardTitle, TableContainer } from '../../shared/components/ui/display';
import { OpsError } from '../../shared/components/ui/ops';
import { Modal } from '../../shared/components/ui/overlays';
import { Button, TextField } from '../../shared/components/ui/primitives';
import { posStockApi, type StockItem } from '../../shared/services/posStockApi';
import { formatCurrency } from '../../shared/utils/currency';
import { toast } from '../../shared/utils/toast';
import { usePos } from '../posContext';
import { newId } from '../posData';
import { Empty } from '../PosPage';
import { qtyText, shortUnit, typedNumber } from '../stockUnits';
import { attempt, useServer } from '../useServer';
import { levelAt } from './stockState';
import { dayAndTime, signed } from './stockText';

const FORM = 'pos-count-form';

/** What was found on the shelves. Items left empty are not counted. */
function CountDialog({ propertyId, outletId, items, onClose, onSaved }: { propertyId: string; outletId: string; items: StockItem[]; onClose: () => void; onSaved: () => void }) {
  const { outlets, tickets } = usePos();
  const [key] = useState(newId);
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const cooking = tickets.some((ticket) => ticket.status !== 'ready');
  const lines = items.flatMap((item) => {
    const value = typedNumber(counted[item.id] ?? '');
    return value === null ? [] : [{ stockItemId: item.id, counted: value }];
  });

  const save = async () => {
    if (!lines.length || saving) return;
    setSaving(true);
    const done = await attempt(() => posStockApi.count(propertyId, key, { outletId, note: note.trim(), lines }));
    setSaving(false);
    if (!done) return;
    onSaved();
    toast('Count saved', { detail: `${lines.length} ${lines.length === 1 ? 'item' : 'items'}`, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Count the stock of ${outlets.find((outlet) => outlet.id === outletId)?.name ?? ''}`}
      subtitle="Type what is on the shelf. Leave an item empty to skip it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !lines.length}>
            Save count
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="flex flex-col gap-4 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {cooking && <p className="rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-label text-warning-text">Orders are being cooked. Their ingredients leave the stock when the ticket is ready, so a count is most exact when the kitchen board is empty.</p>}
        <ul className="divide-y divide-divider">
          {items.map((item) => {
            const level = levelAt(item, outletId);
            const value = typedNumber(counted[item.id] ?? '');
            const difference = level && value !== null ? Math.round((value - level.qty) * 10_000) / 10_000 : 0;
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="min-w-36 flex-1">
                  <span className="block text-label font-semibold text-ink">{item.name}</span>
                  <span className="text-micro text-ink-muted">{level ? `Expected ${qtyText(level.qty, item.unit)}` : 'First count here: opening stock'}</span>
                </span>
                {difference !== 0 && <span className={`tnum text-label font-semibold ${difference < 0 ? 'text-danger-text' : 'text-warning-text'}`}>{signed(difference, item.unit)}</span>}
                <span className="flex items-center gap-1.5">
                  <TextField className="w-28 text-right" aria-label={`Counted ${item.name}`} type="number" min={0} step="any" value={counted[item.id] ?? ''} onChange={(e) => setCounted({ ...counted, [item.id]: e.target.value })} />
                  <span className="w-7 text-label text-ink-secondary">{shortUnit(item.unit)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <Field label="Note">
          <TextField value={note} maxLength={200} placeholder="Weekly count" onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export function PosCountsTab({ propertyId, outletId, items, reloadStock }: { propertyId: string; outletId: string; items: StockItem[]; reloadStock: () => void }) {
  const [counting, setCounting] = useState(false);
  const kept = items.filter((item) => item.active);
  const { data: counts, problem, reload } = useServer(`counts:${propertyId}`, () => posStockApi.counts(propertyId));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-label text-ink-secondary">A count sets the stock to what is really there and keeps the difference. The first count of an item is its opening stock.</p>
        <Button variant="primary" icon={<Lucide.ClipboardList size={14} />} disabled={!kept.length} onClick={() => setCounting(true)}>
          Count stock
        </Button>
      </div>
      {problem && <OpsError message={problem} onRetry={reload} />}
      {!counts && !problem && <p className="py-8 text-center text-label text-ink-muted">Loading the counts…</p>}
      {counts?.length === 0 && <Empty icon={Lucide.ClipboardList} title="No counts yet" hint={kept.length ? 'Start with one count of everything on the shelves.' : 'Add stock items first, then count them.'} />}
      {counts?.map((count) => {
        const lost = count.lines.reduce((sum, line) => sum + Number(line.value), 0);
        const off = count.lines.filter((line) => line.difference !== 0);
        return (
          <Card key={count.id}>
            <CardTitle
              icon={Lucide.ClipboardList}
              title={`${count.outlet} · ${dayAndTime(count.at)}`}
              subtitle={[`${count.lines.length} ${count.lines.length === 1 ? 'item' : 'items'} by ${count.by}`, count.note].filter(Boolean).join(' · ')}
              action={<span className={`tnum text-title font-bold ${lost < 0 ? 'text-danger-text' : 'text-ink'}`}>{formatCurrency(lost)}</span>}
            />
            {off.length === 0 ? (
              <p className="text-label text-success-text">Everything was as expected.</p>
            ) : (
              <TableContainer>
                <table className="pms-table w-full [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                  <thead>
                    <tr>
                      {['Item', 'Expected', 'Counted', 'Difference', 'Value'].map((head) => (
                        <th key={head} className="whitespace-nowrap text-label font-semibold">
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {off.map((line) => (
                      <tr key={line.name}>
                        <td className="font-semibold text-ink">{line.name}</td>
                        <td className="tnum whitespace-nowrap">{qtyText(line.expected, line.unit)}</td>
                        <td className="tnum whitespace-nowrap">{qtyText(line.counted, line.unit)}</td>
                        <td className={`tnum whitespace-nowrap font-semibold ${line.difference < 0 ? 'text-danger-text' : 'text-warning-text'}`}>{signed(line.difference, line.unit)}</td>
                        <td className="tnum whitespace-nowrap">{formatCurrency(Number(line.value))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableContainer>
            )}
          </Card>
        );
      })}
      {counting && (
        <CountDialog
          propertyId={propertyId}
          outletId={outletId}
          items={kept}
          onClose={() => setCounting(false)}
          onSaved={() => {
            reload();
            reloadStock();
          }}
        />
      )}
    </>
  );
}

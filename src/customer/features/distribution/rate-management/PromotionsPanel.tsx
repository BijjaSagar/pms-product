import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge } from '../../../../shared/components/ui/display';
import { Button } from '../../../../shared/components/ui/primitives';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { Promotion, RatePlan } from '../../../../shared/services/rateApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { toast } from '../../../../shared/utils/toast';
import { formatAmount, formatSeasonPeriod } from './data';
import { PromotionDialog } from './PromotionDialog';

interface Props {
  propertyId: string;
  plans: RatePlan[];
  canEdit: boolean;
}

type Editing = { kind: 'closed' } | { kind: 'create' } | { kind: 'edit'; promotion: Promotion };

const discountText = (promotion: Promotion) =>
  promotion.discountKind === 'PERCENT' ? `${Number(promotion.value)}% off` : `${formatAmount(promotion.value)} off each night`;

/** Discounts on stays in a date range, for chosen plans. A quote applies the best one that fits the stay. */
export function PromotionsPanel({ propertyId, plans, canEdit }: Props) {
  const promotions = useApiResource(() => rateApi.promotions(propertyId), [propertyId]);
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' });
  const [confirming, setConfirming] = useState<string | null>(null);
  const list = promotions.data ?? [];
  const codes = (ids: string[]) => ids.map((id) => plans.find((plan) => plan.id === id)?.code ?? '—').join(', ');

  const change = async (run: () => Promise<unknown>, done: string, name: string) => {
    try {
      await run();
      toast(done, { detail: name, tone: 'success' });
      promotions.refresh();
    } catch (cause) {
      toast('Could not change the promotion', { detail: displayError(cause), tone: 'danger' });
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="promotions-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.BadgePercent size={18} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 id="promotions-title" className="text-title font-bold tracking-tight text-ink">Deals and Promotions</h2>
            <p className="mt-0.5 text-label text-ink-muted">Discounts for stays in a date range. Quotes apply the best promotion that fits the stay.</p>
          </div>
        </div>
        {canEdit ? (
          <Button variant="primary" type="button" onClick={() => setEditing({ kind: 'create' })} icon={<Lucide.Plus size={15} />} className="w-full sm:w-auto" disabled={plans.length === 0}>
            Add promotion
          </Button>
        ) : null}
      </div>

      {promotions.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load the promotions: {promotions.error}</p>
      ) : promotions.data === null ? (
        <p className="py-10 text-center text-label text-ink-muted">Loading promotions…</p>
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-body text-ink-muted">No promotions yet.{canEdit && plans.length === 0 ? ' Create a rate plan first.' : ''}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {list.map((promotion) => {
            const over = promotion.stayTo < BUSINESS_DATE;
            return (
              <article key={promotion.id} className="flex flex-col justify-between gap-3 rounded-card border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-title font-semibold text-ink">{promotion.name}</h3>
                    <p className="mt-0.5 text-label font-semibold text-success-text">{discountText(promotion)}</p>
                  </div>
                  {!promotion.isActive ? <Badge tone="neutral" dot>Paused</Badge> : over ? <Badge tone="neutral">Over</Badge> : <Badge tone="success" dot>Active</Badge>}
                </div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-label">
                  <dt className="text-ink-muted">Stay</dt>
                  <dd className="text-ink-secondary">{formatSeasonPeriod(promotion.stayFrom, promotion.stayTo)}</dd>
                  {promotion.bookFrom || promotion.bookTo ? (
                    <>
                      <dt className="text-ink-muted">Book</dt>
                      <dd className="text-ink-secondary">{promotion.bookFrom ?? 'any time'} to {promotion.bookTo ?? 'any time'}</dd>
                    </>
                  ) : null}
                  {promotion.minNights ? (
                    <>
                      <dt className="text-ink-muted">Minimum</dt>
                      <dd className="text-ink-secondary">{promotion.minNights} nights</dd>
                    </>
                  ) : null}
                  <dt className="text-ink-muted">Plans</dt>
                  <dd className="break-words font-mono text-ink-secondary">{codes(promotion.ratePlanIds)}</dd>
                </dl>
                {canEdit ? (
                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-divider pt-3">
                    {confirming === promotion.id ? (
                      <>
                        <Button variant="secondary" type="button" onClick={() => setConfirming(null)}>Keep</Button>
                        <Button
                          variant="danger"
                          type="button"
                          onClick={() => {
                            setConfirming(null);
                            void change(() => rateApi.removePromotion(propertyId, promotion.id), 'Promotion removed', promotion.name);
                          }}
                        >
                          Remove
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button variant="link" type="button" onClick={() => setEditing({ kind: 'edit', promotion })}>Edit</Button>
                        <Button
                          variant="link"
                          type="button"
                          onClick={() =>
                            void change(
                              () => rateApi.updatePromotion(propertyId, promotion.id, { isActive: !promotion.isActive }),
                              promotion.isActive ? 'Promotion paused' : 'Promotion switched on',
                              promotion.name,
                            )
                          }
                        >
                          {promotion.isActive ? 'Pause' : 'Switch on'}
                        </Button>
                        <Button variant="text" type="button" onClick={() => setConfirming(promotion.id)} className="text-danger-text hover:underline">Remove</Button>
                      </>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {editing.kind !== 'closed' ? (
        <PromotionDialog
          propertyId={propertyId}
          promotion={editing.kind === 'edit' ? editing.promotion : null}
          plans={plans}
          onClose={() => setEditing({ kind: 'closed' })}
          onSaved={() => {
            setEditing({ kind: 'closed' });
            promotions.refresh();
          }}
        />
      ) : null}
    </section>
  );
}

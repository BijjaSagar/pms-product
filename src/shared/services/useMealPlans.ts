import { useCallback } from 'react';
import { mealPlanApi } from './mealPlanApi';
import { requireActivePropertyId } from './propertyAccess';
import { useApiResource } from './useApiResource';

/** The meal plan catalog of the active property: its order, and the names set in Settings. */
export function useMealPlans() {
  const load = useCallback(() => mealPlanApi.list(requireActivePropertyId()), []);
  const { data } = useApiResource(load);
  const catalog = [...(data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  return {
    /** The given codes in catalog order. */
    inOrder: (codes: string[]) => {
      const known = catalog.map((plan) => plan.code).filter((code) => codes.includes(code));
      return [...known, ...codes.filter((code) => !known.includes(code))];
    },
    /** The short name of a plan, or its code while the catalog loads. */
    nameOf: (code: string) => catalog.find((plan) => plan.code === code)?.shortDisplayName || code,
  };
}

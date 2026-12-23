import { request } from './http';
import type { StockUnit } from './posStockApi';

export interface SopIngredient {
  stockItemId: string;
  qty: number;
  unit: StockUnit;
}

/** How one portion of a dish is made. */
export interface DishSop {
  itemId: string;
  prepMinutes: number | null;
  steps: string[];
  notes: string;
  ingredients: (SopIngredient & { name: string })[];
  /** What one portion's ingredients cost now; null for those who do not see costs. */
  cost: string | null;
  updatedBy: string;
  updatedAt: number;
}

export interface DishSopInput {
  prepMinutes?: number;
  steps: string[];
  notes: string;
  ingredients: SopIngredient[];
}

export type ChecklistKind = 'OPENING' | 'DURING' | 'CLOSING' | 'HYGIENE';

export interface Checklist {
  id: string;
  title: string;
  kind: ChecklistKind;
  /** Null for one that covers the whole property. */
  outletId: string | null;
  outlet: string | null;
  /** 1 (Monday) to 7; empty means every day. */
  weekdays: number[];
  /** Whether it is done on the day shown. */
  due: boolean;
  active: boolean;
  /** As they are on the day shown. */
  steps: string[];
  /** As they are from the next time it starts. */
  nextSteps: string[];
  ticks: { position: number; by: string; at: number; note: string }[];
}

export interface ChecklistDay {
  date: string;
  today: string;
  checklists: Checklist[];
}

export interface ChecklistInput {
  title: string;
  kind: ChecklistKind;
  outletId?: string;
  steps: string[];
  weekdays: number[];
}

const base = (propertyId: string) => `/properties/${propertyId}/pos`;

/** Standard operating procedures: how each dish is made, and the checklists staff work through. */
export const posSopApi = {
  dishes: (propertyId: string) => request<DishSop[]>(`${base(propertyId)}/sops`),
  saveDish: (propertyId: string, itemId: string, body: DishSopInput) => request<DishSop>(`${base(propertyId)}/sops/${itemId}`, body, 'PUT'),
  removeDish: (propertyId: string, itemId: string) => request<void>(`${base(propertyId)}/sops/${itemId}`, undefined, 'DELETE'),
  checklists: (propertyId: string, date?: string) => request<ChecklistDay>(`${base(propertyId)}/checklists${date ? `?date=${date}` : ''}`),
  addChecklist: (propertyId: string, body: ChecklistInput) => request<{ id: string }>(`${base(propertyId)}/checklists`, body),
  updateChecklist: (propertyId: string, id: string, body: ChecklistInput) => request<{ id: string }>(`${base(propertyId)}/checklists/${id}`, body, 'PATCH'),
  removeChecklist: (propertyId: string, id: string) => request<void>(`${base(propertyId)}/checklists/${id}`, undefined, 'DELETE'),
  tick: (propertyId: string, id: string, position: number, body: { done: boolean; note?: string }) =>
    request<void>(`${base(propertyId)}/checklists/${id}/steps/${position}`, body, 'PUT'),
};

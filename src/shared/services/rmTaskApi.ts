import { request } from './http';

export type RmTaskStatus = 'OPEN' | 'DONE';

/** A follow-up an RM keeps for an owner they look after. Owners read theirs. */
export interface RmTask {
  id: string;
  ownerId: string;
  ownerName: string;
  rmId: string;
  rmName: string;
  title: string;
  notes: string | null;
  /** A calendar day, year-month-day, or null. */
  dueDate: string | null;
  status: RmTaskStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface NewRmTaskInput {
  ownerId: string;
  title: string;
  notes?: string;
  dueDate?: string;
}

export interface RmTaskChange {
  title?: string;
  notes?: string;
  /** null clears the date. */
  dueDate?: string | null;
  status?: RmTaskStatus;
  version: number;
}

export const rmTaskApi = {
  list: () => request<RmTask[]>('/rm-tasks'),
  create: (body: NewRmTaskInput) => request<RmTask>('/rm-tasks', body),
  update: (id: string, body: RmTaskChange) => request<RmTask>(`/rm-tasks/${id}`, body, 'PATCH'),
};

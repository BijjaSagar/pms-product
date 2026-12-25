import type { LucideIcon } from 'lucide-react';
import { KeyRound, LogIn, LogOut, Pencil, Plus, ShieldAlert, Trash2, UserCheck } from 'lucide-react';
import type { ActivityCategory, ActivityEntry, ActivityScope } from '../../services/activityApi';
import type { BadgeTone } from '../../utils/status';
import { showDate, showTime } from '../../utils/date';

export type ActivityKind = 'create' | 'update' | 'delete' | 'signin' | 'signout' | 'password' | 'approval' | 'failed';

export interface KindStyle {
  label: string;
  Icon: LucideIcon;
  tone: BadgeTone;
}

export const KIND_STYLES: Record<ActivityKind, KindStyle> = {
  create: { label: 'Created', Icon: Plus, tone: 'success' },
  update: { label: 'Updated', Icon: Pencil, tone: 'info' },
  delete: { label: 'Deleted', Icon: Trash2, tone: 'danger' },
  signin: { label: 'Sign-in', Icon: LogIn, tone: 'neutral' },
  signout: { label: 'Sign-out', Icon: LogOut, tone: 'neutral' },
  password: { label: 'Password', Icon: KeyRound, tone: 'warning' },
  approval: { label: 'Approval', Icon: UserCheck, tone: 'success' },
  failed: { label: 'Failed', Icon: ShieldAlert, tone: 'danger' },
};

/** What people call each role; the names match the console. */
export const ROLE_NAMES: Record<string, string> = {
  SUPER_ADMIN: 'Super Super Admin', RM: 'Relationship Manager', OWNER: 'Owner', STAFF: 'Property staff', POS: 'Point of sale',
  SUPPORT: 'Support desk', SYSTEM: 'Automatic', UNKNOWN: 'Not signed in',
};

export const roleName = (role: string): string => ROLE_NAMES[role] ?? role;

/** What the page says it holds, for how far the reader's log reaches. */
export const SCOPE_TEXT: Record<ActivityScope, string> = {
  platform: 'Everything done on the platform, by everyone.',
  portfolio: 'What happened at the owners you look after, and what you did yourself.',
  company: 'What happened in your company and at its properties',
  property: 'What everyone did at this property',
  own: 'What you did, and your own sign-ins',
};

export const CATEGORY_NAMES: Record<ActivityCategory, string> = {
  access: 'Sign-ins and passwords', people: 'People and roles', property: 'Property set-up', reservations: 'Guests and reservations', rates: 'Rates',
  money: 'Folios, payments and cash', housekeeping: 'Housekeeping and maintenance', pos: 'Point of sale', support: 'Support and tasks', platform: 'Platform settings',
};

/** The areas worth offering: only the Super Super Admin reads platform changes, and each desk works in its own few. */
export function categoriesFor(role: string | undefined): ActivityCategory[] {
  if (role === 'SUPPORT') return ['access', 'support'];
  if (role === 'POS') return ['access', 'people', 'pos'];
  return (Object.keys(CATEGORY_NAMES) as ActivityCategory[]).filter((category) => category !== 'platform' || role === 'SUPER_ADMIN');
}

const DELETE_VERBS = /(delete|remove|cancel|reject|revoke|refuse|void|reverse|clear|dispose|no-show)/;
const CREATE_VERBS = /(create|register|issue|record|charge|expense|cash-in|cash-out|report|open$|\.log$)/;

/** Reads the kind of change off the dotted action name (`reservation.cancel`) and how it ended. */
export function activityKind(entry: Pick<ActivityEntry, 'action' | 'result'>): ActivityKind {
  const { action } = entry;
  if (entry.result === 'failure') return 'failed';
  if (action === 'auth.login') return 'signin';
  if (action === 'auth.logout') return 'signout';
  if (/(password|\.pin\.)/.test(action)) return 'password';
  if (/(\.approve$|approval\.(approve|pin))/.test(action)) return 'approval';
  if (DELETE_VERBS.test(action)) return 'delete';
  if (CREATE_VERBS.test(action)) return 'create';
  return 'update';
}

/** The heading of a day: "Today", "Yesterday", or "Friday, 18 December", with the year when it is not this one. */
export function dayName(iso: string, now = new Date()): string {
  const day = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(day)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

export const clockTime = (iso: string) => showTime(iso);

export const fullStamp = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { hour12: true, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** A short browser and system label from a user-agent string, so the row does not show 150 characters of it. */
export function deviceLabel(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Chrome\//.test(userAgent) ? 'Chrome' : /Firefox\//.test(userAgent) ? 'Firefox' : /Safari\//.test(userAgent) ? 'Safari' : null;
  const system = /Windows/.test(userAgent) ? 'Windows' : /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Mac OS/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : null;
  return [browser, system].filter(Boolean).join(' on ') || userAgent.slice(0, 40);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One value as text; objects and lists as indented JSON, so nothing the server kept is hidden. */
export function showValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)) return fullStamp(value);
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

/** `room_number` and `roomNumber` as "Room number". */
export function fieldName(key: string): string {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Fields that say nothing to a reader; the full record is still under Technical details. */
const NOISE = /^(id|at|ip|user_?agent|updated_at|created_at|updatedAt|createdAt|.*(_id|Id|Ids))$/i;

export interface FieldChange { field: string; before: unknown; after: unknown }

/** An entry's detail as people read it: the fields that changed, and the other plain facts it kept. */
export function readableDetail(detail: Record<string, unknown> | null): { changes: FieldChange[]; facts: Array<[string, unknown]> } {
  if (!detail) return { changes: [], facts: [] };
  const before = isRecord(detail.before) ? detail.before : null;
  const after = isRecord(detail.after) ? detail.after : null;
  const all = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  const fields = (Array.isArray(detail.changed) ? detail.changed.map(String) : all).filter((field) => !NOISE.test(field));
  const shown = (value: unknown) => value !== null && value !== undefined && value !== '' && typeof value !== 'object';
  // Something new or gone has only one side: its fields read as facts, not as changes.
  const only = before && after ? null : (after ?? before);
  return {
    changes: before && after ? fields.map((field) => ({ field, before: before[field], after: after[field] })) : [],
    facts: [...Object.entries(detail), ...Object.entries(only ?? {}).filter(([key]) => !(key in detail))].filter(([key, value]) => !NOISE.test(key) && shown(value)),
  };
}

/** What an entry is about. The server names some of them by their plain date. */
export const subjectText = (subject: string): string => subject.replace(/\b\d{4}-\d{2}-\d{2}\b/g, showDate);

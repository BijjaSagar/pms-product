import * as Lucide from 'lucide-react';
import type { UserRoleKey } from '../../shared/services/authApi';

/** The screens of the console. `new-property` is the setup wizard, reached from Properties. */
export type ConsoleView = 'overview' | 'users' | 'owners' | 'properties' | 'approvals' | 'keys' | 'company-users' | 'audit' | 'otas' | 'activity' | 'tickets' | 'support' | 'tasks' | 'updates' | 'new-property';

export interface ConsoleNavItem {
  id: Exclude<ConsoleView, 'new-property'>;
  label: string;
  hint: string;
  icon: Lucide.LucideIcon;
}

const ITEMS: Record<ConsoleNavItem['id'], ConsoleNavItem> = {
  overview: { id: 'overview', label: 'Dashboard', hint: 'At a glance', icon: Lucide.LayoutDashboard },
  users: { id: 'users', label: 'Users', hint: 'Everyone who can sign in, and their role', icon: Lucide.Users },
  owners: { id: 'owners', label: 'Owners', hint: 'Companies and their users', icon: Lucide.Briefcase },
  properties: { id: 'properties', label: 'Properties', hint: 'Hotels, resorts and their teams', icon: Lucide.Building2 },
  approvals: { id: 'approvals', label: 'Approvals', hint: 'Review submitted properties', icon: Lucide.ClipboardCheck },
  keys: { id: 'keys', label: 'Activation keys', hint: 'Keys issued to owners', icon: Lucide.KeyRound },
  'company-users': { id: 'company-users', label: 'Users', hint: 'Who can sign in for your company', icon: Lucide.Users },
  audit: { id: 'audit', label: 'Audit trail', hint: 'Who created or changed what', icon: Lucide.History },
  otas: { id: 'otas', label: 'OTA channels', hint: 'The booking channels on offer', icon: Lucide.Share2 },
  tickets: { id: 'tickets', label: 'Tickets', hint: 'Support requests from owners and teams', icon: Lucide.LifeBuoy },
  support: { id: 'support', label: 'Support', hint: 'Ask for help and follow your tickets', icon: Lucide.LifeBuoy },
  tasks: { id: 'tasks', label: 'Tasks', hint: 'Follow-ups for your owners', icon: Lucide.ListChecks },
  updates: { id: 'updates', label: 'Updates', hint: 'What your manager is working on for you', icon: Lucide.ClipboardList },
  activity: { id: 'activity', label: 'Session changes', hint: 'Edits made in this browser', icon: Lucide.ListChecks },
};

/**
 * What each level of the chain sees: the platform owner everything, a manager their owners, an owner their company.
 * The Super Super Admin has no Owners screen: owners and managers are users, and get their role on Users.
 */
const VIEWS: Record<Exclude<UserRoleKey, 'STAFF' | 'POS'>, ConsoleNavItem['id'][]> = {
  SUPER_ADMIN: ['overview', 'users', 'approvals', 'keys', 'properties', 'audit', 'otas', 'tickets', 'activity'],
  RM: ['overview', 'owners', 'properties', 'tasks', 'tickets', 'audit'],
  OWNER: ['overview', 'properties', 'company-users', 'updates', 'support', 'audit'],
  SUPPORT: ['tickets'],
};

export const consoleNav = (role: Exclude<UserRoleKey, 'STAFF' | 'POS'>): ConsoleNavItem[] => VIEWS[role].map((id) => ITEMS[id]);

/** The console's own name on screen, per level. */
export const CONSOLE_NAMES: Record<Exclude<UserRoleKey, 'STAFF' | 'POS'>, { console: string; role: string }> = {
  SUPER_ADMIN: { console: 'Platform console', role: 'Super Super Admin' },
  RM: { console: 'Manager console', role: 'Relationship Manager' },
  OWNER: { console: 'Owner console', role: 'Owner' },
  SUPPORT: { console: 'Support desk', role: 'Support' },
};

export function consoleTitle(role: Exclude<UserRoleKey, 'STAFF' | 'POS'>, view: ConsoleView): string {
  return view === 'new-property' ? 'Add a property' : (consoleNav(role).find((item) => item.id === view)?.label ?? 'Dashboard');
}

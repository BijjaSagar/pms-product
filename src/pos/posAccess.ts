export type PosView = 'home' | 'terminal' | 'kitchen' | 'menu' | 'bills' | 'shifts' | 'reports' | 'team' | 'settings';

/** Who sees each entry: holding any one of the permissions is enough. */
export const POS_VIEWS: { id: PosView; label: string; needs: string[] }[] = [
  { id: 'home', label: 'POS Home', needs: ['pos.read'] },
  { id: 'terminal', label: 'Terminal', needs: ['pos.manage', 'pos.settle'] },
  { id: 'kitchen', label: 'Kitchen', needs: ['kitchen.read'] },
  { id: 'menu', label: 'Menu', needs: ['pos.menu'] },
  { id: 'bills', label: 'Bills and Shift', needs: ['pos.settle', 'pos.shift'] },
  { id: 'shifts', label: 'Approvals and Day Close', needs: ['pos.approve'] },
  { id: 'reports', label: 'POS Reports', needs: ['report.read.operations'] },
  { id: 'team', label: 'POS Team', needs: ['pos.admin'] },
  { id: 'settings', label: 'POS Settings', needs: ['pos.setup', 'pos.menu'] },
];

export const posViews = (can: (permission: string) => boolean) => POS_VIEWS.filter((view) => view.needs.some(can));

/** Where a role lands: the kitchen for a kitchen user, the terminal for waiters and cashiers, else the first screen. */
export function posHome(can: (permission: string) => boolean): PosView {
  if (can('kitchen.read') && !can('pos.read')) return 'kitchen';
  if ((can('pos.manage') || can('pos.settle')) && !can('pos.approve')) return 'terminal';
  return posViews(can)[0]?.id ?? 'home';
}

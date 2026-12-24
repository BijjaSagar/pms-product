import * as Lucide from 'lucide-react';
import type { NavGroup } from '../../../shared/components/ui/SectionNav';

export type SettingsTab =
  | 'general'
  | 'terms-inclusions'
  | 'terms-cancellations'
  | 'room-setup-2'
  | 'property-amenities'
  | 'category-amenities'
  | 'policies'
  | 'meal-plans'
  | 'payment-terms'
  | 'staff'
  | 'reservation-settings'
  | 'post-master-settings'
  | 'house-keeping'
  | 'tax-category'
  | 'tax-rule'
  | 'general-tax-setting';

const BASE_NAV_GROUPS: NavGroup<SettingsTab>[] = [
  {
    title: 'Property settings',
    items: [
      { id: 'general', label: 'Property details', icon: Lucide.Building2 },
      { id: 'terms-inclusions', label: 'Terms and inclusions', icon: Lucide.ListChecks },
      { id: 'terms-cancellations', label: 'Cancellation', icon: Lucide.CalendarX },
      { id: 'room-setup-2', label: 'Room setup', icon: Lucide.Layers },
      { id: 'property-amenities', label: 'Property amenities', icon: Lucide.Star },
      { id: 'category-amenities', label: 'Category amenities', icon: Lucide.Tags },
      { id: 'policies', label: 'Policies', icon: Lucide.FileText },
      { id: 'meal-plans', label: 'Meal plans', icon: Lucide.Utensils },
      { id: 'payment-terms', label: 'Payment terms', icon: Lucide.CreditCard },
    ],
  },
  {
    title: 'Booking settings',
    items: [
      { id: 'reservation-settings', label: 'Reservation settings', icon: Lucide.CalendarCheck },
      { id: 'post-master-settings', label: 'Post master settings', icon: Lucide.Wallet },
      { id: 'house-keeping', label: 'House keeping', icon: Lucide.SprayCan },
    ],
  },
  {
    title: 'Tax setup',
    items: [
      { id: 'tax-category', label: 'Tax category', icon: Lucide.Percent },
      { id: 'tax-rule', label: 'Tax rule', icon: Lucide.Scale },
      { id: 'general-tax-setting', label: 'General tax setting', icon: Lucide.Settings2 },
    ],
  },
];

/** Shown only to people allowed to see staff (`staff.read`). */
const PEOPLE_GROUP: NavGroup<SettingsTab> = {
  title: 'Users',
  items: [{ id: 'staff', label: 'Team & roles', icon: Lucide.Users }],
};

/** The Settings sections a person is offered: the Users section only when they may see staff. */
export const settingsNavGroups = (canSeeStaff: boolean): NavGroup<SettingsTab>[] =>
  canSeeStaff ? [...BASE_NAV_GROUPS, PEOPLE_GROUP] : BASE_NAV_GROUPS;

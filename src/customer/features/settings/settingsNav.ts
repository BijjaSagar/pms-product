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
    title: 'Property Settings',
    items: [
      { id: 'general', label: 'Property Details', icon: Lucide.Building2 },
      { id: 'terms-inclusions', label: 'Terms and Inclusions', icon: Lucide.ListChecks },
      { id: 'terms-cancellations', label: 'Cancellation', icon: Lucide.CalendarX },
      { id: 'room-setup-2', label: 'Room Setup', icon: Lucide.Layers },
      { id: 'property-amenities', label: 'Property Amenities', icon: Lucide.Star },
      { id: 'category-amenities', label: 'Category Amenities', icon: Lucide.Tags },
      { id: 'policies', label: 'Policies', icon: Lucide.FileText },
      { id: 'meal-plans', label: 'Meal Plans', icon: Lucide.Utensils },
      { id: 'payment-terms', label: 'Payment Terms', icon: Lucide.CreditCard },
    ],
  },
  {
    title: 'Booking Settings',
    items: [
      { id: 'reservation-settings', label: 'Reservation Settings', icon: Lucide.CalendarCheck },
      { id: 'post-master-settings', label: 'Post Master Settings', icon: Lucide.Wallet },
      { id: 'house-keeping', label: 'House Keeping', icon: Lucide.SprayCan },
    ],
  },
  {
    title: 'Tax Setup',
    items: [
      { id: 'tax-category', label: 'Tax Category', icon: Lucide.Percent },
      { id: 'tax-rule', label: 'Tax Rule', icon: Lucide.Scale },
      { id: 'general-tax-setting', label: 'General Tax Setting', icon: Lucide.Settings2 },
    ],
  },
];

/** Shown only to people allowed to see staff (`staff.read`). */
const PEOPLE_GROUP: NavGroup<SettingsTab> = {
  title: 'People',
  items: [{ id: 'staff', label: 'Team & Roles', icon: Lucide.Users }],
};

/** The Settings sections a person is offered: the people section only when they may see staff. */
export const settingsNavGroups = (canSeeStaff: boolean): NavGroup<SettingsTab>[] =>
  canSeeStaff ? [...BASE_NAV_GROUPS, PEOPLE_GROUP] : BASE_NAV_GROUPS;

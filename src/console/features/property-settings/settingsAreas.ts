import * as Lucide from 'lucide-react';

export type SettingsArea = 'channels' | 'whatsapp';

/** What only the Super Super Admin sets for a property, shown as the last group of the sidebar. */
export const SETTINGS_AREAS: Array<{ id: SettingsArea; label: string; icon: Lucide.LucideIcon }> = [
  { id: 'channels', label: 'OTA channels', icon: Lucide.Share2 },
  { id: 'whatsapp', label: 'WhatsApp', icon: Lucide.MessageCircle },
];

export const isSettingsArea = (id: string): id is SettingsArea => SETTINGS_AREAS.some((area) => area.id === id);

import { Tab, TabList } from '@astryxdesign/core/TabList';
import type { LucideIcon } from 'lucide-react';

export interface PageTab<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  /** A small count or flag shown after the label. */
  badge?: string | number;
}

/**
 * The section tabs of a page: an underlined row that scrolls sideways on narrow screens. Arrow keys,
 * Home and End move between tabs. Give the panel `id={panelId}` and `aria-labelledby={`${idPrefix}-tab-${active}`}`.
 */
export function PageTabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
  idPrefix,
  panelId,
}: {
  tabs: PageTab<T>[];
  active: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
  panelId: string;
}) {
  return (
    <TabList role="tablist" aria-label={label} value={active} onChange={(id) => onChange(id as T)} overflow="scroll" hasDivider size="sm" className="pms-tabs">
      {tabs.map(({ id, label: text, icon: Icon, badge }) => (
        <Tab
          key={id}
          id={`${idPrefix}-tab-${id}`}
          value={id}
          label={text}
          panelId={panelId}
          icon={Icon ? <Icon size={16} aria-hidden="true" /> : undefined}
          endContent={badge === undefined ? undefined : <span className={`tnum text-label ${id === active ? 'text-primary' : 'text-ink-secondary'}`}>{badge}</span>}
        />
      ))}
    </TabList>
  );
}

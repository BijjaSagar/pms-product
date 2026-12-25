import { SegmentedControl as AstryxSegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import type { LucideIcon } from 'lucide-react';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  Icon: LucideIcon;
}

/** A switch between views: one choice, with an icon on each. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <AstryxSegmentedControl label={label} value={value} onChange={(id) => onChange(id as T)} className="shrink-0">
      {options.map(({ id, label: text, Icon }) => (
        <SegmentedControlItem key={id} value={id} label={text} icon={<Icon size={16} aria-hidden="true" />} />
      ))}
    </AstryxSegmentedControl>
  );
}

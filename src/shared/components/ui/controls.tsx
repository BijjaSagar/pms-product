import { Children, isValidElement, useId } from 'react';
import type { ElementType, ReactNode } from 'react';
import { Field as AstryxField } from '@astryxdesign/core/Field';
import { Pagination as AstryxPagination } from '@astryxdesign/core/Pagination';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Switch as AstryxSwitch } from '@astryxdesign/core/Switch';
import { FieldContext } from './fieldContext';
import { NumberInput, SelectField, TextArea, TextField } from './primitives';

/** Controls that draw the label of the Field around them. */
const LABELLED: ElementType[] = [TextField, NumberInput, SelectField, TextArea];

/**
 * A labelled form field. With one shared control inside, that control draws the label and the error, so they are
 * tied to it. Around anything else the label names the group.
 */
export function Field({
  label,
  children,
  hint,
  error,
  required,
  className = '',
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  /** Adds the required marker after the label. */
  required?: boolean;
  /** Layout classes such as `sm:col-span-2`. */
  className?: string;
}) {
  const id = useId();
  const parts = Children.toArray(children);
  const only = parts.length === 1 ? parts[0] : null;
  const drawsLabel = isValidElement(only) && LABELLED.includes(only.type as ElementType);
  const hintId = hint && !error ? `${id}-hint` : undefined;
  return (
    <FieldContext value={{ label, drawsLabel, required, error, hintId }}>
      <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
        {drawsLabel ? children : (
          <AstryxField
            label={label}
            inputID={id}
            labelID={`${id}-label`}
            isGroupLabel
            isRequired={required}
            role="group"
            aria-labelledby={`${id}-label`}
            status={error ? { type: 'error', message: error } : undefined}
            statusVariant="detached"
          >
            {children}
          </AstryxField>
        )}
        {hintId ? <span id={hintId} className="pms-helper">{hint}</span> : null}
      </div>
    </FieldContext>
  );
}

export interface RadioOption<T extends string> {
  value: T;
  title: ReactNode;
  text?: ReactNode;
  /** Badges or a price at the far end. */
  end?: ReactNode;
  disabled?: boolean;
}

/** One choice from a few. As `cards` every choice has a frame; without it they stand in a line. */
export function RadioChoices<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  cards = false,
  className = '',
}: {
  label: string;
  hideLabel?: boolean;
  options: readonly RadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
  cards?: boolean;
  /** Layout of the choices, such as `sm:grid-cols-2`. */
  className?: string;
}) {
  return (
    <RadioList label={label} isLabelHidden={hideLabel} value={value} onChange={(next) => onChange(next as T)} size="sm" containerClassName={`pms-radios ${className}`}>
      {options.map((option) => (
        <RadioListItem
          key={option.value}
          value={option.value}
          label={option.title}
          description={option.text}
          endContent={option.end}
          isDisabled={option.disabled}
          className={cards ? `pms-choice ${option.disabled ? 'is-off' : value === option.value ? 'is-on' : ''}` : ''}
        />
      ))}
    </RadioList>
  );
}

/** A few words to pick one from, for switching what a panel shows. */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (t: T) => void;
  label: string;
}) {
  return (
    <SegmentedControl label={label} value={active} onChange={(id) => onChange(id as T)}>
      {tabs.map((t) => <SegmentedControlItem key={t.id} value={t.id} label={t.label} />)}
    </SegmentedControl>
  );
}

/** The pages of a list. `page` counts from 0, as the lists do. */
export function Pagination({
  page,
  totalPages,
  onChange,
  summary,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
  summary: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-body text-ink-secondary">{summary}</p>
      {totalPages > 1 ? (
        <AstryxPagination page={page + 1} totalPages={totalPages} onChange={(next) => onChange(next - 1)} size="sm" label="Pagination" className="pms-pages" />
      ) : null}
    </div>
  );
}

/** An on/off switch. Use it where a control sits inside a card or a row; use ToggleRow for a whole-row choice. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Read by screen readers, since the switch itself has no text. */
  label: string;
}) {
  return <AstryxSwitch label={label} isLabelHidden value={checked} onChange={(next) => onChange(next)} isDisabled={disabled} size="sm" className="flex-none" />;
}

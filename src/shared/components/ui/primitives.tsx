import { Children, Fragment, isValidElement, useState } from 'react';
import type { ButtonHTMLAttributes, ChangeEvent, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { DateInputProps } from '@astryxdesign/core/DateInput';
import { FieldLabel as AstryxFieldLabel } from '@astryxdesign/core/Field';
import { IconButton as AstryxIconButton } from '@astryxdesign/core/IconButton';
import { Selector } from '@astryxdesign/core/Selector';
import type { SelectorOptionData } from '@astryxdesign/core/Selector';
import { TextArea as AstryxTextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import type { TextInputProps } from '@astryxdesign/core/TextInput';
import { TimeInput } from '@astryxdesign/core/TimeInput';
import type { TimeInputProps } from '@astryxdesign/core/TimeInput';
import { useFieldProps } from './fieldContext';
import { plainText, splitClasses } from './reactText';
import { showDate } from '../../utils/date';

/*
 * Shared form and action controls, built on Astryx. They keep the props of the native elements, so a page never
 * imports the library itself. Every control has one height, --control-h. Colours and sizes live in tokens.css,
 * theme/astryx.css and index.css (.pms-btn-*, .pms-input, .pms-label), never in a page.
 */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'warning' | 'success' | 'bare';


const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'pms-btn-primary',
  secondary: 'pms-btn-ghost',
  ghost: 'pms-btn-ghost',
  danger: 'pms-btn-danger',
  warning: 'pms-btn-primary !bg-warning-text hover:!bg-warning-text',
  success: 'pms-btn-primary !bg-success-text hover:!bg-success-text',
  /* No look at all, for tiles, rows and menu items: the caller's classes lay it out like a plain element. */
  bare: 'pms-bare',
};

/* Astryx's own variant behind each of ours: it decides the focus ring and the forced-colours look. */
const ASTRYX_VARIANT = (variant: ButtonVariant) =>
  variant === 'danger' ? 'destructive' as const
    : variant === 'primary' || variant === 'warning' || variant === 'success' ? 'primary' as const
      : variant === 'secondary' ? 'secondary' as const : 'ghost' as const;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> };

/** Action button. `icon` is any lucide element, rendered before the label. `title` shows as a tooltip. */
export function Button({
  variant = 'secondary',
  icon,
  className = '',
  children,
  title,
  disabled,
  ...rest
}: ButtonProps & {
  variant?: ButtonVariant;
  icon?: ReactNode;
}) {
  const text = plainText(children);
  // Astryx cuts a plain label with an ellipsis. Anything richer keeps the layout the page gives it.
  const plain = text !== null && variant !== 'bare';
  return (
    <AstryxButton
      {...rest}
      label={rest['aria-label'] ?? (plain ? text : '')}
      variant={ASTRYX_VARIANT(variant)}
      isDisabled={disabled}
      tooltip={title}
      icon={plain ? icon : undefined}
      className={`${BUTTON_VARIANT[variant]} ${variant === 'bare' ? '' : 'gap-1.5 whitespace-nowrap'} ${plain ? '' : 'pms-action'} ${className}`}
    >
      {plain ? (rest['aria-label'] === undefined ? undefined : text) : <>{icon}{children}</>}
    </AstryxButton>
  );
}

/** The label of a control that stands outside a Field. `htmlFor` is the control's id. */
export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return <AstryxFieldLabel label={plainText(children) ?? ''} inputID={htmlFor} className="mb-1 block" />;
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  ref?: Ref<HTMLInputElement>;
  /** An icon at the start of the field, such as a magnifier. */
  icon?: ReactNode;
};

/** A change made by a control that has no native event, in the shape pages already read. */
const changed = (value: string) => ({ target: { value }, currentTarget: { value } });


const asText = (value: InputProps['value']) => (value === undefined || value === null ? '' : String(value));

/**
 * One-line field: text, number, date and time. In a number field a lone 0 never gets in the way:
 * it is selected on focus, and a digit typed after it replaces it, so "0" then "5" is 5 and not 05.
 */
export function TextField({
  className = '',
  type = 'text',
  value,
  onChange,
  onFocus,
  disabled,
  readOnly,
  autoFocus,
  name,
  icon,
  inputMode,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...rest
}: InputProps) {
  const field = useFieldProps(ariaLabel, rest.id ? '' : rest.placeholder);
  const { outer, frame } = splitClasses(className);
  const shared = {
    ...rest,
    ...field,
    'aria-describedby': describedBy ?? field['aria-describedby'],
    status: field.status ?? (invalid ? { type: 'error' as const } : undefined),
    containerClassName: outer,
    controlClassName: `pms-input ${frame}`,
  };

  if (type === 'date' || type === 'time') {
    const picked = {
      ...shared,
      isDisabled: disabled || readOnly,
      value: asText(value) || undefined,
      // The page reads only the value, which is what a native date or time input would have given it.
      onChange: (next: string | undefined) => onChange?.(changed(next ?? '') as ChangeEvent<HTMLInputElement>),
    };
    return type === 'date'
      ? <DateInput {...(picked as DateInputProps)} format={showDate} weekStartsOn="mon" />
      : <TimeInput {...(picked as TimeInputProps)} />;
  }

  const numeric = type === 'number' || (type !== 'password' && (inputMode === 'numeric' || inputMode === 'decimal'));
  return (
    <TextInput
      {...(shared as Partial<TextInputProps>)}
      label={field.label}
      // Astryx hands the type to the input unchanged, and number keeps the native keyboard and limits.
      type={type as TextInputProps['type']}
      isDisabled={disabled}
      isReadOnly={readOnly}
      hasAutoFocus={autoFocus}
      htmlName={name}
      inputMode={inputMode}
      startIcon={icon}
      value={asText(value)}
      onFocus={(event) => {
        const input = event.currentTarget as HTMLInputElement;
        if (numeric && /^0(\.0*)?$/.test(input.value)) input.select();
        onFocus?.(event as Parameters<NonNullable<typeof onFocus>>[0]);
      }}
      onChange={(_next, event) => {
        const input = event.currentTarget;
        if (numeric && asText(value) === '0' && /^0\d$/.test(input.value)) input.value = input.value.slice(1);
        onChange?.(event);
      }}
    />
  );
}

/**
 * A number field for a value kept as a number. It can be emptied while typing; the limits are applied
 * to what the page receives, and the field shows the resulting number once it is left.
 */
export function NumberInput({
  value,
  onChange,
  min = 0,
  max = Infinity,
  whole = false,
  blankZero = false,
  onBlur,
  onKeyDown,
  ...rest
}: Omit<InputProps, 'value' | 'onChange' | 'min' | 'max' | 'type'> & {
  /** null shows an empty field. */
  value: number | null;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** Drops decimals. */
  whole?: boolean;
  /** Shows 0 as an empty field, for use with a placeholder. */
  blankZero?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => (whole ? Math.floor(Number(text)) : Number(text)) || 0;
  const commit = () => {
    if (draft === null) return;
    const next = Math.min(max, Math.max(min, read(draft)));
    if (next !== value) onChange(next);
    setDraft(null);
  };
  return (
    <TextField
      inputMode={whole ? 'numeric' : 'decimal'}
      {...rest}
      type="number"
      min={min}
      max={Number.isFinite(max) ? max : undefined}
      value={draft ?? (value === null || (blankZero && value === 0) ? '' : value)}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setDraft(text);
        // Below the minimum the entry is empty or half typed ("1" on the way to "12"); it waits until the field is left.
        const next = read(text);
        if (next >= min) onChange(Math.min(max, next));
      }}
      onBlur={(event) => {
        commit();
        onBlur?.(event);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        onKeyDown?.(event);
      }}
    />
  );
}

/** The part of a change event a dropdown can give: what was picked. */
interface PickEvent {
  target: { value: string };
  currentTarget: { value: string };
}

/** Reads the <option> elements of a dropdown, through fragments and lists. */
function readOptions(children: ReactNode): SelectorOptionData[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(child)) return [];
    if (child.type === Fragment) return readOptions(child.props.children);
    const label = plainText(child.props.children) ?? '';
    return [{ value: String(child.props.value ?? label), label, disabled: child.props.disabled }];
  });
}

/** A list this long gets a search box. */
const SEARCH_FROM = 12;

/** Dropdown. Takes <option> children like a native select, and is sized like TextField. */
export function SelectField({
  className = '',
  children,
  value,
  onChange,
  disabled,
  name,
  title,
  search,
  'aria-label': ariaLabel,
  ...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  onChange?: (event: PickEvent) => void;
  /** Whether the list has a search box; by default a long one does. */
  search?: boolean;
}) {
  const field = useFieldProps(ariaLabel, rest.id ? '' : title);
  const { outer, frame } = splitClasses(className);
  const options = readOptions(children);
  return (
    <Selector
      {...(rest as Record<string, unknown>)}
      {...field}
      options={options}
      value={String(value ?? '')}
      onChange={(next: string) => onChange?.(changed(next))}
      isDisabled={disabled}
      htmlName={name}
      hasSearch={search ?? options.length >= SEARCH_FROM}
      containerClassName={outer}
      controlClassName={`pms-input ${frame}`}
    />
  );
}

/** Multi-line text input. */
export function TextArea({
  className = '',
  value,
  onChange,
  disabled,
  readOnly,
  autoFocus,
  name,
  maxLength,
  'aria-label': ariaLabel,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  const field = useFieldProps(ariaLabel, rest.id ? '' : rest.placeholder);
  const { outer, frame } = splitClasses(className);
  return (
    <AstryxTextArea
      {...(rest as Record<string, unknown>)}
      {...field}
      value={asText(value)}
      onChange={(_next, event) => onChange?.(event)}
      isDisabled={disabled}
      isReadOnly={readOnly}
      hasAutoFocus={autoFocus}
      htmlName={name}
      htmlMaxLength={maxLength}
      containerClassName={outer}
      /* The text box inside has its own side padding, so the frame adds none. */
      controlClassName={`pms-input !px-0 ${frame}`}
    />
  );
}

/** Icon-only action, as tall as every other control. Its `title` shows as a tooltip. */
export function IconButton({
  variant = 'ghost',
  className = '',
  children,
  title,
  disabled,
  ...rest
}: ButtonProps & { variant?: ButtonVariant | 'plain' }) {
  /* 'plain' is a borderless icon control (sidebar and toolbar icons). */
  const base = variant === 'plain' ? 'pms-bare !inline-flex !rounded-control' : BUTTON_VARIANT[variant];
  return (
    <AstryxIconButton
      {...rest}
      label={rest['aria-label'] ?? title ?? ''}
      variant={variant === 'plain' ? 'ghost' : ASTRYX_VARIANT(variant)}
      isDisabled={disabled}
      tooltip={title}
      icon={children}
      className={`${base} shrink-0 items-center justify-center !p-0 h-(--btn-h) w-(--btn-h) ${className}`}
    />
  );
}

/** Checkbox. Pass `label` to get the words beside it, and `description` for a line under them. */
export function Checkbox({
  label,
  description,
  className = '',
  checked = false,
  onChange,
  disabled,
  readOnly,
  name,
  'aria-label': ariaLabel,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { label?: string; description?: string }) {
  return (
    <CheckboxInput
      {...(rest as Record<string, unknown>)}
      label={label ?? ariaLabel ?? ''}
      description={description}
      isLabelHidden={label === undefined}
      value={checked}
      onChange={(_checked, event) => onChange?.(event)}
      isDisabled={disabled}
      isReadOnly={readOnly}
      htmlName={name}
      size="sm"
      className={className}
    />
  );
}

/** Full-width row button for dropdown items, menu rows and list rows. The caller adds colour and hover classes. */
export function ListItem({ className = '', ...rest }: ButtonProps) {
  return (
    <Button
      variant="bare"
      className={`!flex w-full items-center gap-2 !rounded-control !px-2 !py-1 !min-h-(--control-h) text-left !text-body !font-medium ${className}`}
      {...rest}
    />
  );
}

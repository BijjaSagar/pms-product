import { createContext, use } from 'react';

/** What a `Field` tells the control inside it. */
interface FieldInfo {
  label: string;
  /** The control draws the label itself. False when the Field holds more than one control and draws it. */
  drawsLabel: boolean;
  required?: boolean;
  error?: string;
  /** Id of the hint under the control. */
  hintId?: string;
}

export const FieldContext = createContext<FieldInfo | null>(null);

/** The label, error and hint every Astryx input takes, read from the Field around it or from its own aria-label. */
export function useFieldProps(ariaLabel?: string, fallback = '') {
  const field = use(FieldContext);
  const drawn = field?.drawsLabel ?? false;
  return {
    label: drawn && field ? field.label : ariaLabel ?? field?.label ?? fallback,
    isLabelHidden: !drawn,
    isRequired: drawn && field?.required,
    status: drawn && field?.error ? { type: 'error' as const, message: field.error } : undefined,
    statusVariant: 'detached' as const,
    'aria-describedby': field?.hintId,
  };
}

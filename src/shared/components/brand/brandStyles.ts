import { fieldClass } from '../ui/formStyles';

/**
 * The look of the pre-workspace screens (sign in, choose a property, property
 * setup and overview): Manrope throughout, soft cream
 * surfaces and the theme's primary colour for accents. Colours come from theme
 * tokens, so these follow the active theme.
 */
export const HEADING = "font-sans";
export const BODY = "font-sans";

export const EYEBROW = 'text-label font-medium text-ink-secondary';
export const LABEL = 'text-[12px] font-medium text-ink-secondary';

/** Text fields in the setup forms: the same size as the New Reservation fields. Phones use 16px so iOS does not zoom the page on focus. */
export const FIELD = `${fieldClass} max-md:text-[16px]`;
/** A field that failed validation. */
export const FIELD_INVALID = `${FIELD} !border-danger-text`;

export const CARD = 'rounded-card border border-hairline bg-surface';

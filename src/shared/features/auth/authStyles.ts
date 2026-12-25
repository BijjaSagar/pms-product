import { fieldClass } from '../../components/ui/formStyles';

/** The shared field, a little taller than the app's 32px so the sign-in and register forms feel roomier. */
export const SIGN_IN_FIELD = `${fieldClass} !min-h-8 max-md:text-title md:!min-h-8`;

/** The submit button: as tall as the fields, with the same small corner radius as them (the shared Button is fully rounded). */
export const SIGN_IN_BUTTON =
  'mt-1 inline-flex min-h-(--control-h) w-full cursor-pointer items-center justify-center gap-2 rounded-control bg-primary px-3 text-body font-semibold text-primary-foreground transition-colors hover:bg-primary-hover active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60';

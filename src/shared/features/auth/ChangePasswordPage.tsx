import { useState, type FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { EYEBROW, HEADING } from '../../components/brand/brandStyles';
import { displayError } from '../../services/errors';
import { toast } from '../../utils/toast';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { SIGN_IN_BUTTON } from './authStyles';
import { MIN_PASSWORD, newPasswordProblem } from '../../utils/passwordRules';
import { Button } from '../../components/ui/primitives';

/**
 * Shown instead of the app while the account still has the password a super admin set for it. The data layer
 * refuses everything else until it is replaced, so there is nothing else to show.
 */
export function ChangePasswordPage() {
  const { me, changePassword, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = newPasswordProblem(current, next, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await changePassword(current, next);
      toast('Password changed', { detail: 'Your new password is in use.', tone: 'success' });
    } catch (cause) {
      setError(displayError(cause));
      setSubmitting(false);
    }
  };

  const clearOnEdit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError(null);
  };

  return (
    <AuthLayout sectionLabel="Set a new password">
      <header>
        <p className={`${EYEBROW} [@media(max-height:560px)]:hidden`}>One last step</p>
        <h1 className={`mt-2 text-disp1 font-semibold leading-tight text-ink [@media(max-height:560px)]:mt-0 ${HEADING}`}>
          Choose your password
        </h1>
        <p className="mt-1 text-body text-ink-secondary sm:mt-2 sm:text-title [@media(max-height:560px)]:hidden">
          {me?.user.email ? `${me.user.email} is signed in with a temporary password. ` : ''}Set your own to continue.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="mt-2 flex flex-col gap-2 sm:mt-4 sm:gap-2 lg:[@media(max-height:600px)]:mt-2 lg:[@media(max-height:600px)]:gap-2">
        <PasswordField
          id="change-current"
          label="Temporary password"
          value={current}
          onChange={clearOnEdit(setCurrent)}
          autoComplete="current-password"
          placeholder="The password you were given"
        />
        <PasswordField
          id="change-new"
          label="New password"
          value={next}
          onChange={clearOnEdit(setNext)}
          autoComplete="new-password"
          placeholder={`At least ${MIN_PASSWORD} characters`}
        />
        <PasswordField
          id="change-confirm"
          label="Confirm new password"
          value={confirm}
          onChange={clearOnEdit(setConfirm)}
          autoComplete="new-password"
          placeholder="Type it again"
        />

        {error && (
          <div role="alert" className="pms-notice pms-notice-danger flex items-start gap-2 font-medium">
            <Lucide.AlertCircle size={16} className="mt-px flex-none" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Button variant="bare" type="submit" disabled={submitting} className={SIGN_IN_BUTTON}>
          <span>{submitting ? 'Saving…' : 'Save and continue'}</span>
          <Lucide.ArrowRight size={16} />
        </Button>
      </form>

      <p className="mt-2 text-center text-body text-ink-secondary">
        Not you?{' '}
        <Button variant="bare" onClick={() => void logout()} className="cursor-pointer font-medium text-primary hover:underline">
          Sign out
        </Button>
      </p>
    </AuthLayout>
  );
}

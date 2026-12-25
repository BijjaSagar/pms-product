import { useState, type FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { displayError } from '../../services/errors';
import { CAN_RESET_BY_EMAIL, authApi } from '../../services/authApi';
import { toast } from '../../utils/toast';
import { HEADING, LABEL } from '../../components/brand/brandStyles';
import { AuthLayout } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { SIGN_IN_BUTTON, SIGN_IN_FIELD } from './authStyles';
import { MIN_PASSWORD, resetPasswordProblem } from '../../utils/passwordRules';
import { Button, TextField } from '../../components/ui/primitives';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ErrorNote({ message }: { message: string }) {
  return (
    <div role="alert" className="pms-notice pms-notice-danger flex items-start gap-2 font-medium">
      <Lucide.AlertCircle size={16} className="mt-px flex-none" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/** Who can set a temporary password for whom. */
const WHO_HELPS = [
  ['Hotel staff', 'Your property admin'],
  ['Owners', 'A colleague, or your Relationship Manager'],
  ['Relationship Managers', 'The platform team'],
] as const;

/**
 * Forgot password in two steps on one page: ask for a code by email, then enter the code with a new
 * password. Signing in with the new password follows on the sign-in page.
 */
export function ForgotPasswordPage({ onSignIn }: { onSignIn: () => void }) {
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [delivery, setDelivery] = useState<'email' | 'none'>('email');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const normalisedEmail = email.trim().toLowerCase();

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!EMAIL.test(normalisedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await authApi.forgotPassword(normalisedEmail);
      setDelivery(result.delivery);
      setStep('reset');
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e: FormEvent) => {
    e.preventDefault();
    const problem = resetPasswordProblem(otp, password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await authApi.resetPassword(normalisedEmail, otp.trim(), password);
      toast('Password changed', { detail: 'Sign in with your new password.', tone: 'success' });
      onSignIn();
    } catch (cause) {
      setError(displayError(cause));
      setBusy(false);
    }
  };

  if (!CAN_RESET_BY_EMAIL) {
    return (
      <AuthLayout sectionLabel="Reset your password">
        <h1 className={`text-disp1 font-semibold leading-tight text-ink ${HEADING}`}>Forgot password?</h1>
        <p className="mt-1 text-body text-ink-secondary sm:mt-2 sm:text-title">
          Someone who manages your account can give you a temporary password
        </p>
        <dl className="mt-4 divide-y divide-hairline border-y border-hairline text-body sm:mt-6">
          {WHO_HELPS.map(([you, them]) => (
            <div key={you} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-3">
              <dt className="text-ink-secondary">{you}</dt>
              <dd className="font-medium text-ink">{them}</dd>
            </div>
          ))}
        </dl>
        <Button variant="bare" onClick={onSignIn} className={`${SIGN_IN_BUTTON} !mt-6`}>Back to sign in</Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout sectionLabel="Reset your password">
      <header>
        <h1 className={`text-disp1 font-semibold leading-tight text-ink [@media(max-height:560px)]:mt-0 ${HEADING}`}>
          {step === 'email' ? 'Forgot password?' : 'Set a new password'}
        </h1>
        <p className="mt-1 text-body text-ink-secondary sm:mt-2 sm:text-title [@media(max-height:560px)]:hidden">
          {step === 'email' ? 'Enter your email and we will send you a 6-digit code.' : `Enter the 6-digit code for ${normalisedEmail}.`}
        </p>
      </header>

      {step === 'email' ? (
        <form onSubmit={(e) => void sendCode(e)} noValidate className="mt-4 flex flex-col gap-3 sm:mt-6 sm:gap-4">
          <label className="flex flex-col gap-1" htmlFor="forgot-email">
            <span className={LABEL}>Email address</span>
            <TextField
              id="forgot-email"
              type="email"
              autoComplete="username"
              autoFocus
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="you@example.com"
              className={SIGN_IN_FIELD}
            />
          </label>
          {error && <ErrorNote message={error} />}
          <Button variant="bare" type="submit" disabled={busy} className={SIGN_IN_BUTTON}>
            {busy ? (
              <>
                <Lucide.Loader2 size={16} className="animate-spin" />
                <span>Sending…</span>
              </>
            ) : (
              <>
                <span>Send code</span>
                <Lucide.ArrowRight size={16} />
              </>
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={(e) => void resetPassword(e)} noValidate className="mt-4 flex flex-col gap-3 sm:mt-6 sm:gap-4">
          <div role="status" className="pms-panel pms-panel-sunken flex items-start gap-2 text-label font-medium text-ink-secondary">
            <Lucide.Mail size={16} className="mt-px flex-none" aria-hidden="true" />
            <span>
              {delivery === 'email'
                ? 'We have sent a code to your email. It is valid for 10 minutes.'
                : "Email delivery is not set up yet, so no email was sent. Use today's date as the code, written DDMMYY."}
            </span>
          </div>

          <label className="flex flex-col gap-1" htmlFor="forgot-otp">
            <span className={LABEL}>6-digit code</span>
            <TextField
              id="forgot-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, ''));
                setError(null);
              }}
              placeholder="000000"
              className={`${SIGN_IN_FIELD} tnum `}
            />
          </label>

          <PasswordField
            id="forgot-new-password"
            label="New password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setError(null);
            }}
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD} characters`}
          />
          <PasswordField
            id="forgot-confirm-password"
            label="Confirm new password"
            value={confirm}
            onChange={(value) => {
              setConfirm(value);
              setError(null);
            }}
            autoComplete="new-password"
            placeholder="Repeat the new password"
          />

          {error && <ErrorNote message={error} />}

          <Button variant="bare" type="submit" disabled={busy} className={SIGN_IN_BUTTON}>
            {busy ? (
              <>
                <Lucide.Loader2 size={16} className="animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <span>Reset password</span>
                <Lucide.Check size={16} />
              </>
            )}
          </Button>
          <Button variant="bare"
            disabled={busy}
            onClick={() => {
              setStep('email');
              setOtp('');
              setError(null);
            }}
            className="cursor-pointer text-center text-label font-medium text-primary hover:underline disabled:opacity-60"
          >
            Use a different email or send the code again
          </Button>
        </form>
      )}

      <p className="mt-2 text-center text-body text-ink-secondary">
        Remembered it?{' '}
        <Button variant="bare" onClick={onSignIn} className="cursor-pointer font-medium text-primary hover:underline">
          Back to sign in
        </Button>
      </p>
    </AuthLayout>
  );
}

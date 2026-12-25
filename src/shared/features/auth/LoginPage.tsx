import { useState, type FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { useAuth } from './AuthContext';
import { displayError } from '../../services/errors';
import { toast } from '../../utils/toast';
import { AuthLayout } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { SIGN_IN_BUTTON, SIGN_IN_FIELD } from './authStyles';
import { Modal } from '../../components/ui/overlays';
import { Button, TextField } from '../../components/ui/primitives';
import { HEADING, LABEL } from '../../components/brand/brandStyles';

/**
 * The one sign-in for everyone: hotel staff and platform administrators use the same page, and the
 * account decides where they land (the property, or the platform console). New people go to Create account.
 */
export function LoginPage({ onForgotPassword, onRegister }: { onForgotPassword: () => void; onRegister: () => void }) {
  const { login, sessionNotice, signOutMessage, dismissSignOutMessage } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
      toast('Signed in successfully', { detail: 'Welcome to your PMS workspace.', tone: 'success' });
    } catch (cause) {
      // Inline, so the reason stays next to the fields instead of vanishing with a toast.
      setError(displayError(cause));
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout sectionLabel="Sign in">
      <header>
        <h1 className={`mt-2 text-disp1 font-semibold leading-tight text-ink [@media(max-height:560px)]:mt-0 ${HEADING}`}>
          Sign in
        </h1>
        <p className="mt-1 text-body text-ink-secondary sm:mt-2 sm:text-title [@media(max-height:560px)]:hidden">Sign in to continue to Hotel PMX.</p>
      </header>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:mt-6 sm:gap-4 lg:[@media(max-height:600px)]:mt-2 lg:[@media(max-height:600px)]:gap-2">
        <label className="flex flex-col gap-1" htmlFor="login-email">
          <span className={LABEL}>Email address</span>
          <TextField
            id="login-email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="you@example.com"
            className={SIGN_IN_FIELD}
          />
        </label>

        <PasswordField
          id="login-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setError(null);
          }}
          autoComplete="current-password"
          placeholder="Enter your password"
        />
        <Button variant="bare" onClick={onForgotPassword} className="-mt-2 cursor-pointer self-end sm:-mt-3 text-label font-medium text-primary hover:underline">
          Forgot password?
        </Button>

        {sessionNotice && !error && (
          <div role="status" className="pms-panel pms-panel-sunken flex items-start gap-2 text-label font-medium text-ink-secondary">
            <Lucide.Info size={16} className="mt-px flex-none" aria-hidden="true" />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div role="alert" className="pms-notice pms-notice-danger flex items-start gap-2 font-medium">
            <Lucide.AlertCircle size={16} className="mt-px flex-none" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Button variant="bare" type="submit" disabled={isSubmitting} className={SIGN_IN_BUTTON}>
          {isSubmitting ? (
            <>
              <Lucide.Loader2 size={16} className="animate-spin" />
              <span>Signing in…</span>
            </>
          ) : (
            <>
              <span>Continue</span>
              <Lucide.ArrowRight size={16} />
            </>
          )}
        </Button>
      </form>

      <Modal
        open={signOutMessage !== null}
        onClose={dismissSignOutMessage}
        title={signOutMessage?.title ?? ''}
        footer={
          <Button variant="primary" onClick={dismissSignOutMessage}>
            OK, sign in
          </Button>
        }
      >
        <div className="flex items-start gap-2 py-2">
          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-success-bg text-success-text" aria-hidden="true">
            <Lucide.CheckCircle2 size={16} />
          </span>
          <p className="text-body text-ink-secondary">{signOutMessage?.detail}</p>
        </div>
      </Modal>

      <p className="mt-2 text-center text-body text-ink-secondary">
        New to Hotel PMX?{' '}
        <Button variant="bare" onClick={onRegister} className="cursor-pointer font-medium text-primary hover:underline">
          Create an account
        </Button>
      </p>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { useAuth } from './AuthContext';
import { displayError } from '../../services/errors';
import { toast } from '../../utils/toast';
import { AuthLayout } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { SIGN_IN_BUTTON, SIGN_IN_FIELD } from './authStyles';
import { EYEBROW, HEADING, LABEL } from '../../components/brand/brandStyles';
import { MIN_PASSWORD, registrationProblem } from '../../utils/passwordRules';
import { Button, TextField } from '../../components/ui/primitives';

/**
 * Self sign-up. Everyone who registers here becomes an owner (the server decides the role, not this form)
 * and lands in the owner console, signed in.
 */
export function RegisterPage({ onSignIn }: { onSignIn: () => void }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = registrationProblem(name, email, password);
    if (problem) {
      setError(problem);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await register(name.trim(), email.trim().toLowerCase(), password);
      toast('Account created', { detail: 'Welcome to Hotel PMX.', tone: 'success' });
    } catch (cause) {
      setError(displayError(cause));
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout sectionLabel="Create account">
      <header>
        <p className={`${EYEBROW} [@media(max-height:560px)]:hidden`}>Get started</p>
        <h1 className={`mt-2 text-disp1 font-semibold leading-tight text-ink [@media(max-height:560px)]:mt-0 ${HEADING}`}>
          Create account
        </h1>
        <p className="mt-1 text-body text-ink-secondary sm:mt-2 sm:text-title [@media(max-height:560px)]:hidden">Set up your owner account for Hotel PMX.</p>
      </header>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-2 flex flex-col gap-2 sm:mt-4 sm:gap-2 lg:[@media(max-height:600px)]:mt-2 lg:[@media(max-height:600px)]:gap-2">
        <label className="flex flex-col gap-2" htmlFor="register-name">
          <span className={LABEL}>Name</span>
          <TextField
            id="register-name"
            autoComplete="name"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Your full name"
            className={SIGN_IN_FIELD}
          />
        </label>

        <label className="flex flex-col gap-2" htmlFor="register-email">
          <span className={LABEL}>Email address</span>
          <TextField
            id="register-email"
            type="email"
            autoComplete="username"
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
          id="register-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setError(null);
          }}
          autoComplete="new-password"
          placeholder={`At least ${MIN_PASSWORD} characters`}
        />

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
              <span>Creating account…</span>
            </>
          ) : (
            <>
              <span>Create account</span>
              <Lucide.ArrowRight size={16} />
            </>
          )}
        </Button>
      </form>

      <p className="mt-2 text-center text-body text-ink-secondary">
        Already have an account?{' '}
        <Button variant="bare" onClick={onSignIn} className="cursor-pointer font-medium text-primary hover:underline">
          Sign in
        </Button>
      </p>
    </AuthLayout>
  );
}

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
        <h1 className={`mt-3 text-[30px] font-bold leading-tight tracking-[-0.045em] text-ink sm:text-[36px] [@media(max-height:560px)]:mt-0 ${HEADING}`}>
          Create account.
        </h1>
        <p className="mt-2 text-[15px] text-ink-secondary sm:mt-3 sm:text-[16px] [@media(max-height:560px)]:hidden">Set up your owner account for Hotel PMX.</p>
      </header>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 flex flex-col gap-4 sm:mt-8 sm:gap-5 lg:[@media(max-height:600px)]:mt-4 lg:[@media(max-height:600px)]:gap-3">
        <label className="flex flex-col gap-2" htmlFor="register-name">
          <span className={LABEL}>Name</span>
          <input
            id="register-name"
            type="text"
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
          <input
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
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[13px] font-medium text-danger-text">
            <Lucide.AlertCircle size={15} className="mt-px flex-none" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" disabled={isSubmitting} className={SIGN_IN_BUTTON}>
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
        </button>
      </form>

      <p className="mt-5 text-center text-[14px] text-ink-secondary">
        Already have an account?{' '}
        <button type="button" onClick={onSignIn} className="cursor-pointer font-semibold text-primary hover:underline">
          Sign in
        </button>
      </p>
    </AuthLayout>
  );
}

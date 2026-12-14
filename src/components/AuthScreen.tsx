import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth, signInWithGoogleForGmail } from '../firebase';
import { Button, Card, Field, Input } from '../ui';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RamtiLogo } from './RamtiLogo';

export type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  initialMode: AuthMode;
  customLogoUrl: string | null;
  onBackToIntro: () => void;
  onGoogleAuthenticated?: (accessToken: string) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication servers. Check your connection.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console → Authentication → Sign-in method. Enable Email/Password provider there to activate accounts.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode,
  customLogoUrl,
  onBackToIntro,
  onGoogleAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!validateEmail(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setNotice(
          'Password recovery email sent. Check your inbox (and spam folder) for the reset link.',
        );
      } catch (err) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (displayName.trim().length < 2) {
        setError('Please enter your name or driver callsign (at least 2 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Verification email send failure should not block account entry
        }
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogleForGmail();
      onGoogleAuthenticated?.(res.accessToken);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="app-bg app-weave relative flex min-h-dvh flex-col justify-center px-4 py-6 [@media(max-height:520px)]:justify-start [@media(max-height:520px)]:py-3">
      <div className="relative z-10 mx-auto w-full max-w-md">
        <div className="mb-4">
          <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBackToIntro}>
            Back to Introduction
          </Button>
        </div>

        <Card glass className="p-6 shadow-e2">
          <div className="mb-5 flex flex-col items-center text-center">
            <RamtiLogo customLogoUrl={customLogoUrl} size="lg" />
            <h1 className="mt-3 font-display text-[1.25rem] font-semibold text-ink">
              {mode === 'login' && 'Driver Sign In'}
              {mode === 'register' && 'Create RAMTi Account'}
              {mode === 'reset' && 'Reset Password'}
            </h1>
            <p className="mt-1 text-body text-ink-2 [text-wrap:pretty]">
              {mode === 'login' && 'Access your vehicles, live OBD2 telemetry, and session history.'}
              {mode === 'register' && 'Register to sync vehicle profiles and monitoring logs securely.'}
              {mode === 'reset' && 'Receive a Firebase password recovery link via email.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3 text-body text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-md border border-ok/35 bg-ok-soft p-3 text-body text-ok"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            {mode === 'register' && (
              <Field label="Full Name / Driver Name" htmlFor="auth-name">
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                  <Input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ruben"
                    maxLength={80}
                    className="pl-10"
                    required
                  />
                </div>
              </Field>
            )}

            <Field label="Email Address" htmlFor="auth-email">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@ramti.com"
                  maxLength={254}
                  className="pl-10"
                  required
                />
              </div>
            </Field>

            {mode !== 'reset' && (
              <Field
                label="Password"
                htmlFor="auth-password"
                aside={
                  mode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="cursor-pointer text-micro normal-case tracking-normal text-accent hover:underline"
                    >
                      Forgot password?
                    </button>
                  ) : undefined
                }
              >
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                  <Input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="pl-10 pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-2 text-ink-3 hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
            )}

            {mode === 'register' && (
              <Field label="Confirm Password" htmlFor="auth-confirm">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                  <Input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="pl-10"
                    required
                  />
                </div>
              </Field>
            )}

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={loading}
              disabled={googleLoading}
              className="mt-2"
            >
              {mode === 'login' && (loading ? 'Signing In...' : 'Sign In to Cockpit')}
              {mode === 'register' && (loading ? 'Creating Account...' : 'Create Account')}
              {mode === 'reset' && (loading ? 'Sending Reset Link...' : 'Send Recovery Email')}
            </Button>
          </form>

          {mode !== 'reset' && (
            <div className="mt-4 space-y-3">
              <div className="relative flex items-center justify-center text-micro normal-case tracking-normal text-ink-3">
                <span className="h-px flex-1 bg-line" />
                <span className="px-3">or continue with Google &amp; Gmail</span>
                <span className="h-px flex-1 bg-line" />
              </div>
              <div className="flex justify-center">
                <GoogleSignInButton
                  onClick={() => void handleGoogleSignIn()}
                  loading={googleLoading}
                  className="w-full"
                />
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-line pt-4 text-center text-body text-ink-2">
            {mode === 'login' && (
              <span>
                New to RAMTi AUTOSYNC?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  Create an account
                </button>
              </span>
            )}
            {mode === 'register' && (
              <span>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  Sign in here
                </button>
              </span>
            )}
            {mode === 'reset' && (
              <span>
                Remembered your password?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  Return to login
                </button>
              </span>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

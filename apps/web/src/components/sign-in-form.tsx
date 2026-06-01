'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn, Mail, UserPlus } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Role = 'trader' | 'investor';
type Mode = 'sign-in' | 'register' | 'magic-link';

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; message: string; devLink?: string }
  | { kind: 'error'; message: string };

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [role, setRole] = useState<Role>('investor');
  const [mode, setMode] = useState<Mode>('sign-in');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status.kind === 'submitting') return;
    setStatus({ kind: 'submitting' });
    try {
      if (mode === 'register') {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, role }),
        });
        const body = (await res.json()) as { ok?: boolean; devLink?: string; error?: string };
        if (!res.ok || !body.ok) {
          setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
          return;
        }
        setStatus({
          kind: 'success',
          message: 'Check your email to verify the account and finish signing in.',
          devLink: body.devLink,
        });
        return;
      }

      if (mode === 'magic-link') {
        const res = await fetch('/api/auth/magic-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, role }),
        });
        const body = (await res.json()) as { ok?: boolean; devLink?: string; error?: string };
        if (!res.ok || !body.ok) {
          setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
          return;
        }
        setStatus({
          kind: 'success',
          message: 'Check your email for a sign-in link. The link expires in 15 minutes.',
          devLink: body.devLink,
        });
        return;
      }

      const res = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, twoFactorCode }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        redirect?: string;
        requiresTwoFactor?: boolean;
        error?: string;
      };
      if (body.requiresTwoFactor) {
        setNeedsTwoFactor(true);
        setStatus({ kind: 'idle' });
        return;
      }
      if (!res.ok || !body.ok) {
        setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
        return;
      }
      router.push(body.redirect ?? '/dashboard');
      router.refresh();
    } catch (err) {
      setStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Something went wrong.',
      });
    }
  }

  const usesPassword = mode === 'sign-in' || mode === 'register';
  const usesRole = mode === 'register' || mode === 'magic-link';

  function selectMode(next: Mode) {
    setMode(next);
    setNeedsTwoFactor(false);
    setTwoFactorCode('');
    setStatus({ kind: 'idle' });
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="mb-5 grid grid-cols-3 rounded-md border border-line bg-canvas-alt p-1 text-xs">
        <ModeButton active={mode === 'sign-in'} onClick={() => selectMode('sign-in')}>
          Sign in
        </ModeButton>
        <ModeButton active={mode === 'register'} onClick={() => selectMode('register')}>
          Create account
        </ModeButton>
        <ModeButton active={mode === 'magic-link'} onClick={() => selectMode('magic-link')}>
          Magic link
        </ModeButton>
      </div>

      {usesRole && (
        <div className="mb-3 flex items-center gap-1 text-xs">
          <RolePill active={role === 'investor'} onClick={() => setRole('investor')}>
            Investor
          </RolePill>
          <RolePill active={role === 'trader'} onClick={() => setRole('trader')}>
            Trader
          </RolePill>
        </div>
      )}

      <label className="mb-1 block text-sm font-medium" htmlFor="email">
        Email
      </label>
      <Input
        id="email"
        type="email"
        autoComplete="email"
        required
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={status.kind === 'submitting'}
      />

      {usesPassword && (
        <>
          <label className="mb-1 mt-4 block text-sm font-medium" htmlFor="password">
            Password
          </label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={status.kind === 'submitting'}
          />
        </>
      )}

      {mode === 'sign-in' && needsTwoFactor && (
        <>
          <label className="mb-1 mt-4 block text-sm font-medium" htmlFor="twoFactorCode">
            Authenticator code
          </label>
          <Input
            id="twoFactorCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            placeholder="123456"
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value)}
            disabled={status.kind === 'submitting'}
          />
        </>
      )}

      <Button
        type="submit"
        size="lg"
        className="mt-4 w-full"
        disabled={
          status.kind === 'submitting' ||
          !email ||
          (usesPassword && password.length === 0) ||
          (mode === 'sign-in' && needsTwoFactor && twoFactorCode.length === 0)
        }
      >
        {mode === 'register' ? (
          <UserPlus className="h-4 w-4" aria-hidden="true" />
        ) : mode === 'magic-link' ? (
          <Mail className="h-4 w-4" aria-hidden="true" />
        ) : (
          <LogIn className="h-4 w-4" aria-hidden="true" />
        )}
        {status.kind === 'submitting'
          ? 'Working...'
          : mode === 'register'
            ? 'Create account'
            : mode === 'magic-link'
              ? 'Email me a link'
              : needsTwoFactor
                ? 'Verify code'
                : 'Sign in'}
      </Button>

      {status.kind === 'error' && (
        <p className="mt-3 text-sm text-danger" aria-live="polite">
          {status.message}
        </p>
      )}
      {status.kind === 'success' && (
        <div className="mt-3 rounded-md border border-success/30 bg-success/5 p-3" aria-live="polite">
          <p className="text-sm text-success">{status.message}</p>
          {status.devLink && (
            <p className="mt-2 text-xs text-ink-subtle">
              Dev shortcut:{' '}
              <a
                href={status.devLink}
                className="break-all text-accent underline underline-offset-4"
              >
                open verification link
              </a>
              .
            </p>
          )}
        </div>
      )}
    </form>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'rounded px-2 py-2 text-center transition-colors ' +
        (active ? 'bg-canvas text-ink shadow-sm' : 'text-ink-subtle hover:text-ink')
      }
    >
      {children}
    </button>
  );
}

function RolePill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'border-b px-2 py-1 transition-colors ' +
        (active
          ? 'border-ink text-ink'
          : 'border-transparent text-ink-subtle hover:text-ink-muted')
      }
    >
      {children}
    </button>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Role = 'trader' | 'investor';
type Mode = 'direct' | 'magic-link';

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; message: string; devLink?: string }
  | { kind: 'error'; message: string };

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('investor');
  const [mode, setMode] = useState<Mode>('direct');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status.kind === 'submitting') return;
    setStatus({ kind: 'submitting' });
    try {
      if (mode === 'direct') {
        const res = await fetch('/api/auth/sign-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, role }),
        });
        const body = (await res.json()) as { ok?: boolean; redirect?: string; error?: string };
        if (!res.ok || !body.ok) {
          setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
          return;
        }
        router.push(body.redirect ?? '/dashboard');
        router.refresh();
      } else {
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
          message:
            'Check your email for a sign-in link. The link expires in 15 minutes and works once.',
          devLink: body.devLink,
        });
      }
    } catch (err) {
      setStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Something went wrong.',
      });
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="flex items-center gap-1 mb-3 text-xs">
        <RolePill active={role === 'investor'} onClick={() => setRole('investor')}>
          I&apos;m an investor
        </RolePill>
        <RolePill active={role === 'trader'} onClick={() => setRole('trader')}>
          I&apos;m a trader
        </RolePill>
      </div>
      <label className="text-sm font-medium block mb-1" htmlFor="email">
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
      <Button
        type="submit"
        size="lg"
        className="w-full mt-4"
        disabled={status.kind === 'submitting' || !email}
      >
        {status.kind === 'submitting'
          ? mode === 'magic-link'
            ? 'Sending link…'
            : 'Signing in…'
          : mode === 'magic-link'
            ? 'Email me a sign-in link'
            : 'Continue'}
      </Button>
      <div className="mt-3 text-xs text-ink-subtle flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'direct' ? 'magic-link' : 'direct'))}
          className="text-ink-muted hover:text-ink underline underline-offset-4 decoration-line"
        >
          {mode === 'direct'
            ? 'Prefer a magic link instead?'
            : 'Use direct sign-in (pre-launch only)'}
        </button>
      </div>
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
                className="text-accent underline underline-offset-4 break-all"
              >
                click the link
              </a>
              .
            </p>
          )}
        </div>
      )}
    </form>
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
        'px-2 py-1 -mb-px border-b transition-colors ' +
        (active
          ? 'border-ink text-ink'
          : 'border-transparent text-ink-subtle hover:text-ink-muted')
      }
    >
      {children}
    </button>
  );
}

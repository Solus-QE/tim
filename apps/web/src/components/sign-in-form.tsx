'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Role = 'trader' | 'investor';

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'error'; message: string };

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('investor');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status.kind === 'submitting') return;
    setStatus({ kind: 'submitting' });
    try {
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
        {status.kind === 'submitting' ? 'Signing in…' : 'Continue'}
      </Button>
      {status.kind === 'error' && (
        <p className="mt-3 text-sm text-danger" aria-live="polite">
          {status.message}
        </p>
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
        'px-3 py-1 rounded-full border transition-colors ' +
        (active
          ? 'border-accent bg-accent text-accent-fg'
          : 'border-ink/15 text-ink-muted hover:bg-canvas-alt')
      }
    >
      {children}
    </button>
  );
}

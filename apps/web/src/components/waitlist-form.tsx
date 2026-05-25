'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Persona = 'trader' | 'investor' | 'both';

type Props = {
  /** Pre-fill the persona; the user can still change it. */
  defaultPersona?: Persona;
  /** Marketing source tag stored on the subscription. */
  source?: string;
  /** Tweak the call to action copy per surface. */
  ctaLabel?: string;
};

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string };

export function WaitlistForm({ defaultPersona = 'investor', source = 'hero', ctaLabel = 'Join the waitlist' }: Props) {
  const [persona, setPersona] = useState<Persona>(defaultPersona);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status.kind === 'submitting') return;
    setStatus({ kind: 'submitting' });
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, persona, source }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
        return;
      }
      setStatus({
        kind: 'success',
        message:
          persona === 'trader'
            ? "You're on the trader waitlist. We'll be in touch about onboarding."
            : "You're on the investor waitlist. We'll notify you when verified traders go live.",
      });
      setEmail('');
    } catch (err) {
      setStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Something went wrong.',
      });
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full" noValidate>
      <div className="flex items-center gap-1 mb-3 text-xs">
        <PersonaPill active={persona === 'investor'} onClick={() => setPersona('investor')}>
          I&apos;m an investor
        </PersonaPill>
        <PersonaPill active={persona === 'trader'} onClick={() => setPersona('trader')}>
          I&apos;m a trader
        </PersonaPill>
        <PersonaPill active={persona === 'both'} onClick={() => setPersona('both')}>
          Both
        </PersonaPill>
      </div>
      <div className="flex gap-2">
        <Input
          type="email"
          required
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={status.kind === 'submitting'}
          className="flex-1"
        />
        <Button type="submit" disabled={status.kind === 'submitting' || !email}>
          {status.kind === 'submitting' ? '…' : ctaLabel}
        </Button>
      </div>
      <p
        className={
          'mt-2 text-xs ' +
          (status.kind === 'error'
            ? 'text-danger'
            : status.kind === 'success'
              ? 'text-success'
              : 'text-ink-subtle')
        }
        aria-live="polite"
      >
        {status.kind === 'success' && status.message}
        {status.kind === 'error' && status.message}
        {status.kind === 'idle' &&
          'No spam. We only email when there is a material update or when traders go live.'}
        {status.kind === 'submitting' && 'Submitting…'}
      </p>
    </form>
  );
}

function PersonaPill({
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

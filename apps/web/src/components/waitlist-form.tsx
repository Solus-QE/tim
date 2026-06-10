'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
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
  const emailId = useId();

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
      <div
        role="group"
        aria-label="I am a"
        className="mb-3 flex items-center gap-5 text-xs"
      >
        <PersonaToggle active={persona === 'investor'} onClick={() => setPersona('investor')}>
          I&apos;m an investor
        </PersonaToggle>
        <PersonaToggle active={persona === 'trader'} onClick={() => setPersona('trader')}>
          I&apos;m a trader
        </PersonaToggle>
        <PersonaToggle active={persona === 'both'} onClick={() => setPersona('both')}>
          Both
        </PersonaToggle>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={emailId} className="sr-only">
          Email address
        </label>
        <Input
          type="email"
          required
          id={emailId}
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
        {status.kind === 'error' && <span role="alert">{status.message}</span>}
        {status.kind === 'idle' &&
          'No spam. We only email when there is a material update or when traders go live.'}
        {status.kind === 'submitting' && 'Submitting…'}
      </p>
      <p className="mt-1.5 text-xs text-ink-subtle">
        We use your email only as described in our{' '}
        <Link href="/legal/privacy" className="underline underline-offset-4 hover:text-ink">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}

function PersonaToggle({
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
      aria-pressed={active}
      className={
        'border-b-2 pb-1 font-medium transition-colors ' +
        (active
          ? 'border-ink text-ink'
          : 'border-transparent text-ink-subtle hover:text-ink-muted')
      }
    >
      {children}
    </button>
  );
}

'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { CONTACT_MESSAGE_MAX, type ContactTopic } from '@/lib/contact';
import { cn } from '@/lib/utils';

type Persona = 'trader' | 'investor' | 'both';

const TOPIC_OPTIONS: { value: ContactTopic; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'privacy', label: 'Privacy' },
  { value: 'legal', label: 'Legal' },
  { value: 'accessibility', label: 'Accessibility' },
  { value: 'regulatory', label: 'Regulatory' },
];

type Props = {
  /** Pre-fill the persona; the user can still change it. */
  defaultPersona?: Persona;
  /** Marketing source tag stored on the subscription. */
  source?: string;
  /** Tweak the call to action copy per surface. */
  ctaLabel?: string;
  /**
   * How the optional message fields render. 'expandable' (landing) keeps the
   * form compact behind an "Add a message" toggle; 'always' (/contact) shows
   * the topic select and textarea up front.
   */
  messageMode?: 'expandable' | 'always';
  /** Pre-select the message topic (e.g. /contact?topic=privacy). */
  defaultTopic?: ContactTopic;
  /**
   * Register. 'brand' (default) keeps soft rounded fields for the product
   * surfaces; 'mono' uses the landing's sharp-cornered monopo register. Colour
   * is token-driven either way, so the form adapts to whatever surface scopes
   * it (the landing inset is `.light` + achromatic, the /contact card is dark).
   */
  tone?: 'brand' | 'mono';
};

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string };

export function WaitlistForm({
  defaultPersona = 'investor',
  source = 'hero',
  ctaLabel = 'Join the waitlist',
  messageMode = 'expandable',
  defaultTopic = 'general',
  tone = 'brand',
}: Props) {
  // `tone` controls only the register's corner radius now: the monopo landing
  // wants sharp corners, the rounded product surfaces (e.g. /contact) a soft
  // radius. All colour is token-driven, so the form renders correctly on
  // whatever surface scopes it — the landing inset is `.light`, the contact
  // card inherits the app's dark theme — with no hardcoded light/dark values.
  const radius = tone === 'mono' ? 'rounded-none' : 'rounded-xl';
  // Topic select + message textarea share one field surface: a hairline-defined
  // well tinted to the surface, light ink text, an accent focus ring.
  const fieldClass = cn(
    'w-full border border-line-strong bg-canvas-alt px-3.5 py-2.5 text-sm text-ink',
    'placeholder:text-ink-subtle outline-none transition-colors',
    'focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30',
    radius,
  );
  const [persona, setPersona] = useState<Persona>(defaultPersona);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [topic, setTopic] = useState<ContactTopic>(defaultTopic);
  const [message, setMessage] = useState('');
  const [messageOpen, setMessageOpen] = useState(messageMode === 'always');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const emailId = useId();
  const emailErrorId = useId();
  const topicId = useId();
  const messageId = useId();

  const showMessageFields = messageMode === 'always' || messageOpen;
  // Instant, client-side format feedback so a malformed address never has to
  // round-trip to the server just to be told it is malformed.
  const emailFormatValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const showEmailError = emailTouched && email.trim().length > 0 && !emailFormatValid;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status.kind === 'submitting') return;
    if (!emailFormatValid) {
      setEmailTouched(true);
      return;
    }
    setStatus({ kind: 'submitting' });
    const trimmedMessage = message.trim();
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          persona,
          source,
          ...(trimmedMessage ? { topic, message: trimmedMessage } : {}),
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setStatus({ kind: 'error', message: body.error ?? `Request failed (${res.status})` });
        return;
      }
      setStatus({
        kind: 'success',
        message: trimmedMessage
          ? "You're on the waitlist and your message was received. We reply by email."
          : persona === 'trader'
            ? "You're on the trader waitlist. We'll be in touch about onboarding."
            : "You're on the investor waitlist. We'll notify you when verified traders go live.",
      });
      setEmail('');
      setMessage('');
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
          onBlur={() => setEmailTouched(true)}
          disabled={status.kind === 'submitting'}
          aria-invalid={showEmailError || undefined}
          aria-describedby={showEmailError ? emailErrorId : undefined}
          className={cn(
            'flex-1 bg-canvas-alt',
            radius,
            showEmailError &&
              'border-danger focus-visible:border-danger focus-visible:ring-danger/30',
          )}
        />
        <Button type="submit" disabled={status.kind === 'submitting' || !email}>
          {status.kind === 'submitting' ? (
            <span className="inline-flex items-center gap-2">
              <Spinner />
              Submitting
            </span>
          ) : (
            ctaLabel
          )}
        </Button>
      </div>
      {showEmailError && (
        <p id={emailErrorId} role="alert" className="mt-2 text-xs text-danger">
          Enter a valid email address, like you@example.com.
        </p>
      )}
      {messageMode === 'expandable' && !messageOpen && (
        <button
          type="button"
          onClick={() => setMessageOpen(true)}
          aria-expanded={false}
          className="mt-2 text-xs font-medium text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          Add a message (optional)
        </button>
      )}
      {showMessageFields && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={topicId}
              className="text-xs uppercase tracking-wider text-ink-subtle"
            >
              Topic
            </label>
            <select
              id={topicId}
              name="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value as ContactTopic)}
              disabled={status.kind === 'submitting'}
              className={`${fieldClass} sm:max-w-xs`}
            >
              {TOPIC_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor={messageId}
              className="text-xs uppercase tracking-wider text-ink-subtle"
            >
              Message (optional)
            </label>
            <textarea
              id={messageId}
              name="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={CONTACT_MESSAGE_MAX}
              disabled={status.kind === 'submitting'}
              placeholder="Questions, privacy or accessibility requests, anything else."
              className={`flex min-h-[6rem] ${fieldClass}`}
            />
          </div>
        </div>
      )}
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

/** Small inline loading spinner for the submit button. Inherits the button's
 *  text color via currentColor; freezes (rather than spins) under reduced
 *  motion via the global animation-duration collapse. */
function Spinner() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

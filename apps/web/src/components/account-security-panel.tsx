'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string };

type SetupState = {
  secret: string;
  otpauthUrl: string;
};

export function AccountSecurityPanel({
  initialHasPassword,
  emailVerified,
  initialTwoFactorEnabled,
}: {
  initialHasPassword: boolean;
  emailVerified: boolean;
  initialTwoFactorEnabled: boolean;
}) {
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState(initialHasPassword);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(initialTwoFactorEnabled);
  const [passwordStatus, setPasswordStatus] = useState<Status>({ kind: 'idle' });
  const [twoFactorStatus, setTwoFactorStatus] = useState<Status>({ kind: 'idle' });
  const [setup, setSetup] = useState<SetupState | null>(null);
  const [copied, setCopied] = useState(false);

  async function updatePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (passwordStatus.kind === 'submitting') return;
    const form = new FormData(e.currentTarget);
    const currentPassword = String(form.get('currentPassword') ?? '');
    const newPassword = String(form.get('newPassword') ?? '');
    const confirmPassword = String(form.get('confirmPassword') ?? '');
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ kind: 'error', message: 'New passwords do not match.' });
      return;
    }
    setPasswordStatus({ kind: 'submitting' });
    const res = await fetch('/api/account/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: hasPassword ? currentPassword : undefined,
        newPassword,
      }),
    });
    const body = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !body.ok) {
      setPasswordStatus({
        kind: 'error',
        message: body.error ?? `Request failed (${res.status})`,
      });
      return;
    }
    e.currentTarget.reset();
    setHasPassword(true);
    setPasswordStatus({ kind: 'success', message: 'Password updated.' });
    router.refresh();
  }

  async function startTwoFactorSetup() {
    if (twoFactorStatus.kind === 'submitting') return;
    setTwoFactorStatus({ kind: 'submitting' });
    const res = await fetch('/api/account/2fa/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = (await res.json()) as {
      ok?: boolean;
      secret?: string;
      otpauthUrl?: string;
      error?: string;
    };
    if (!res.ok || !body.ok || !body.secret || !body.otpauthUrl) {
      setTwoFactorStatus({
        kind: 'error',
        message: body.error ?? `Request failed (${res.status})`,
      });
      return;
    }
    setSetup({ secret: body.secret, otpauthUrl: body.otpauthUrl });
    setTwoFactorStatus({
      kind: 'success',
      message: 'Authenticator setup started.',
    });
  }

  async function confirmTwoFactor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (twoFactorStatus.kind === 'submitting') return;
    const form = new FormData(e.currentTarget);
    setTwoFactorStatus({ kind: 'submitting' });
    const res = await fetch('/api/account/2fa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: String(form.get('code') ?? '') }),
    });
    const body = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !body.ok) {
      setTwoFactorStatus({
        kind: 'error',
        message: body.error ?? `Request failed (${res.status})`,
      });
      return;
    }
    e.currentTarget.reset();
    setSetup(null);
    setTwoFactorEnabled(true);
    setTwoFactorStatus({ kind: 'success', message: 'Two-factor authentication enabled.' });
    router.refresh();
  }

  async function disableTwoFactor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (twoFactorStatus.kind === 'submitting') return;
    const form = new FormData(e.currentTarget);
    setTwoFactorStatus({ kind: 'submitting' });
    const res = await fetch('/api/account/2fa/disable', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: String(form.get('password') ?? ''),
        code: String(form.get('code') ?? ''),
      }),
    });
    const body = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !body.ok) {
      setTwoFactorStatus({
        kind: 'error',
        message: body.error ?? `Request failed (${res.status})`,
      });
      return;
    }
    e.currentTarget.reset();
    setTwoFactorEnabled(false);
    setSetup(null);
    setTwoFactorStatus({ kind: 'success', message: 'Two-factor authentication disabled.' });
    router.refresh();
  }

  async function copySecret() {
    if (!setup) return;
    await navigator.clipboard.writeText(setup.secret.replace(/\s+/g, ''));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Password
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {hasPassword
                ? 'Use your password for normal sign-in.'
                : 'Set a password after verifying your email.'}
            </p>
          </div>
          <StatusPill ok={hasPassword}>{hasPassword ? 'Set' : 'Not set'}</StatusPill>
        </div>

        <form onSubmit={updatePassword} className="mt-5 space-y-3">
          {hasPassword && (
            <Field label="Current password" name="currentPassword" autoComplete="current-password" />
          )}
          <Field label="New password" name="newPassword" autoComplete="new-password" />
          <Field label="Confirm new password" name="confirmPassword" autoComplete="new-password" />
          <Button
            type="submit"
            size="sm"
            disabled={!emailVerified || passwordStatus.kind === 'submitting'}
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {hasPassword ? 'Update password' : 'Set password'}
          </Button>
          {!emailVerified && (
            <p className="text-xs text-danger">
              Verify your email with a magic link before setting a password.
            </p>
          )}
          <StatusLine status={passwordStatus} />
        </form>
      </section>

      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Two-factor authentication
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Require an authenticator-app code after the password check.
            </p>
          </div>
          <StatusPill ok={twoFactorEnabled}>
            {twoFactorEnabled ? 'Enabled' : 'Off'}
          </StatusPill>
        </div>

        {!twoFactorEnabled && !setup && (
          <div className="mt-5">
            <Button
              type="button"
              size="sm"
              onClick={startTwoFactorSetup}
              disabled={!hasPassword || twoFactorStatus.kind === 'submitting'}
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              Set up authenticator
            </Button>
            {!hasPassword && (
              <p className="mt-3 text-xs text-danger">
                Set a password before enabling two-factor authentication.
              </p>
            )}
          </div>
        )}

        {!twoFactorEnabled && setup && (
          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-ink-subtle">Setup key</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="block flex-1 rounded border border-line bg-canvas-alt px-3 py-2 text-sm nums">
                  {setup.secret}
                </code>
                <Button type="button" size="icon" variant="outline" onClick={copySecret} title="Copy setup key">
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
              <a
                href={setup.otpauthUrl}
                className="mt-2 inline-block text-xs text-accent underline underline-offset-4"
              >
                Open authenticator URI
              </a>
            </div>
            <form onSubmit={confirmTwoFactor} className="space-y-3">
              <label className="block text-sm font-medium" htmlFor="totp-code">
                Six-digit code
              </label>
              <Input
                id="totp-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                placeholder="123456"
              />
              <Button type="submit" size="sm" disabled={twoFactorStatus.kind === 'submitting'}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Enable 2FA
              </Button>
            </form>
          </div>
        )}

        {twoFactorEnabled && (
          <form onSubmit={disableTwoFactor} className="mt-5 space-y-3">
            {hasPassword && (
              <Field label="Password" name="password" autoComplete="current-password" />
            )}
            <label className="block text-sm font-medium" htmlFor="disable-2fa-code">
              Six-digit code
            </label>
            <Input
              id="disable-2fa-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={twoFactorStatus.kind === 'submitting'}
            >
              Disable 2FA
            </Button>
          </form>
        )}
        <StatusLine status={twoFactorStatus} />
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  autoComplete,
}: {
  label: string;
  name: string;
  autoComplete: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium" htmlFor={name}>
        {label}
      </label>
      <Input
        id={name}
        name={name}
        type="password"
        autoComplete={autoComplete}
        required
        className="mt-1"
      />
    </div>
  );
}

function StatusPill({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span
      className={
        'rounded px-2 py-1 text-xs font-medium ' +
        (ok ? 'bg-success/10 text-success' : 'bg-canvas-alt text-ink-muted')
      }
    >
      {children}
    </span>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === 'idle' || status.kind === 'submitting') return null;
  return (
    <p
      className={
        'mt-3 text-sm ' +
        (status.kind === 'success' ? 'text-success' : 'text-danger')
      }
      aria-live="polite"
    >
      {status.message}
    </p>
  );
}

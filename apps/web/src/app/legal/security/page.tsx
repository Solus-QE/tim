import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Security',
  description:
    'How Sisul protects user data, where the cryptographic verification runs, and how to report a vulnerability.',
};

export default function SecurityPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <article className="container-narrow py-16 md:py-20">
          <p className="label">Security</p>
          <h1 className="display text-2xl md:text-[2.5rem] leading-[1.1] tracking-tight mt-4 text-ink max-w-2xl">
            How we protect what we hold.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
            Pre-license, Sisul never has custody of capital. But we do hold email,
            verification metadata, and the hash chain itself. The chain is the entire
            trust artifact, so we treat it that way.
          </p>

          <Section title="The hash chain is read-only">
            <p>
              Every trade is hashed and chain-linked at the moment it&apos;s recorded.
              No code path edits a historical trade. Tampering with any past row would
              break every later hash and surface as a mismatch at{' '}
              <code className="font-mono text-ink/80">/verify/[slug]</code>.
            </p>
            <p>
              The chain is anchored to the Bitcoin blockchain via OpenTimestamps. Once
              a batch confirms, the root commitment is provably from before that
              timestamp, independent of whether we&apos;re still around.
            </p>
          </Section>

          <Section title="Sessions and auth">
            <p>
              Sessions use HTTP-only HMAC-signed cookies plus server-side session
              records. The browser receives a session id and a random secret; the
              database stores only the secret hash, so logout and credential changes
              can revoke sessions immediately.
            </p>
            <p>
              Accounts support email/password sign-in and authenticator-app 2FA.
              Magic links remain the email-verification and recovery path, and they
              are single-use with a short expiry.
            </p>
          </Section>

          <Section title="Boundary between the two services">
            <p>
              The Next.js app and the Python engine share one Postgres but talk to
              each other only over HTTPS. Mutating engine endpoints require a shared
              secret carried in an{' '}
              <code className="font-mono text-ink/80">Authorization</code> header and
              compared in constant time. Verification reads are public, which is the
              whole point of independent verification.
            </p>
          </Section>

          <Section title="Rate limits and abuse">
            <p>
              Every public POST route is rate-limited per IP (and per signed-in user
              for authed routes). Sign-in, subscribe, intent upserts, LOI requests,
              and the Alpaca preview all have per-window caps. Sensitive admin actions
              are logged with the actor identity and the prior state.
            </p>
          </Section>

          <Section title="HTTP hardening">
            <p>
              We send a strict Content-Security-Policy, disable framing
              (X-Frame-Options: DENY, frame-ancestors &apos;none&apos;), enable HSTS,
              and lock down browser feature policies (camera, microphone, geolocation,
              etc. are all off). Cookies are HTTP-only with the secure flag in
              production.
            </p>
          </Section>

          <Section title="Data we hold">
            <p>
              At present, on the server side: email + role for every signed-in user;
              salted password hashes; encrypted TOTP secrets if enabled; display name
              for investor profiles; bio, strategy text, and verified trades for
              traders; non-binding allocation intents and self-attested LOI records.
              Nothing financial: no SSNs, no bank info, no signed agreements with
              binding force.
            </p>
            <p>
              At launch we add: KYC artifacts via Parallel Markets (held by them),
              signed LOIs / IMAs via DocuSign (held by them), and Alpaca account
              references (not credentials).
            </p>
          </Section>

          <Section title="Reporting a vulnerability">
            <p>
              If you found a security issue, please don&apos;t open a public issue or
              PR. Send a description to the team via the{' '}
              <Link href="/" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                waitlist form
              </Link>{' '}
              with &quot;security&quot; in the persona field and we&apos;ll route it
              to a private channel within 24 hours. We will not pursue legal action
              against good-faith research that gives us a reasonable opportunity to
              fix.
            </p>
          </Section>

          <p className="mt-10 text-xs text-ink-subtle">
            Last updated: {new Date().toISOString().slice(0, 10)}
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
      <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

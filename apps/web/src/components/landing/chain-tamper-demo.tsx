'use client';

/**
 * Live hash-chain tamper demo for the landing page.
 *
 * Four demo trades are hashed into a real SHA-256 chain by the visitor's own
 * browser (Web Crypto, nothing precomputed, nothing faked). Flipping the
 * tamper switch edits one digit of one price, re-derives the chain, and every
 * block from the edit onward visibly fails against the recorded chain, the
 * same re-derive-and-compare mechanism the real verifier runs over a trader's
 * full broker history at /verify/[slug].
 *
 * The payload shape mirrors the engine's canonical form in simplified fields;
 * the point of the demo is the mechanism, not byte-for-byte parity. Honest by
 * construction: the hashes shown are derived live, never hardcoded.
 */

import { useEffect, useMemo, useState } from 'react';
import { dispatchChainTamper } from '@/lib/field-events';

type DemoTrade = {
  instrument: string;
  side: 'BUY' | 'SELL';
  qty: string;
  price: string;
  executedAt: string;
};

const TRADES: DemoTrade[] = [
  { instrument: 'NVDA', side: 'BUY', qty: '120', price: '118.40', executedAt: '2026-03-02 14:31 UTC' },
  { instrument: 'NVDA', side: 'SELL', qty: '120', price: '112.95', executedAt: '2026-03-04 19:55 UTC' },
  { instrument: 'SPY', side: 'BUY', qty: '300', price: '512.18', executedAt: '2026-03-09 15:02 UTC' },
  { instrument: 'SPY', side: 'SELL', qty: '300', price: '524.61', executedAt: '2026-03-18 17:48 UTC' },
];

// Editing one digit of trade #002's exit (112.95 -> 122.95) turns a 654.00
// loss into a 546.00 gain. That is exactly the edit a forged track record
// needs, and exactly the edit the chain catches.
const TAMPER_INDEX = 1;
const TAMPERED_PRICE = '122.95';
const GENESIS = '0'.repeat(64);

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveChain(trades: DemoTrade[]): Promise<string[]> {
  const hashes: string[] = [];
  let prev = GENESIS;
  for (const [i, t] of trades.entries()) {
    const payload = `tim/v1|${i}|${t.instrument}|${t.side}|${t.qty}|${t.price}|${t.executedAt}|${prev}`;
    const h = await sha256Hex(payload);
    hashes.push(h);
    prev = h;
  }
  return hashes;
}

function short(hash: string | undefined): string {
  if (!hash) return '……………………';
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

export function ChainTamperDemo() {
  const [tampered, setTampered] = useState(false);
  const [recorded, setRecorded] = useState<string[] | null>(null);
  const [derived, setDerived] = useState<string[] | null>(null);

  const currentTrades = useMemo(() => {
    if (!tampered) return TRADES;
    return TRADES.map((t, i) =>
      i === TAMPER_INDEX ? { ...t, price: TAMPERED_PRICE } : t,
    );
  }, [tampered]);

  // Mirror the tamper state into the capital field: the chain formation
  // behind this section fractures at the forged block while tampered. The
  // cleanup un-fractures so navigating away never strands the field broken.
  useEffect(() => {
    dispatchChainTamper({ tampered, index: TAMPER_INDEX, count: TRADES.length });
    return () => {
      dispatchChainTamper({ tampered: false, index: TAMPER_INDEX, count: TRADES.length });
    };
  }, [tampered]);

  // The recorded chain is derived once, in the browser, on mount.
  useEffect(() => {
    let alive = true;
    deriveChain(TRADES).then((h) => {
      if (alive) setRecorded(h);
    });
    return () => {
      alive = false;
    };
  }, []);

  // The re-derived chain follows whatever the "history" currently claims.
  useEffect(() => {
    let alive = true;
    deriveChain(currentTrades).then((h) => {
      if (alive) setDerived(h);
    });
    return () => {
      alive = false;
    };
  }, [currentTrades]);

  const broken = TRADES.map((_, i) =>
    recorded && derived ? recorded[i] !== derived[i] : false,
  );
  const brokenCount = broken.filter(Boolean).length;

  return (
    <div>
      {/* The switch: recorded history vs the one-digit edit. */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-line bg-canvas-card p-1">
          <TamperButton active={!tampered} onClick={() => setTampered(false)}>
            As recorded
          </TamperButton>
          <TamperButton active={tampered} danger onClick={() => setTampered(true)}>
            Edit one digit
          </TamperButton>
        </div>
        <p aria-live="polite" className="text-sm text-ink-muted">
          {!recorded || !derived ? (
            <span className="text-ink-subtle">deriving chain…</span>
          ) : tampered ? (
            <>
              <span className="font-semibold text-danger">
                Chain broken at #002.
              </span>{' '}
              {brokenCount} of {TRADES.length} blocks fail. A 654.00 loss now
              claims to be a 546.00 gain, and the root no longer matches the
              anchor.
            </>
          ) : (
            <>
              <span className="font-semibold text-success">Chain intact.</span>{' '}
              {TRADES.length} of {TRADES.length} blocks re-derive to the
              recorded hashes.
            </>
          )}
        </p>
      </div>

      {/* The chain. */}
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {currentTrades.map((t, i) => {
          const isBroken = broken[i];
          const isEdited = tampered && i === TAMPER_INDEX;
          return (
            <li
              key={i}
              className={
                'rounded-xl border bg-canvas-card p-4 transition-colors duration-300 ' +
                (isBroken ? 'border-danger/50' : 'border-line')
              }
            >
              <div className="flex items-center justify-between">
                <span className="nums text-xs text-ink-subtle">
                  #{String(i + 1).padStart(3, '0')}
                </span>
                <span
                  className={
                    'flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors duration-300 ' +
                    (!derived
                      ? 'text-ink-subtle'
                      : isBroken
                        ? 'text-danger'
                        : 'text-success')
                  }
                >
                  <span
                    className={
                      'dot rounded-full transition-colors duration-300 ' +
                      (!derived ? 'bg-ink-subtle/50' : isBroken ? 'bg-danger' : 'bg-success')
                    }
                    aria-hidden
                  />
                  {!derived ? 'deriving' : isBroken ? 'mismatch' : 'verified'}
                </span>
              </div>

              <p className="nums mt-3.5 text-sm text-ink">
                {t.side} {t.qty} {t.instrument}
                {' @ '}
                <span
                  className={
                    'transition-colors duration-300 ' +
                    (isEdited ? 'font-semibold text-danger' : '')
                  }
                >
                  {t.price}
                </span>
              </p>
              <p className="nums mt-1 text-[11px] text-ink-subtle">{t.executedAt}</p>

              <dl className="nums mt-3.5 space-y-1 border-t border-line pt-3 text-[11px]">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-ink-subtle">recorded</dt>
                  <dd className="text-ink-muted">{short(recorded?.[i])}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-ink-subtle">re-derived</dt>
                  <dd
                    className={
                      'transition-colors duration-300 ' +
                      (isBroken ? 'font-semibold text-danger' : 'text-ink-muted')
                    }
                  >
                    {short(derived?.[i])}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ol>

      {/* The root line: what the Bitcoin anchor actually pins. */}
      <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1.5 rounded-xl border border-line bg-canvas-alt px-4 py-3">
        <p className="nums text-[11px] text-ink-subtle">
          anchored root{' '}
          <span className="text-ink-muted">{short(recorded?.[TRADES.length - 1])}</span>
        </p>
        <p className="nums text-[11px] text-ink-subtle">
          re-derived root{' '}
          <span
            className={
              'transition-colors duration-300 ' +
              (brokenCount > 0 ? 'font-semibold text-danger' : 'text-ink-muted')
            }
          >
            {short(derived?.[TRADES.length - 1])}
          </span>
        </p>
        <p className="ml-auto text-[11px] text-ink-subtle">
          Real SHA-256, computed by your browser just now. Production chains
          run the same check over full broker history at /verify.
        </p>
      </div>
    </div>
  );
}

function TamperButton({
  active,
  danger = false,
  onClick,
  children,
}: {
  active: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        'rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-colors ' +
        (active
          ? danger
            ? 'bg-danger/15 text-danger'
            : 'bg-ink text-canvas'
          : 'text-ink-muted hover:text-ink')
      }
    >
      {children}
    </button>
  );
}

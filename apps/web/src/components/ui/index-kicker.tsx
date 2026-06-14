/** Chapter eyebrow: index numeral, a short drawn dash, then the kicker. */
export function IndexKicker({ index, children }: { index: string; children: React.ReactNode }) {
  return (
    <p data-rv className="flex items-center gap-3">
      <span className="nums text-[11px] tracking-tight text-ink-subtle">{index}</span>
      <span aria-hidden className="rule-draw h-px w-8 bg-line-strong" />
      <span className="kicker">{children}</span>
    </p>
  );
}

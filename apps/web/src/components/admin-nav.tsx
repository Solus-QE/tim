import Link from 'next/link';

/**
 * Sub-navigation shown on every /admin page so the operator can jump between
 * the queues without going back to a parent. Active item is bolded; URLs
 * are spelled out so a typo on one is visible in review.
 */
type AdminSection = 'traders' | 'investors' | 'subscriptions' | 'messages';

const TABS: { id: AdminSection; label: string; href: `/admin/${AdminSection}` }[] = [
  { id: 'traders', label: 'Traders', href: '/admin/traders' },
  { id: 'investors', label: 'Investors', href: '/admin/investors' },
  { id: 'subscriptions', label: 'Waitlist', href: '/admin/subscriptions' },
  { id: 'messages', label: 'Messages', href: '/admin/messages' },
];

export function AdminNav({ active }: { active: AdminSection }) {
  return (
    <div className="border-b border-line bg-canvas-alt/50">
      <div className="container-wide flex items-center gap-1 py-2 text-sm">
        <span className="text-xs uppercase tracking-widest text-ink-subtle mr-4 font-semibold">
          Admin
        </span>
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            prefetch={false}
            className={
              'px-3 py-1.5 border-b transition-colors ' +
              (t.id === active
                ? 'border-ink text-ink font-medium'
                : 'border-transparent text-ink-muted hover:text-ink')
            }
          >
            {t.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

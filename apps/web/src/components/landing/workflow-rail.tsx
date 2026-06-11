'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { ProductWindow } from '@/components/landing/mockups';

export type WorkflowItem = {
  id: string;
  title: string;
  body: string;
  /** ProductWindow title-bar label, e.g. "verify · chain". */
  window: string;
  /** Server-rendered mockup passed through as a ReactNode. */
  mockup: React.ReactNode;
};

/**
 * The workflow chapter as a reading rail instead of alternating zig-zag rows:
 * on desktop a sticky numbered index sits left while the product windows
 * scroll by on the right, and the index tracks the reader's position via an
 * IntersectionObserver band around the viewport's middle. The index entries
 * are plain anchors, so without JavaScript this is just a list of in-page
 * links above stacked content. On mobile the rail hides and each block
 * carries its own number.
 */
export function WorkflowRail({ items }: { items: WorkflowItem[] }) {
  const [active, setActive] = React.useState(0);
  const blocksRef = React.useRef<Array<HTMLElement | null>>([]);

  React.useEffect(() => {
    const blocks = blocksRef.current.filter((b): b is HTMLElement => b !== null);
    if (blocks.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idx = Number((entry.target as HTMLElement).dataset.wfIndex);
          if (Number.isFinite(idx)) setActive(idx);
        }
      },
      // A thin band around the viewport's upper middle decides "current".
      { rootMargin: '-35% 0px -55% 0px' },
    );
    blocks.forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-x-16 gap-y-10 md:grid-cols-12">
      <nav aria-label="What the platform does" className="hidden md:col-span-4 md:block">
        <ol className="sticky top-36 border-l border-line">
          {items.map((item, i) => {
            const current = active === i;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={current ? 'true' : undefined}
                  className={cn(
                    '-ml-px flex items-baseline gap-4 border-l py-3.5 pl-6 transition-colors duration-300',
                    current
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink',
                  )}
                >
                  <span
                    className={cn(
                      'nums text-xs transition-colors duration-300',
                      current ? 'text-accent-muted' : 'text-ink-subtle',
                    )}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-[15px] font-medium leading-snug">{item.title}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="space-y-16 md:col-span-8 md:space-y-24">
        {items.map((item, i) => (
          <article
            key={item.id}
            id={item.id}
            data-wf-index={i}
            ref={(el) => {
              blocksRef.current[i] = el;
            }}
            className="scroll-mt-36"
          >
            <p className="nums text-sm text-ink-subtle md:hidden">
              {String(i + 1).padStart(2, '0')}
            </p>
            <h3 className="display mt-3 text-xl leading-snug text-ink md:mt-0 md:text-2xl">
              {item.title}
            </h3>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-muted">{item.body}</p>
            <div className="group relative mt-6">
              <CornerTicks />
              <ProductWindow label={item.window}>
                <div className="flex min-h-[130px] items-center">{item.mockup}</div>
              </ProductWindow>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

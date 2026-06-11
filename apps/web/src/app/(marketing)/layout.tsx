import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { CursorAura } from '@/components/motion/cursor-aura';
import { MotionProvider } from '@/components/motion/motion-provider';
import { CapitalField } from '@/components/three/capital-field';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      {/* The capital field lives behind everything (z-0), the film grain
          between field and content (z-[1]); the page scrolls above on z-10.
          Sections that should let the field show through simply carry no
          background; opaque surfaces (cards, inset panels, tint bands)
          occlude it on purpose. */}
      <CapitalField />
      <div aria-hidden className="grain pointer-events-none fixed inset-0 z-[1]" />
      <SiteHeader />
      <main id="main" className="relative z-10 flex-1">{children}</main>
      <div className="relative z-10">
        <SiteFooter />
      </div>
      <CursorAura />
    </MotionProvider>
  );
}

import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { MotionProvider } from '@/components/motion/motion-provider';
import { ScrollProgress } from '@/components/landing/scroll-progress';
import { Preloader } from '@/components/landing/preloader';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      {/* The monopo intro: a white curtain over the first paint that lifts to
          reveal the page. In the layout (not a page) so Next keeps it mounted
          across client navigations — it plays only on a real load / refresh. */}
      <Preloader />
      {/* Editorial calm: no WebGL field, no cursor aura. MotionProvider runs
          Lenis smooth-scroll; a whisper of film grain sits fixed behind the
          content (z-0); the page scrolls above on z-10. */}
      <div aria-hidden className="grain pointer-events-none fixed inset-0 z-0" />
      <ScrollProgress />
      <SiteHeader />
      <main id="main" className="relative z-10 flex-1">{children}</main>
      <div className="relative z-10">
        <SiteFooter />
      </div>
    </MotionProvider>
  );
}

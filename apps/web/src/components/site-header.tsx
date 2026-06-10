import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { HeaderNav } from './site-header-nav';

/**
 * Server shell of the site header: reads the session, then hands rendering
 * to the HeaderNav client component (scroll treatment + dropdown panels).
 * The platform stats strip that used to live here moved to the footer.
 */
export async function SiteHeader() {
  const session = await getSession();
  const traderProfile = session?.user
    ? await prisma.traderProfile.findUnique({
        where: { userId: session.user.id },
        select: { id: true },
      })
    : null;
  return (
    <HeaderNav
      isSignedIn={!!session}
      isAdmin={session?.user.role === 'admin'}
      isTrader={!!traderProfile}
    />
  );
}

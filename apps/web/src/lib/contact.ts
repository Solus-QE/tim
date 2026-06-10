/**
 * Contact-message constants and pure helpers shared by the waitlist form,
 * the subscribe API route, the /contact page, and the admin messages view.
 *
 * Topics mirror the Prisma `ContactTopic` enum; the legal pages each link
 * to /contact with their topic preselected, so the routing categories and
 * the copy on those pages must stay in sync.
 */

export const CONTACT_TOPICS = ['general', 'privacy', 'legal', 'accessibility', 'regulatory'] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export function isContactTopic(value: unknown): value is ContactTopic {
  return typeof value === 'string' && (CONTACT_TOPICS as readonly string[]).includes(value);
}

/** Hard cap on message length, enforced by Zod and by the textarea. */
export const CONTACT_MESSAGE_MAX = 2000;

/**
 * Strip ASCII control characters from free text before it is stored or
 * rendered anywhere (admin table, CSV export, logs). Same regex as the
 * AllocationIntent notes sanitiser: tab, LF and CR are deliberately kept
 * so multi-line messages survive intact.
 */
export function stripControlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

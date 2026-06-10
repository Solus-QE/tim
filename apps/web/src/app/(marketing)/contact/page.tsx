import type { Metadata } from 'next';
import { WaitlistForm } from '@/components/waitlist-form';
import { isContactTopic, type ContactTopic } from '@/lib/contact';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Join the Sisul waitlist, ask a question, or send a privacy, legal, accessibility, or regulatory request. We reply by email.',
};

const TOPIC_LEDES: Record<ContactTopic, string> = {
  general: 'Join the waitlist, ask a question, or report an issue. We reply by email.',
  privacy: 'Privacy questions and data requests are routed to the people responsible for them.',
  legal: 'Questions about our Terms of Use go straight to the team that wrote them.',
  accessibility:
    'Accessibility reports go to the people who build the product, and fixes to anything that blocks core tasks come first.',
  regulatory:
    'If you are a regulator, an existing RIA, or a prospective user with a question about our structure, we want to talk.',
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string }>;
}) {
  const params = await searchParams;
  const topic: ContactTopic = isContactTopic(params.topic) ? params.topic : 'general';

  return (
    <article className="relative">
      <div className="container-wide py-16 md:py-24">
        <header className="max-w-3xl">
          <p className="kicker mb-4">Contact</p>
          <h1 className="display text-4xl leading-[1.05] text-ink md:text-5xl">Get in touch.</h1>
          <p className="mt-6 text-lg leading-relaxed text-ink-muted">{TOPIC_LEDES[topic]}</p>
        </header>

        <div className="mt-12 max-w-2xl rounded-2xl border border-line bg-canvas-card p-6 shadow-soft md:p-8">
          <WaitlistForm
            messageMode="always"
            defaultTopic={topic}
            source="contact"
            ctaLabel="Send message"
          />
          <p className="mt-4 border-t border-line pt-4 text-xs text-ink-subtle">
            Sending a message also adds you to the waitlist. We reply by email; a dedicated
            contact address will be published here before launch.
          </p>
        </div>
      </div>
    </article>
  );
}

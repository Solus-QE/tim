# Charter 01: Landing, waitlist/contact, legal pages

Area id: `landing`
Depends on: preflight only.

## Purpose

The anonymous top-of-funnel: a visitor lands, understands the product, joins
the waitlist, optionally sends a message, and can read the legal pages whose
contact promises must actually work end to end.

## Prerequisites

- Anonymous (no account).
- Uses emails `beta-landing-1@test.local` and `beta-landing-2@test.local`.
- Note the subscribe rate limit is 5/min/IP; this charter submits the form
  three times total — pace submissions if a 429 appears.

## Steps

1. Navigate to `http://localhost:3000/`; take_snapshot.
   Expect: hero headline, header nav (Marketplace, Leaderboard, company
   menu), no error text anywhere on the page.
2. Scroll to the bottom waitlist form (the dark final CTA panel).
   Expect: persona toggle ("I'm an investor" / "I'm a trader" / "Both"),
   email input, "Join the waitlist" button, and a small
   "Add a message (optional)" toggle button.
3. Fill email `beta-landing-1@test.local`, leave persona investor, submit
   WITHOUT a message.
   Expect: success copy "You're on the investor waitlist..." appears; no page
   navigation.
4. Click "Add a message (optional)".
   Expect: a Topic select (General, Privacy, Legal, Accessibility,
   Regulatory) and a Message textarea appear.
5. Fill email `beta-landing-2@test.local`, topic Privacy, message
   "BETA TEST message from charter 01 - privacy question."; submit.
   Expect: success copy mentions both the waitlist AND that the message was
   received.
6. Navigate to `/legal/privacy`; take_snapshot.
   Expect: a Contact section whose link text is "contact form" pointing at
   `/contact?topic=privacy` (NOT the old "waitlist form ... noted in your
   message" copy).
7. Click that link.
   Expect: land on `/contact` with the Topic select preselected to Privacy,
   email input, message textarea visible (not collapsed), CTA
   "Send message".
8. Fill email `beta-landing-2@test.local`, message "BETA TEST message from
   charter 01 - via contact page."; submit.
   Expect: combined success copy again. (Same email twice is fine: messages
   append, the subscription upserts.)
9. Check the other three legal pages link correctly:
   `/legal/terms` -> `/contact?topic=legal`,
   `/legal/accessibility` -> `/contact?topic=accessibility`,
   `/legal/regulatory` -> `/contact?topic=regulatory`.
   Expect: each page loads, each link present, each target preselects its
   topic.
10. Navigate to `/about`, `/press`, `/how-it-works`, `/legal/security`.
    Expect: each renders with content, no error boundary.
11. In the footer, confirm a Contact link exists in the Company column and
    leads to `/contact`.

## Record

- Screenshots: after steps 1, 5, 7 (`landing-1.png`, `landing-5.png`,
  `landing-7.png`).
- Console messages after steps 1 and 8.
- Any non-2xx response to `/api/subscribe` that was not a deliberate
  rate-limit retry.

## Known gotchas

- First page load in dev compiles routes on demand and can take several
  seconds; do not report first-hit latency as a bug. Navigate once to warm
  up before judging.
- A 429 from `/api/subscribe` after rapid submissions is the rate limiter
  working as designed; wait 60s and retry once.

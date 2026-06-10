# Charter 09: Admin queue, waitlist view, messages inbox

Area id: `admin`
Depends on: charter 01 (contact messages exist), charter 05 (an allocation
intent exists), charter 06 (a pending BETA TEST trader exists). All have
self-contained fallbacks: if a prerequisite row is missing, create it first
via the referenced charter's steps, or mark the dependent step blocked with
the reason.

## Purpose

The operator surface: the admin reviews pending traders (the human gate that
replaces auto-verification), inspects the waitlist, and reads inbound
contact messages. Admin actions are audited; non-admins must be locked out.

## Prerequisites

- ADMIN ACCESS: register or sign in with the email configured as
  `ADMIN_EMAIL` in `.env` (`admin@tim.local`), password
  `BetaTest!admin-2026` if registering fresh. This email auto-promotes to
  admin on sign-in.
- HARD RULE REMINDER: only act on rows created by beta tests
  (`beta-*@test.local` emails / "BETA TEST" names). Never approve, reject,
  or delete anything else.

## Steps

1. FIRST, as a NON-admin (any beta investor account or anonymous), navigate
   to `/admin/traders`.
   Expect: locked out — redirect to sign-in or a not-authorized response.
   Anonymous access to any /admin page is a CRITICAL finding.
2. Sign in as `admin@tim.local`; navigate to `/admin/traders`;
   take_snapshot.
   Expect: the admin nav (Traders / Investors / Waitlist / Messages tabs)
   and a PENDING queue listing the BETA TEST trader from charter 06 (it
   submitted itself for verification). Demo-seeded traders should NOT
   clutter the queue.
3. Open the BETA TEST trader's detail page.
   Expect: profile details, chain/verification info, and approve/reject
   buttons in the header (next to the delete button).
4. Approve the BETA TEST trader (it is beta-created; this is allowed).
   Expect: status changes to verified/approved; confirmation visible.
5. Navigate to `/marketplace`.
   Expect: the approved BETA TEST trader NOW appears (discoverability
   unlocked by approval). Its profile should NOT carry a DEMO banner (it is
   user-onboarded, not seeded) — record what labeling it carries.
6. Navigate to `/admin/investors`.
   Expect: investor list including the beta investors; open the charter-05
   investor's detail; expect their allocation intent visible.
7. Navigate to `/admin/subscriptions`; take_snapshot.
   Expect: waitlist table with the `beta-landing-*@test.local` entries,
   persona filter pills with counts, and a Download CSV button.
8. Navigate to `/admin/messages`; take_snapshot.
   Expect: the contact messages from charter 01 (at least two rows for
   `beta-landing-2@test.local` — append-only proof), columns for date,
   email, topic, persona, source, and the full message text; topic filter
   pills with counts.
9. Filter by topic Privacy.
   Expect: only the privacy-topic message(s) remain; the All pill restores
   everything.
10. Click Download CSV on the messages view.
    Expect: a CSV downloads (or the request returns 200 text/csv with a
    sisul-messages-... filename — verifying via the network log is
    sufficient).
11. Sign out.

## Record

- Screenshots after steps 2, 4, 8 (`admin-2.png`, `admin-4.png`,
  `admin-8.png`).
- Console messages after steps 2 and 8.
- Confirm in findings detail: which rows you acted on (must all be
  beta-created).

## Known gotchas

- If charter 06 did not run, the queue may be empty — that is a blocked
  step, not a bug. Run charter 06's flow first if feasible.
- Status flow (fixed 2026-06-10): traders submit themselves for review
  from their dashboard (draft -> pending_verification), so the queue only
  shows submitted traders. If the beta trader is still in `draft`, charter
  06's submit step was skipped — sign in as the trader, submit for
  verification, then continue. The detail page now has approve/reject
  buttons too (approve disabled when already verified, reject when
  already rejected).
- Admin pages are noindexed and session-gated; a slow first load is dev
  compile, not a bug.

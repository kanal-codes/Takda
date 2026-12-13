# Takda: hands-on walkthrough (Phase 1)

Do this on the live site, https://takda-mu.vercel.app, once on a laptop and once on a phone. Tick each box or write the bug next to it. You need two email addresses you can read (a "customer" and the owner), and the demo venues (already seeded: `demo-court` and `demo-salon`; the salon is closed Sundays and Mondays).

## Customer, on a phone
- [ ] Open the venue link. The calendar shows free (green), taken (red with a lock), turnover (striped) and closed (grey) hours.
- [ ] Pick a slot starting more than 12 hours from now (the demo cancel cutoff). Fill in a name and your customer email. Book.
- [ ] The confirmation email arrives (note how long, and whether it landed in spam). It has the details, a calendar file, a QR picture and the booking code.
- [ ] The calendar now shows that slot as taken, after the page refreshes.
- [ ] Open the manage link from the email. Cancel is allowed before the cutoff. The cancellation email arrives and the slot is free again.
- [ ] Book again, then use "Lost your confirmation email?" with the same address. You get new links, and the old link no longer works.
- [ ] Try to book a slot someone else just took (use two browser windows). You get the "taken" message with alternative times.

## Owner and staff, on a laptop
- [ ] Sign in at /login. The dashboard shows today's bookings, the sidebar collapses and expands, and it remembers the choice after a reload.
- [ ] "Add booking": add a phone booking for a caller (name and phone only). It appears on the public calendar straight away.
- [ ] Print the day sheet (`Print day sheet`). It fits one page.
- [ ] Settings: change a rule (for example the cancel cutoff), save, reload, and check it stuck.
- [ ] Closures: add a closure. The public calendar shows it as blocked.
- [ ] Staff: invite a second email as staff. The invite arrives, the link opens the "Continue" button page, you set a password, sign in, and see the dashboard but not Settings. Revoke it, and that account loses access at once.
- [ ] "Forgot password?" on the sign-in page: the email arrives, the link works once, and the new password signs in.

## Check-in, on a phone with the venue open on a laptop
- [ ] Book a slot that starts within 30 minutes (or add one as staff). Open the emailed QR on one screen.
- [ ] /dashboard/checkin on the phone (https, so the camera works): scan it. The card says "Checked in".
- [ ] Scan it again: "already checked in". Scan a booking for tomorrow: "too early", with the time check-in opens.
- [ ] Type a code in the box instead of scanning. It works.
- [ ] A cancelled booking's QR says it was cancelled. Opening the QR link while signed out shows the venue and time but no customer name.
- [ ] After a booking ends, mark it No-show from the day list.

## Approval mode
- [ ] In Settings turn on "Approve online bookings myself" and save.
- [ ] Book as a customer. The page says it is a request, and the "request received" email arrives.
- [ ] The day view shows it in "Waiting for your answer". Approve it: the customer gets the confirmation with the QR.
- [ ] Request another and Decline it: the customer is told and the slot is free.
- [ ] Request one and leave it: after its hold time and the next quarter-hour it is cancelled as expired and the customer is told. (Set "Hours to answer" to 1 to test sooner, then put it back.)
- [ ] Turn approval mode off again if the venue should take instant bookings.

## Reminders
- [ ] As staff ("Add booking", because customers need 60 minutes' notice), add a booking that starts in about 45 minutes with a real email, with the reminder set to 60 minutes. Within 15 minutes a reminder email arrives, and only one.

## Phone dashboard
- [ ] The bottom pill shows "Add booking" and "Menu". Menu opens the full sheet, Esc or the X closes it, and the venue switcher and Sign out work.
- [ ] On Settings the pill sits above the Save bar and nothing is covered.

## Landing page and misc
- [ ] The landing page loads, the header button opens an email to your contact address, and "See a live demo" opens the demo venue.
- [ ] A made-up address like /nope shows the branded not-found page.
- [ ] https://takda-mu.vercel.app/api/health returns `{"ok":true}`.

Write each bug as one line: where, what you did, what you expected, what happened. Send them in a batch.

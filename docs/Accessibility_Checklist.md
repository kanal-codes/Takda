# Takda: Accessibility and Usability Check (PRD sections 13, 15 and 18.1)

Run this against the deployed site (https://takda-mu.vercel.app) and fill in the results. They are the evidence for the paper. Targets: Lighthouse accessibility 90 or higher, a complete booking with the keyboard only, and a calendar that still reads in grayscale.

## 1. Lighthouse (Chrome)

1. Open the page in a normal window, press F12, open the **Lighthouse** tab.
2. Tick **Accessibility** (and **Performance** and **Best practices** if you like), choose **Mobile**, click **Analyze page load**.
3. Write the score in the table. For any item below 90, open the failed audits and send them to me.

| Page | Accessibility | Performance | Notes |
|---|---|---|---|
| `/` landing | | | |
| `/v/<your demo venue>` | | | |
| `/login` | | | |
| `/manage/<a booking code>` (open the link from a confirmation email) | | | |
| `/dashboard/day` (signed in) | | | |

Lighthouse runs on the page as it first loads, so also try the venue page after opening the booking form (the form is not part of the first load).

## 2. Keyboard only (no mouse, no touchpad)

Start at `/v/<demo venue>`. Use Tab, Shift+Tab, Enter, Space and Esc only.

- [ ] Press Tab once: a "Skip to main content" link appears, and Enter jumps past the header.
- [ ] Every control you tab to shows a visible outline.
- [ ] You can pick a day, a resource and a free slot.
- [ ] The booking form opens, focus moves into it, Tab stays inside it, Esc closes it, and focus returns to the slot.
- [ ] You can fill in the name and email, submit, and read the confirmation.
- [ ] With a slot taken by someone else, the "taken" message is reachable and the alternative times can be chosen.
- [ ] On `/dashboard/day`: Approve, Decline, Check in and Cancel work from the keyboard.
- [ ] On a phone-sized window: the Menu button opens the sheet, Tab stays inside it, Esc closes it.

## 3. Grayscale and colour blindness

1. Chrome DevTools: three dots, **More tools**, **Rendering**, scroll to **Emulate vision deficiencies**, choose **Achromatopsia** (no colour).
2. Open the venue calendar.

- [ ] Free, taken, turnover, closed and blocked slots can still be told apart (labels, icons and patterns, not colour).
- [ ] "Yours", "Selected" and the Pending badge are still clear.
- [ ] Repeat with **Deuteranopia** and **Protanopia**.

## 4. Quick screen reader pass (optional but valuable)

Turn on NVDA (free, Windows) or VoiceOver. Open the calendar and move through the slots.

- [ ] A slot reads like "4 to 5 PM, Court 2, reserved" or "available".
- [ ] The booking form fields have labels, and an error is announced when it appears.
- [ ] The check-in scanner announces "Checked in" or the reason it refused.

## 5. Zoom and text size

- [ ] Browser zoom 200%: nothing is cut off, no sideways scrolling on the landing page, venue page or booking form.
- [ ] On a 360 px wide window the booking flow works with one hand (PRD UX-1).

## Results summary (for the paper)

| Check | Result | Date |
|---|---|---|
| Lighthouse accessibility, lowest page | | |
| Keyboard-only booking possible | yes / no | |
| Grayscale check passed | yes / no | |
| Screen reader pass | done / skipped | |

import { describe, expect, it, vi } from "vitest";
import { buildIcs } from "./ics";
import { notify } from "./notify";
import { esc, renderEmail } from "./templates";
import type { BookingMailData, NotificationChannel } from "./types";

const data: BookingMailData = {
  businessName: "Demo <Court>",
  resourceName: "Court 1",
  address: "Poblacion, Makilala",
  dayLabel: "Fri, Dec 4",
  timeLabel: "5 to 7 PM",
  code: "ABCD2345",
  manageUrl: "https://takda.test/manage/ABCD2345#token=xyz",
  cancelBy: "Thu, Dec 3, 5 AM",
};

describe("ics", () => {
  const ics = buildIcs({
    uid: "11111111-2222-3333-4444-555555555555",
    start: new Date("2026-12-04T09:00:00Z"),
    end: new Date("2026-12-04T11:00:00Z"),
    summary: "Demo Court: Court 1, Poblacion",
    location: "Poblacion, Makilala; Cotabato",
    now: new Date("2026-11-29T00:00:00Z"),
  });

  it("uses the booking id as the UID and UTC times", () => {
    expect(ics).toContain("UID:11111111-2222-3333-4444-555555555555\r\n");
    expect(ics).toContain("DTSTART:20261204T090000Z\r\n");
    expect(ics).toContain("DTEND:20261204T110000Z\r\n");
    expect(ics).toContain("DTSTAMP:20261129T000000Z\r\n");
  });

  it("escapes commas and semicolons and ends with CRLF", () => {
    expect(ics).toContain("SUMMARY:Demo Court: Court 1\\, Poblacion\r\n");
    expect(ics).toContain("LOCATION:Poblacion\\, Makilala\\; Cotabato\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("folds long lines at 75 octets", () => {
    const long = buildIcs({
      uid: "x",
      start: new Date("2026-12-04T09:00:00Z"),
      end: new Date("2026-12-04T10:00:00Z"),
      summary: "A".repeat(200),
    });
    for (const line of long.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });
});

describe("templates", () => {
  it("escapes HTML in venue and customer-controlled text", () => {
    expect(esc(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    const mail = renderEmail("booking_confirmed", { ...data });
    expect(mail.html).toContain("Demo &lt;Court&gt;");
    expect(mail.html).not.toContain("Demo <Court>");
  });

  it("confirmation carries the code, manage link and cancel deadline", () => {
    const mail = renderEmail("booking_confirmed", { ...data });
    expect(mail.subject).toBe("Booked: Court 1, Fri, Dec 4 5 to 7 PM");
    expect(mail.text).toContain("ABCD2345");
    expect(mail.text).toContain(data.manageUrl);
    expect(mail.text).toContain("Thu, Dec 3, 5 AM");
  });

  it("cancellation has no manage link", () => {
    const mail = renderEmail("booking_cancelled", { ...data });
    expect(mail.text).not.toContain("token=");
  });

  it("recovery lists every booking with its own link", () => {
    const mail = renderEmail("booking_recovery", {
      businessName: "Demo",
      bookings: [
        { resourceName: "Court 1", dayLabel: "Fri, Dec 4", timeLabel: "5 PM", code: "AAAA1111", manageUrl: "https://t/m/1" },
        { resourceName: "Court 2", dayLabel: "Sat, Dec 5", timeLabel: "6 PM", code: "BBBB2222", manageUrl: "https://t/m/2" },
      ],
    });
    expect(mail.text).toContain("https://t/m/1");
    expect(mail.text).toContain("https://t/m/2");
  });

  it("rejects templates that are not built yet", () => {
    expect(() => renderEmail("reminder", {})).toThrow();
  });
});

describe("notify", () => {
  function fakeAdmin() {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const admin = { from: vi.fn(() => ({ insert })) };
    return { admin: admin as never, insert, from: admin.from };
  }
  const channel = (result: { ok: boolean; providerId?: string; error?: string }): NotificationChannel => ({
    name: "email",
    send: vi.fn().mockResolvedValue(result),
  });
  const base = { businessId: "b1", bookingId: "k1", template: "booking_confirmed" as const, data: {} };

  it("logs a sent email", async () => {
    const { admin, insert } = fakeAdmin();
    await notify(admin, { ...base, to: "a@b.co" }, channel({ ok: true, providerId: "m1" }));
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ business_id: "b1", booking_id: "k1", status: "sent", provider_message_id: "m1", to_address: "a@b.co" })
    );
  });

  it("logs a failure and does not throw", async () => {
    const { admin, insert } = fakeAdmin();
    await expect(notify(admin, { ...base, to: "a@b.co" }, channel({ ok: false, error: "boom" }))).resolves.toBe(false);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error: "boom" }));
  });

  it("survives a channel that throws", async () => {
    const { admin, insert } = fakeAdmin();
    const bad: NotificationChannel = { name: "email", send: vi.fn().mockRejectedValue(new Error("network")) };
    await notify(admin, { ...base, to: "a@b.co" }, bad);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error: "network" }));
  });

  it("does nothing when there is no address", async () => {
    const { admin, from } = fakeAdmin();
    const ch = channel({ ok: true });
    await notify(admin, { ...base, to: null }, ch);
    expect(ch.send).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});

describe("password_reset template", () => {
  it("links to the action url and says it works once", () => {
    const m = renderEmail("password_reset", { actionUrl: "https://takda.test/auth/confirm?token_hash=abc&type=recovery&for=reset" });
    expect(m.subject).toBe("Reset your Takda password");
    expect(m.text).toContain("https://takda.test/auth/confirm?token_hash=abc&type=recovery&for=reset");
    expect(m.html).toContain("token_hash=abc&amp;type=recovery");
    expect(m.text).toContain("works once");
  });
});

describe("booking_confirmed QR block", () => {
  const base = {
    businessName: "Test Venue", resourceName: "Court 1", dayLabel: "Fri, Dec 4", timeLabel: "4 to 5 PM", code: "7K3M9QXT",
  };
  it("embeds the QR image and still prints the code", () => {
    const m = renderEmail("booking_confirmed", { ...base, qrUrl: "https://takda.test/api/bookings/7K3M9QXT/qr.png" });
    expect(m.html).toContain('src="https://takda.test/api/bookings/7K3M9QXT/qr.png"');
    expect(m.html).toContain("Check-in QR code for booking 7K3M9QXT");
    expect(m.html).toContain("7K3M9QXT");
    expect(m.text).toContain("7K3M9QXT");
  });
  it("leaves the QR block out when there is no public base URL", () => {
    const m = renderEmail("booking_confirmed", base);
    expect(m.html).not.toContain("<img");
  });
});

describe("approval-mode and reminder emails", () => {
  const d = {
    businessName: "Test Venue", resourceName: "Court 1", dayLabel: "Fri, Dec 4", timeLabel: "4 to 5 PM", code: "7K3M9QXT",
    qrUrl: "https://takda.test/api/bookings/7K3M9QXT/qr.png", manageUrl: "https://takda.test/manage/7K3M9QXT#token=abc",
    holdUntil: "Fri, Dec 4, 8 AM",
  };
  it("request_received links to the manage page and says when it expires", () => {
    const m = renderEmail("request_received", d);
    expect(m.subject).toContain("Request received");
    expect(m.html).toContain("#token=abc");
    expect(m.text).toContain("Fri, Dec 4, 8 AM");
  });
  it("request_approved carries the QR and the code", () => {
    const m = renderEmail("request_approved", d);
    expect(m.subject).toContain("Confirmed");
    expect(m.html).toContain("qr.png");
    expect(m.text).toContain("7K3M9QXT");
  });
  it("declined and expired say the time is freed", () => {
    expect(renderEmail("request_declined", d).subject).toContain("Declined");
    expect(renderEmail("request_expired", d).html).toContain("freed");
  });
  it("reminder shows the details and the QR", () => {
    const m = renderEmail("reminder", d);
    expect(m.subject).toContain("Reminder");
    expect(m.html).toContain("qr.png");
    expect(m.html).toContain("Court 1");
  });
});

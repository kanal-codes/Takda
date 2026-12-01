import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NotificationChannel } from "../notify/types";
import { sendPasswordReset } from "./sendPasswordReset";

function admin(result: { data: unknown; error: unknown }) {
  return { auth: { admin: { generateLink: vi.fn().mockResolvedValue(result) } } } as unknown as SupabaseClient;
}
function channel(ok = true): NotificationChannel & { send: ReturnType<typeof vi.fn> } {
  return { name: "email", send: vi.fn().mockResolvedValue({ ok }) };
}

describe("sendPasswordReset", () => {
  it("emails a one-time confirm link when the account exists", async () => {
    const ch = channel();
    const ok = await sendPasswordReset(admin({ data: { properties: { hashed_token: "tok en" } }, error: null }), "a@b.co", ch);
    expect(ok).toBe(true);
    const arg = ch.send.mock.calls[0][0];
    expect(arg.template).toBe("password_reset");
    expect(arg.to).toBe("a@b.co");
    expect(arg.data.actionUrl).toContain("/auth/confirm?token_hash=tok%20en&type=recovery&for=reset");
  });

  it("sends nothing and does not throw when there is no account", async () => {
    const ch = channel();
    const ok = await sendPasswordReset(admin({ data: null, error: { message: "User not found" } }), "x@y.co", ch);
    expect(ok).toBe(false);
    expect(ch.send).not.toHaveBeenCalled();
  });

  it("survives a failing admin call", async () => {
    const a = { auth: { admin: { generateLink: vi.fn().mockRejectedValue(new Error("down")) } } } as unknown as SupabaseClient;
    await expect(sendPasswordReset(a, "a@b.co", channel())).resolves.toBe(false);
  });
});

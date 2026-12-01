import type { SupabaseClient } from "@supabase/supabase-js";
import { rateLimit } from "../booking/rateLimit";
import type { Business } from "../booking/schedule";
import { notify } from "../notify/notify";
import type { StaffInviteMailData } from "../notify/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type InviteResult =
  | { ok: true; emailed: boolean }
  | { ok: false; status: number; error: string; message: string };

/*
 * Staff invitation (PRD 4.2). Saves the invite, makes sure an auth user
 * exists, and emails either a "set your password" link (never signed in)
 * or a plain sign-in link. Membership is created when the person next opens
 * the dashboard (see claimInvites), so a mistyped address gives nobody access.
 */
export async function inviteStaff(
  admin: SupabaseClient,
  business: Business,
  invitedBy: string,
  rawEmail: unknown
): Promise<InviteResult> {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) {
    return { ok: false, status: 422, error: "INVALID_INPUT", message: "That email address doesn't look right." };
  }

  const limited = await rateLimit(admin, "invite:email", email, 3, 3600);
  if (!limited.allowed) {
    return { ok: false, status: 429, error: "RATE_LIMITED", message: "That address was invited a few times already. Try again in an hour." };
  }

  const { data: existing } = await admin
    .from("staff_invites")
    .select("id,accepted_at")
    .eq("business_id", business.id)
    .eq("email", email)
    .maybeSingle();
  if (existing?.accepted_at) {
    return { ok: false, status: 409, error: "ALREADY_MEMBER", message: "That person is already on your staff." };
  }
  let createdInvite = false;
  if (!existing) {
    const { error } = await admin.from("staff_invites").insert({ business_id: business.id, email, invited_by: invitedBy });
    if (error) {
      console.error("invite insert", error.code, error.message);
      return { ok: false, status: 500, error: "INTERNAL", message: "Something went wrong. Please try again." };
    }
    createdInvite = true;
  }

  await admin.auth.admin.createUser({ email, email_confirm: true });
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (linkError || !link?.properties?.hashed_token) {
    console.error("invite link", linkError?.message);
    if (createdInvite) await admin.from("staff_invites").delete().eq("business_id", business.id).eq("email", email);
    return { ok: false, status: 500, error: "INTERNAL", message: "Something went wrong. Please try again." };
  }

  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  const needsPassword = !link.user?.last_sign_in_at;
  const data: StaffInviteMailData = {
    businessName: business.name,
    needsPassword,
    actionUrl: needsPassword
      ? `${base}/auth/confirm?token_hash=${encodeURIComponent(link.properties.hashed_token)}&type=recovery`
      : `${base}/login`,
  };
  const emailed = await notify(admin, {
    businessId: business.id,
    to: email,
    template: "staff_invite",
    data: { ...data },
  });
  return { ok: true, emailed };
}

/*
 * Turns pending invites for a signed-in, email-confirmed user into staff
 * memberships. Runs when the dashboard loads.
 */
export async function claimInvites(admin: SupabaseClient, userId: string, email: string): Promise<void> {
  const { data } = await admin
    .from("staff_invites")
    .select("id,business_id")
    .eq("email", email.toLowerCase())
    .is("accepted_at", null);
  for (const inv of (data ?? []) as { id: string; business_id: string }[]) {
    const { error } = await admin
      .from("business_members")
      .upsert({ business_id: inv.business_id, user_id: userId, role: "staff" }, { onConflict: "business_id,user_id", ignoreDuplicates: true });
    if (error) {
      console.error("claim membership", error.message);
      continue;
    }
    await admin.from("staff_invites").update({ accepted_at: new Date().toISOString() }).eq("id", inv.id);
  }
}

export type RevokeResult = { ok: true } | { ok: false; status: number; error: string; message: string };

/* Access ends at once: every policy and route checks membership. */
export async function revokeStaff(
  admin: SupabaseClient,
  business: Business,
  kind: unknown,
  id: unknown
): Promise<RevokeResult> {
  if (typeof id !== "string" || !id) return { ok: false, status: 422, error: "INVALID_INPUT", message: "Unknown person." };

  if (kind === "invite") {
    const { data } = await admin.from("staff_invites").delete().eq("id", id).eq("business_id", business.id).select("id");
    return data && data.length > 0
      ? { ok: true }
      : { ok: false, status: 404, error: "NOT_FOUND", message: "We couldn't find that invite." };
  }

  if (kind === "member") {
    const { data: member } = await admin
      .from("business_members")
      .select("role")
      .eq("business_id", business.id)
      .eq("user_id", id)
      .maybeSingle();
    if (!member) return { ok: false, status: 404, error: "NOT_FOUND", message: "We couldn't find that person." };
    if (member.role !== "staff") {
      return { ok: false, status: 409, error: "INVALID_TRANSITION", message: "Owners can't be removed here." };
    }
    const { error } = await admin.from("business_members").delete().eq("business_id", business.id).eq("user_id", id);
    if (error) {
      console.error("revoke", error.message);
      return { ok: false, status: 500, error: "INTERNAL", message: "Something went wrong. Please try again." };
    }
    const { data: user } = await admin.auth.admin.getUserById(id);
    if (user?.user?.email) {
      await admin.from("staff_invites").delete().eq("business_id", business.id).eq("email", user.user.email.toLowerCase());
    }
    return { ok: true };
  }

  return { ok: false, status: 422, error: "INVALID_INPUT", message: "Unknown request." };
}

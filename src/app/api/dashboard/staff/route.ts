import { NextResponse } from "next/server";
import { apiError, readJson, requireOwner } from "@/lib/dashboard/api";
import { inviteStaff, revokeStaff } from "@/lib/staff/invites";
import { createAdminClient } from "@/lib/supabase/admin";

/* POST: invite a staff member by email (owner only). */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");
  const admin = createAdminClient();
  const owner = await requireOwner(admin, body.businessSlug);
  if (owner instanceof Response) return owner;

  const result = await inviteStaff(admin, owner.business, owner.userId, body.email);
  if (!result.ok) return apiError(result.status, result.error, result.message, { field: "email" });
  return NextResponse.json({ ok: true, emailed: result.emailed }, { status: 201 });
}

/* DELETE: revoke a staff member or a pending invite (owner only). */
export async function DELETE(request: Request) {
  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");
  const admin = createAdminClient();
  const owner = await requireOwner(admin, body.businessSlug);
  if (owner instanceof Response) return owner;

  const result = await revokeStaff(admin, owner.business, body.kind, body.id);
  return result.ok ? NextResponse.json({ ok: true }) : apiError(result.status, result.error, result.message);
}

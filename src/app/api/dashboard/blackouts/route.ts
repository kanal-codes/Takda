import { NextResponse } from "next/server";
import { formatRange } from "@/lib/booking/range";
import { apiError, readJson, requireOwner } from "@/lib/dashboard/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { blackoutRange } from "@/lib/venue/blackout";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* POST: add a closure for the whole venue or one resource. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");

  const admin = createAdminClient();
  const owner = await requireOwner(admin, body.businessSlug);
  if (owner instanceof Response) return owner;

  const range = blackoutRange(
    {
      fromDate: String(body.fromDate ?? ""),
      toDate: String(body.toDate ?? ""),
      allDay: body.allDay !== false,
      startTime: typeof body.startTime === "string" ? body.startTime : undefined,
      endTime: typeof body.endTime === "string" ? body.endTime : undefined,
    },
    owner.business.timezone
  );
  if (!range.ok) return apiError(422, "INVALID_INPUT", range.message, { field: range.field });

  let resourceId: string | null = null;
  if (body.resourceId !== null && body.resourceId !== undefined && body.resourceId !== "") {
    if (typeof body.resourceId !== "string" || !UUID.test(body.resourceId)) {
      return apiError(422, "INVALID_INPUT", "Unknown item.", { field: "resourceId" });
    }
    const { data } = await admin
      .from("resources")
      .select("id")
      .eq("id", body.resourceId)
      .eq("business_id", owner.business.id)
      .maybeSingle();
    if (!data) return apiError(422, "INVALID_INPUT", "Unknown item.", { field: "resourceId" });
    resourceId = body.resourceId;
  }

  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 100) : "";
  const { data, error } = await admin
    .from("blackout_dates")
    .insert({
      business_id: owner.business.id,
      resource_id: resourceId,
      during: formatRange(range.start, range.end),
      reason: reason || null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("blackout insert", error.code, error.message);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  return NextResponse.json({ id: data.id }, { status: 201 });
}

/* DELETE: remove a closure by id. */
export async function DELETE(request: Request) {
  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");

  const admin = createAdminClient();
  const owner = await requireOwner(admin, body.businessSlug);
  if (owner instanceof Response) return owner;

  if (typeof body.id !== "string" || !UUID.test(body.id)) {
    return apiError(422, "INVALID_INPUT", "Unknown closure.", { field: "id" });
  }
  const { data, error } = await admin
    .from("blackout_dates")
    .delete()
    .eq("id", body.id)
    .eq("business_id", owner.business.id)
    .select("id");
  if (error) {
    console.error("blackout delete", error.code, error.message);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  if (!data || data.length === 0) return apiError(404, "NOT_FOUND", "We couldn't find that closure.");
  return NextResponse.json({ ok: true });
}

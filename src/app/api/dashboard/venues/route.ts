import { NextResponse } from "next/server";
import { apiError, readJson, requireUser } from "@/lib/dashboard/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateVenueConfig } from "@/lib/venue/config";
import { createVenue } from "@/lib/venue/save";

/* POST /api/dashboard/venues: create a venue; the creator becomes its owner. */
export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;

  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");

  const parsed = validateVenueConfig(body);
  if (!parsed.ok) return apiError(422, "INVALID_INPUT", parsed.errors[0].message, { errors: parsed.errors });

  const result = await createVenue(createAdminClient(), user.userId, parsed.value);
  if (!result.ok) {
    return result.code === "SLUG_TAKEN"
      ? apiError(409, "SLUG_TAKEN", result.message, { field: "slug" })
      : apiError(500, "INTERNAL", result.message);
  }
  return NextResponse.json({ slug: parsed.value.slug }, { status: 201 });
}

import { NextResponse } from "next/server";
import { apiError, readJson, requireOwner } from "@/lib/dashboard/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateVenueConfig } from "@/lib/venue/config";
import { updateVenue } from "@/lib/venue/save";

/* PUT /api/dashboard/venues/[slug]: owner saves the whole configuration. */
export async function PUT(request: Request, ctx: RouteContext<"/api/dashboard/venues/[slug]">) {
  const { slug } = await ctx.params;
  const admin = createAdminClient();
  const owner = await requireOwner(admin, slug);
  if (owner instanceof Response) return owner;

  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");

  const parsed = validateVenueConfig({ ...body, slug }, { slugRequired: false });
  if (!parsed.ok) return apiError(422, "INVALID_INPUT", parsed.errors[0].message, { errors: parsed.errors });

  const result = await updateVenue(admin, owner.business.id, parsed.value);
  return result.ok ? NextResponse.json({ ok: true }) : apiError(500, "INTERNAL", result.message);
}

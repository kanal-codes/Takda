import { NextResponse } from "next/server";
import { apiError, readJson, requireOwner } from "@/lib/dashboard/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { validatePaymentDetails } from "@/lib/venue/payment";

/* PUT /api/dashboard/venues/[slug]/payment: owner saves the payment details. */
export async function PUT(request: Request, ctx: RouteContext<"/api/dashboard/venues/[slug]/payment">) {
  const { slug } = await ctx.params;
  const admin = createAdminClient();
  const owner = await requireOwner(admin, slug);
  if (owner instanceof Response) return owner;

  const body = await readJson(request);
  if (!body) return apiError(400, "INVALID_BODY", "Request body must be valid JSON.");

  const parsed = validatePaymentDetails(body);
  if (!parsed.ok) {
    return apiError(422, "INVALID_INPUT", parsed.errors[0].message, { field: parsed.errors[0].path, errors: parsed.errors });
  }

  const { error } = await admin
    .from("businesses")
    .update({ payment_methods: parsed.value.methods, payment_notes: parsed.value.notes || null })
    .eq("id", owner.business.id);
  if (error) {
    console.error("payment details update", error.code, error.message);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  return NextResponse.json({ ok: true });
}

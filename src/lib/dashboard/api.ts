import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBusinessBySlug, roleIn, type Business } from "../booking/schedule";
import { getSessionUserId } from "../booking/session";

export function apiError(status: number, error: string, message: string, extra: object = {}) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/* Session user for a dashboard API route, or the error response to return. */
export async function requireUser(): Promise<{ userId: string } | Response> {
  const userId = await getSessionUserId();
  return userId ? { userId } : apiError(401, "UNAUTHENTICATED", "Please sign in.");
}

/* Owner of the venue named by slug, or the error response to return. */
export async function requireOwner(
  admin: SupabaseClient,
  slug: unknown
): Promise<{ userId: string; business: Business } | Response> {
  const user = await requireUser();
  if (user instanceof Response) return user;
  if (typeof slug !== "string" || !slug) return apiError(422, "INVALID_INPUT", "Missing venue.", { field: "businessSlug" });

  const business = await getBusinessBySlug(admin, slug);
  if (!business) return apiError(404, "NOT_FOUND", "We couldn't find that venue.");

  const role = await roleIn(admin, business.id, user.userId);
  if (!role) return apiError(403, "FORBIDDEN_NOT_MEMBER", "You don't have access to this venue.");
  if (role !== "owner") return apiError(403, "FORBIDDEN_NOT_OWNER", "Only the owner can do this.");
  return { userId: user.userId, business };
}

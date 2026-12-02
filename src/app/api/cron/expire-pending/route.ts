import { connection, NextResponse } from "next/server";
import { refuseUnlessCron } from "@/lib/jobs/cronAuth";
import { runExpirePending } from "@/lib/jobs/expirePending";
import { createAdminClient } from "@/lib/supabase/admin";

/* GET /api/cron/expire-pending: called every 15 minutes by pg_cron through pg_net (PRD 7.8). */
export async function GET(request: Request) {
  await connection();
  const refused = refuseUnlessCron(request);
  if (refused) return refused;
  return NextResponse.json(await runExpirePending(createAdminClient()));
}

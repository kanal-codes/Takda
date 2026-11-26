import { connection, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Doubles as the keep-alive ping target and a connection check.
export async function GET() {
  await connection(); // always run live, never prerender

  try {
    const supabase = createAdminClient();
    // Plain select, not HEAD: HEAD errors come back with an empty message.
    const { error } = await supabase.from("businesses").select("id").limit(1);

    if (error) {
      return NextResponse.json({ ok: false }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

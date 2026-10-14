import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * External uptime monitor endpoint. It checks a real database query so a
 * healthy Vercel deployment with an unavailable/paused Supabase project is
 * reported as unhealthy too. Never return provider details or credentials.
 */
async function checkDatabase() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return 503;
  }

  try {
    const { error } = await createAdminClient()
      .from("problems")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(5_000));

    if (error) throw error;
    return 200;
  } catch {
    return 503;
  }
}

export async function GET() {
  const status = await checkDatabase();
  return NextResponse.json(
    { status: status === 200 ? "ok" : "unhealthy" },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

// UptimeRobot's basic HTTP monitor uses HEAD. Run the same DB check without
// returning a body so the free HTTP monitor can use this endpoint directly.
export async function HEAD() {
  const status = await checkDatabase();
  return new NextResponse(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

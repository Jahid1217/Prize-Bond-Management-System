import { NextResponse } from "next/server";
import { createSupabaseAdmin, describeDatabaseError } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/session";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function protectedRoute(
  handler: (request: Request, db: ReturnType<typeof createSupabaseAdmin>, userId: string) => Promise<Response>,
) {
  return async (request: Request) => {
    try {
      if (request.method === "POST" && !request.headers.get("content-type")?.startsWith("application/json")) {
        return json({ error: "Send a JSON request." }, 415);
      }
      const user = await getSessionUser();
      if (!user) return json({ error: "Sign in to continue." }, 401);
      return await handler(request, createSupabaseAdmin(), user.id);
    } catch (error) {
      const databaseMessage = describeDatabaseError(error);
      if (databaseMessage) return json({ error: databaseMessage }, 503);
      if (error instanceof SyntaxError) return json({ error: "Invalid JSON request." }, 400);
      console.error("Prize Bond API failed", new URL(request.url).pathname, (error as { code?: string } | null)?.code);
      return json({ error: "The request could not be completed. Try again." }, 500);
    }
  };
}

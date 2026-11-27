import { NextResponse } from "next/server";
import { createSupabaseAdmin, createSupabaseAuth } from "@/lib/supabase/server";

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
      const auth = await createSupabaseAuth();
      const { data: { user }, error } = await auth.auth.getUser();
      if (error && error.status && error.status >= 500) {
        return json({ error: "Authentication is temporarily unavailable." }, 503);
      }
      if (!user || error) return json({ error: "Sign in to continue." }, 401);
      return await handler(request, createSupabaseAdmin(), user.id);
    } catch (error) {
      if (error instanceof SyntaxError) return json({ error: "Invalid JSON request." }, 400);
      console.error("Prize Bond API failed", new URL(request.url).pathname, error);
      return json({ error: "The request could not be completed. Try again." }, 500);
    }
  };
}

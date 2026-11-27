import { NextResponse } from "next/server";
import { createSupabaseAuth } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token_hash = url.searchParams.get("token_hash");
  if (token_hash) {
    const auth = await createSupabaseAuth();
    const { error } = await auth.auth.verifyOtp({ token_hash, type: "email" });
    if (!error) return NextResponse.redirect(new URL("/dashboard", url));
  }
  return NextResponse.redirect(new URL("/login?confirmation=failed", url));
}

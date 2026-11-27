import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseAdmin } from "@/lib/supabase/server";

const cookieName = "pbm_session";
const lifetime = 30 * 24 * 60 * 60;
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
type Database = ReturnType<typeof createSupabaseAdmin>;

async function sessionToken() {
  const token = (await cookies()).get(cookieName)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export async function getSessionUser(db?: Database): Promise<{ id: string; username: string } | null> {
  const token = await sessionToken();
  if (!token) return null;
  const { data, error } = await (db ?? createSupabaseAdmin()).from("app_sessions")
    .select("app_users!inner(id,username)").eq("token_hash", tokenHash(token))
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return (data?.app_users as unknown as { id: string; username: string } | null) ?? null;
}

export async function startSession(db: Database, userId: string) {
  const previous = await sessionToken();
  if (previous) await endSession(db);
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + lifetime * 1000);
  const { error } = await db.from("app_sessions").insert({
    token_hash: tokenHash(token), user_id: userId, expires_at: expires.toISOString(),
  });
  if (error) throw error;
  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires,
  });
}

export async function endSession(db?: Database) {
  const token = await sessionToken();
  if (token) {
    const { error } = await (db ?? createSupabaseAdmin()).from("app_sessions").delete().eq("token_hash", tokenHash(token));
    if (error) throw error;
  }
  (await cookies()).delete(cookieName);
}

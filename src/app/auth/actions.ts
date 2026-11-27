"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdmin, describeDatabaseError } from "@/lib/supabase/server";
import { hashPassword, verifyPassword } from "@/lib/password";
import { endSession, startSession } from "@/lib/session";

export type AuthState = { error?: string };

const credentials = z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,32}$/, "Use 3–32 English letters, digits, or underscores for your username.").toLowerCase(),
  password: z.string().min(1, "Enter your password.").max(128),
});
const registration = credentials.extend({
  password: z.string().min(8, "Use at least 8 characters for your password.").max(128),
});

export async function submitAuth(mode: "login" | "register", _state: AuthState, form: FormData): Promise<AuthState> {
  const schema = mode === "register" ? registration : credentials;
  const parsed = schema.safeParse({ username: form.get("username"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { username, password } = parsed.data;

  try {
    const db = createSupabaseAdmin();
    const requestHeaders = await headers();
    const ip = requestHeaders.get("x-vercel-forwarded-for") ?? "local";
    const source = createHash("sha256").update(ip).digest("hex");
    const key = mode === "login" ? `login:${username}` : `register:${source}`;
    const { data: allowed, error: limitError } = await db.rpc("consume_app_auth_attempt", { p_key: key });
    if (limitError) throw limitError;
    if (!allowed) return { error: "Too many attempts. Wait up to 15 minutes and try again." };

    if (mode === "register") {
      const { data, error } = await db.from("app_users").insert({
        username, password_hash: await hashPassword(password),
      }).select("id").single();
      if (error?.code === "23505") return { error: "That username is already taken." };
      if (error) throw error;
      await startSession(db, data.id);
    } else {
      const { data, error } = await db.from("app_users").select("id,password_hash").eq("username", username).maybeSingle();
      if (error) throw error;
      if (!(await verifyPassword(password, data?.password_hash)) || !data) return { error: "The username or password is incorrect." };
      await startSession(db, data.id);
    }
  } catch (error) {
    const databaseMessage = describeDatabaseError(error);
    if (databaseMessage) return { error: databaseMessage };
    const code = (error as { code?: string } | null)?.code;
    console.error("Account action failed", code ?? "unknown error");
    return { error: "Could not complete the request. Try again." };
  }
  redirect("/dashboard");
}

export async function logout(): Promise<AuthState> {
  try {
    await endSession();
  } catch {
    return { error: "Could not sign out. Try again." };
  }
  redirect("/login");
}

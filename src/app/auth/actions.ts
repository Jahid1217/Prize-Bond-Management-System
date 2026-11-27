"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAuth } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const credentials = z.object({
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(128),
});
const registration = credentials.extend({
  name: z.string().trim().min(2, "Enter your full name.").max(100),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(128),
  confirm: z.string(),
}).refine(value => value.password === value.confirm, { message: "Passwords must match." });

export async function submitAuth(mode: "login" | "register", _state: AuthState, form: FormData): Promise<AuthState> {
  const input = {
    email: String(form.get("email") ?? "").trim(),
    password: form.get("password"),
    name: form.get("name"),
    confirm: form.get("confirm"),
  };
  if (mode === "register") {
    const parsed = registration.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const auth = await createSupabaseAuth();
    const { data, error } = await auth.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { data: { full_name: parsed.data.name } },
    });
    if (error?.code === "user_already_exists" || error?.code === "email_exists") {
      return { message: "If this email is already registered, sign in. Otherwise, check your inbox for a confirmation link." };
    }
    if (error) return { error: error.status && error.status < 500 ? error.message : "Registration is temporarily unavailable." };
    if (data.session) redirect("/dashboard");
    return { message: "Check your inbox for a confirmation link. If you already registered, sign in instead." };
  }

  const parsed = credentials.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const auth = await createSupabaseAuth();
  const { error } = await auth.auth.signInWithPassword(parsed.data);
  if (error) return {
    error: error.code === "email_not_confirmed" ? "Confirm your email before signing in."
      : error.code === "invalid_credentials" ? "The email or password is incorrect."
      : "Sign-in is temporarily unavailable. Try again shortly.",
  };
  redirect("/dashboard");
}

export async function logout(_state: AuthState): Promise<AuthState> {
  const auth = await createSupabaseAuth();
  const { error } = await auth.auth.signOut({ scope: "local" });
  if (error) return { error: "Could not sign out. Try again." };
  redirect("/login");
}

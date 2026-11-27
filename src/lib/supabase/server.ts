import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseServiceKey } from "./config";

export class SupabaseConfigurationError extends Error {}

export function describeDatabaseError(error: unknown) {
  if (error instanceof SupabaseConfigurationError) return error.message;
  const failure = error as { code?: string; message?: string } | null;
  if (["PGRST202", "PGRST204", "PGRST205", "42P01", "42703"].includes(failure?.code ?? "")) {
    return "The database schema is incomplete. Apply the Supabase migrations listed in the README.";
  }
  if (["42501", "PGRST301", "PGRST302", "PGRST303"].includes(failure?.code ?? "") ||
      /invalid api key/i.test(failure?.message ?? "")) {
    return "The database rejected the server credentials. Check that the project URL and secret key belong to the same Supabase project.";
  }
  if (/fetch failed|timeout|timed out|aborted/i.test(failure?.message ?? "")) {
    return "The app could not reach the database. Check the connection and try again.";
  }
  return null;
}

export function createSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url) throw new SupabaseConfigurationError("Set the Supabase project URL for the database.");
  if (key?.startsWith("sb_publishable_")) {
    throw new SupabaseConfigurationError("SUPABASE_SERVICE_ROLE_KEY contains a publishable key. Use the secret key (sb_secret_…) from Supabase → Settings → API Keys.");
  }
  if (!key || !isSupabaseServiceKey(key)) {
    throw new SupabaseConfigurationError("Set SUPABASE_SERVICE_ROLE_KEY to the project's Supabase secret or legacy service-role key.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch(input, init) {
        const timeout = AbortSignal.timeout(15_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal });
      },
    },
  });
}

import { redirect } from "next/navigation";
import BondManager from "@/components/bond-manager";
import { createSupabaseAuth } from "@/lib/supabase/server";

export default async function Dashboard() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <main className="auth-screen"><div className="auth-box"><h1>Connect Supabase</h1><p className="muted">Set the environment variables and apply the migrations using the project README.</p></div></main>;
  }
  const auth = await createSupabaseAuth();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/login");
  const name = user.user_metadata?.full_name;
  return <BondManager name={typeof name === "string" && name.trim() ? name.trim().slice(0, 100) : user.email ?? "Account"} />;
}

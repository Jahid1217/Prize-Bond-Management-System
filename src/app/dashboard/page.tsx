import Link from "next/link";
import { redirect } from "next/navigation";
import BondManager from "@/components/bond-manager";
import { getSessionUser } from "@/lib/session";
import { describeDatabaseError } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  let user;
  try {
    user = await getSessionUser();
  } catch (error) {
    const message = describeDatabaseError(error) ?? "Try again to check your session.";
    return <main className="auth-screen"><div className="auth-box"><h1>Could not load your session</h1><p className="muted">{message}</p><Link className="mt-4 inline-block" href="/dashboard">Try again</Link></div></main>;
  }
  if (!user) redirect("/login");
  return <BondManager name={user.username} />;
}

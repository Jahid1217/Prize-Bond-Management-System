"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitAuth } from "@/app/auth/actions";

export default function AuthForm({ register = false, confirmationFailed = false }: {
  register?: boolean;
  confirmationFailed?: boolean;
}) {
  const [state, action, busy] = useActionState(submitAuth.bind(null, register ? "register" : "login"), {});
  return <main className="auth-screen">
    <div className="auth-box">
      <div className="brand"><span className="brand-mark" aria-hidden="true">P</span><span>Prize Bond Manager</span></div>
      <h1>{register ? "Create your account" : "Sign in"}</h1>
      <p className="muted">{register ? "Create an account to access the shared prize bond database." : "Access the shared prize bond database."}</p>
      {confirmationFailed && <p className="form-error" role="alert">This confirmation link is invalid or expired.</p>}
      <form action={action} className="form-stack">
        {register && <label>Full name<input className="field" name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>}
        <label>Email address<input className="field" type="email" name="email" autoComplete="email" required maxLength={254} /></label>
        <label>Password<input className="field" type="password" name="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 8 : undefined} maxLength={128} /></label>
        {register && <label>Confirm password<input className="field" type="password" name="confirm" autoComplete="new-password" required minLength={8} maxLength={128} /></label>}
        <button className="btn" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
        {state.message && <p className="form-success" role="status">{state.message}</p>}
      </form>
      <p className="muted mt-5">{register ? "Already registered?" : "New here?"} <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
    </div>
  </main>;
}

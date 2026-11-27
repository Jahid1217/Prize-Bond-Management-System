"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitAuth } from "@/app/auth/actions";

export default function AuthForm({ register = false }: { register?: boolean }) {
  const [state, action, busy] = useActionState(submitAuth.bind(null, register ? "register" : "login"), {});
  return <main className="auth-screen">
    <div className="auth-box">
      <div className="brand"><span className="brand-mark" aria-hidden="true">P</span><span>Prize Bond Manager</span></div>
      <h1>{register ? "Create your account" : "Sign in"}</h1>
      <p className="muted">{register ? "Create an account to access the shared prize bond database." : "Access the shared prize bond database."}</p>
      <form action={action} className="form-stack">
        <label>Username<input className="field" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}" /></label>
        <label>Password<input className="field" type="password" name="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 8 : undefined} maxLength={128} /></label>
        <button className="btn" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
      </form>
      <p className="muted mt-5">{register ? "Already registered?" : "New here?"} <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
    </div>
  </main>;
}

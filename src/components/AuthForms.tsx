"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, signup, type FormState } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={action} className="stack">
      {state?.error && <div className="alert alert-error" role="alert">{state.error}</div>}
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="small muted">
        New here? <Link className="link" href="/signup">Create an account</Link>
      </p>
    </form>
  );
}

export function SignupForm({ firstUser }: { firstUser: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signup, undefined);
  return (
    <form action={action} className="stack">
      {firstUser && (
        <div className="alert alert-info">You are the first person here, so this account becomes the administrator.</div>
      )}
      {state?.error && <div className="alert alert-error" role="alert">{state.error}</div>}
      <div className="field">
        <label htmlFor="name">Full name</label>
        <input className="input" id="name" name="name" autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="department">Department</label>
        <input className="input" id="department" name="department" placeholder="e.g. Sales" />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
        <span className="xs faint">At least 12 characters, with letters and numbers.</span>
      </div>
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="small muted">
        Already have an account? <Link className="link" href="/login">Sign in</Link>
      </p>
    </form>
  );
}

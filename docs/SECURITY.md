# Security model

## Implemented

**Authentication and sessions**
- Email and password sign-in. Passwords hashed with bcrypt (cost 12), minimum 12 characters with letters and numbers.
- Account lockout for 15 minutes after 5 failed attempts. Unknown emails take the same time as wrong passwords, so attackers can't discover accounts.
- Session tokens: 256-bit random, stored only as a SHA-256 hash in the database, sent in an `HttpOnly`, `Secure` (in production), `SameSite=Lax` cookie, expiring after 8 hours.
- Sign-up can be limited to company domains with `ALLOWED_SIGNUP_DOMAINS`. The first account becomes admin.
- Changing someone's role or deactivating them signs them out everywhere.

**Authorisation**
- Three roles: employee, agent, admin. Checked on the server in every page and every server action, never only in the browser.
- Employees only see their own tickets and conversations, and never see internal notes or agent-only knowledge.
- Four-eyes: you can't approve your own change, publish or request (unless you are the only staff member).

**AI safety**
- Agents *read* through narrow tools; they *write* only through published workflows built from a fixed action catalogue. The runtime refuses unknown actions.
- The Assistant only proposes actions. The employee confirms each one.
- Ticket text, KB content and tool results are treated as data, and prompts tell the model to ignore instructions inside them (prompt-injection hardening).
- Knowledge retrieval is permission-aware.
- Every AI reply, triage, suggestion, compile and run is logged with the model used.
- Server-side refusal fallback is on.

**Audit**
- Append-only audit log. A database trigger blocks `UPDATE` and `DELETE` on `audit_events`.
- Export as OCSF-style JSON (admin only) for your SIEM.

**Platform**
- Security headers on every response: HSTS, CSP (`frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `nosniff`, strict referrer and permissions policies. `X-Powered-By` removed.
- Server actions get Next.js's built-in origin check (CSRF protection).
- All database access goes through a parameterised ORM (no string-built SQL).
- Secrets only in environment variables; `.env*` is git-ignored. The scheduled agent endpoint requires `CRON_SECRET` (constant-time compare).
- CI runs type checks, tests, a production build and `npm audit` on every pull request. Dependabot keeps dependencies current.

## Known gaps (planned, in priority order)

1. **Two-factor authentication** (TOTP) and **SSO** (Microsoft Entra ID / Okta via OIDC). Until then, enforce strong passwords and limit sign-up domains.
2. **Email verification and self-service password reset** (needs an email provider such as Resend).
3. **Step-up MFA** for privileged actions (PRD FR-7.2).
4. **Rate limiting** on sign-in and the Assistant at the edge (Vercel Firewall rules or Upstash).
5. **Strict CSP with nonces** (today `script-src` allows inline scripts, which Next.js needs without a nonce setup).
6. **SIEM streaming** (today: export file).

## Reporting a vulnerability

Email the repository owner privately. Don't open a public issue.

# Deploy, run and operate Lycans.ai securely

## The recommendation, in one paragraph

Host the app on **Vercel** and the database on **Neon** (managed Postgres), keep code on **GitHub** with protected `main`, and keep every secret in Vercel's encrypted environment variables. This gives you HTTPS everywhere, encrypted storage, automatic security patching of servers, preview deployments for every pull request, and point-in-time database restore, with nothing for you to patch or babysit. It is the most secure option *for a small team without a dedicated operations engineer*, because most real breaches come from unpatched servers and misconfiguration, and this setup removes both.

| Choice | Recommended | Why | Rough cost |
|---|---|---|---|
| App hosting | **Vercel** (Pro for business use) | Managed HTTPS/TLS, DDoS protection, isolated serverless functions, no servers to patch, instant rollback | Free (Hobby, non-commercial) or about $20/user/month (Pro) |
| Database | **Neon Postgres** | Encrypted at rest and in transit, automatic backups, point-in-time restore, branch per preview | Free tier to start, then usage-based |
| Code | **GitHub** private repo | Branch protection, required checks, secret scanning, Dependabot | Free |
| AI | **Anthropic API** | Official SDK, spend limits, key rotation | Pay per use |
| Region | Same region for app and DB, e.g. Vercel `iad1` + Neon `us-east-1`, or `fra1` + `eu-central-1` for EU data | Lower latency, simpler data residency | — |

**When to move elsewhere:** if a customer requires private networking, your own cloud account, or certifications tied to your infrastructure, move to **Azure Container Apps + Azure Database for PostgreSQL** (best if you use Microsoft 365/Entra) or **AWS App Runner/ECS + RDS**. The app is a standard Node.js server with a Postgres URL, so it moves without code changes (`npm run build && npm start`).

### Could we use Rust?

It's possible but I don't recommend it now. A Rust backend (Axum + SQLx) is fast and memory-safe, but for a web app like this the real security risks are authentication, permissions, secrets and configuration, and Rust doesn't change those. It would roughly double build time, the screens would still need TypeScript, and Anthropic has no official Rust SDK, so the agents would be hand-written HTTP calls. Revisit Rust later for a specific hot path, for example a high-volume connector ingestion worker.

---

## Step by step: first deployment (about 30 minutes)

You'll do these steps in your browser. I've marked the exact buttons.

### Step 1. Create the database on Neon

1. Go to **https://neon.tech**, sign up with GitHub.
2. **Create project** → name `lycans` → Postgres version: latest → Region: choose the one nearest your users.
3. On the dashboard, click **Connect**, choose **Pooled connection**, and copy the connection string. It looks like
   `postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`
   Keep `sslmode=require`: it forces encryption.
4. Optional but recommended: in **Settings → IP Allow**, you can later restrict access (Neon Scale plan).

### Step 2. Import the repo into Vercel

1. Go to **https://vercel.com**, sign up with GitHub.
2. **Add New… → Project** → pick `DeeYDee/Lycans` → **Import**.
3. Framework: Next.js (auto-detected). Leave build settings as they are: `vercel.json` already runs database migrations before each build.
4. Before clicking Deploy, open **Environment Variables** and add (tick **Sensitive** on each, and select **Production**):

| Name | Value |
|---|---|
| `DATABASE_URL` | the Neon string from Step 1 |
| `ANTHROPIC_API_KEY` | your production key (see `ANTHROPIC_API_KEY.md`) |
| `CRON_SECRET` | a long random string. On a Mac/Linux terminal: `openssl rand -hex 32`. Or use a password manager to generate 40 random characters |
| `ALLOWED_SIGNUP_DOMAINS` | your company email domain, e.g. `yourcompany.com`, so strangers can't sign up |

5. Click **Deploy**. Wait for the green tick.
6. In **Settings → Functions**, set the region to match your Neon region.
7. Preview deployments (one per pull request) need their own database so tests never touch real data. Recommended: Vercel → **Integrations → Neon** → connect your project. It creates a throwaway database branch for each preview automatically. Without it, previews show an error page, which is safe but less useful.

### Step 3. Create your admin account immediately

Open your new site and go to `/signup`. **The first account created becomes the administrator**, so do this right after the first deploy. Then invite colleagues to sign up, and promote agents in **Governance → Roles & access**.

Do **not** load demo data into production. (`npm run db:seed` refuses to unless forced.)

### Step 4. Lock things down (10 minutes)

- **Vercel → Settings → Deployment Protection**: turn on **Vercel Authentication** for *Preview* deployments, so only your team can open preview links.
- **Vercel → Settings → Security**: confirm "Build logs and source protection" is on.
- **Neon**: enable **two-factor authentication** on your Neon account.
- **Vercel, GitHub, Anthropic, Neon**: turn on **2FA** for all four accounts. This is the single most important step.
- **GitHub**: set up branch protection (see `GIT_GUIDE.md`).
- **Custom domain** (optional): Vercel → Settings → Domains → add `lycans.yourcompany.com`. HTTPS certificates are automatic.

---

## Operating it

### Daily and weekly

| What | Where | How often |
|---|---|---|
| Check errors | Vercel → Project → **Logs** (filter by "Error") | Daily at first, then weekly |
| Check health | Open `https://your-site/api/health` (returns `{"ok":true}`) or add it to a free uptime monitor such as UptimeRobot or Better Stack | Automatic, every 5 minutes |
| Review AI usage and cost | console.anthropic.com → Usage | Weekly |
| Review the audit log | Lycans → Governance → Audit log (or Export OCSF JSON for your SIEM) | Weekly |
| Merge Dependabot updates | GitHub → Pull requests | Weekly, after CI is green |

### The background agent schedule

`vercel.json` runs the Signals agent once a day at 08:00 UTC (the limit on Vercel's Hobby plan). On Pro you can run it hourly: change the schedule to `"0 * * * *"`. Agents can also run it any time from **Signals → Run background agent now**.

### Backups and restore

Neon keeps a restore history automatically (length depends on plan). To recover from a mistake: Neon → **Branches → Restore** to a point in time, or create a branch from that time, check it, then point `DATABASE_URL` at it.

Monthly, test that a restore works. An untested backup isn't a backup.

### Rolling back a bad release

Vercel → **Deployments** → pick the last good one → **⋯ → Promote to Production**. Takes seconds. Then fix forward in a new pull request.

### Rotating secrets (every 90 days, or immediately if leaked)

1. Create the new value (new Anthropic key, new `CRON_SECRET`, or Neon → **Reset password**).
2. Update it in Vercel → Settings → Environment Variables.
3. Redeploy (Deployments → latest → Redeploy).
4. Delete the old value at the source.

### Updating the database schema

Change `src/db/schema.ts`, run `npm run db:generate` to create a migration in `drizzle/`, commit both, open a pull request. Vercel applies migrations automatically on the next production deploy.

---

## Security checklist before real users

- [ ] 2FA on GitHub, Vercel, Neon and Anthropic
- [ ] `ALLOWED_SIGNUP_DOMAINS` set to your company domain
- [ ] Your admin account created; no demo data in production
- [ ] Anthropic monthly spend limit set
- [ ] `main` branch protected, CI required
- [ ] Preview deployments protected
- [ ] Uptime monitor on `/api/health`
- [ ] Calendar reminders: key rotation (90 days), restore test (monthly)

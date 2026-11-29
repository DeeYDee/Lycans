# Lycans.ai

AI-native IT service management (ITSM). Employees get answers and requests done by an AI Assistant. Agents work one queue with an AI Copilot, and every change runs through reviewed, deterministic workflows with a full audit trail.

Built from the UI PRD "AI-native service management built from the winning Console and Serval components". This first release covers **ITSM only**. HR and Finance workspaces come later.

## What's in this release

| Area (PRD screen) | What works today |
|---|---|
| **S1 Operations Home** | KPI tiles (autonomous resolution %, open, SLA at risk, signals, approvals), 14-day AI vs human chart, channel split, "Needs you" with one-click approvals, SLA watch |
| **S2 Service Desk** | Incidents, service requests, problems and changes on one data model. Queue views, SLA timers (amber at 25% left, red at breach), assignment groups, internal notes, link incidents to problems, raise a change from a problem, CAB approval and change calendar |
| **S3 Assistant** | Web chat in the Employee Portal. Answers from permitted knowledge with sources, looks up the employee's tickets and devices, proposes published workflows with a Confirm button, opens tickets and hands off with the transcript |
| **S4 Context Graph** | People, devices and app access with source and freshness. Workflow grants appear instantly |
| **S5 Workflow Studio** | Plain English compiles into steps from a fixed action catalogue, plus readable TypeScript. Visual steps, code and diff tabs, sandbox test, submit for review, four-eyes publish gate, versioning, deprecate |
| **S7 Signals** | Background agent clusters incidents into multi-user problems, proposes a fix and rollback. Approve to open a Problem, link the incidents and notify everyone affected |
| **S9 Governance** | Roles (employee, agent, admin), user activation, approvals and publish gate, append-only audit log, OCSF JSON export for a SIEM, AI controls |
| **S10 Employee Portal** | Ask box, request catalogue, report a problem, my requests with live status, my devices and apps |
| **Knowledge base** | Articles with "everyone" or "agents only" visibility. The Assistant never shows agent-only content to employees |

Not yet built (planned, see `docs/ROADMAP.md`): Slack and Teams intake, live Okta/Jamf/Intune connectors, Connector Hub and API Builder (S8), Opportunity Miner (S6), step-up MFA and SSO, HR and Finance workspaces.

## The AI agents

All agents call Claude through the official Anthropic SDK. With no API key the app still runs, and the agents show as "off".

| Agent | What it does | Guardrail |
|---|---|---|
| **Assistant** | Tool-using agent for employees: searches permitted KB, reads their tickets, devices and the request catalogue, proposes workflows, opens tickets | Can only *propose* changes. The employee presses Confirm, then a published workflow runs |
| **Triage** | Classifies each new incident/request: type, priority, category, group, linked KB, with a confidence score | Only applies its result while the ticket is untouched by a human. Always leaves an internal note explaining why |
| **Copilot** | Drafts a reply grounded in KB and similar tickets, suggests a workflow and next steps | The agent edits and sends. Sources shown under "Why I think this" |
| **Workflow Builder** | Compiles an English SOP into steps using only the action catalogue, and asks clarifying questions | Unknown actions are refused at runtime. Publishing needs a passing sandbox test and a second person |
| **Signals** | Background agent that spots multi-user incidents and proposes a fix | Nothing is applied without a human approval, and it's logged |

Every agent action is written to the audit log with the model that produced it.

## Run it on your computer (about 5 minutes)

You need [Node.js 22 LTS](https://nodejs.org). Nothing else: a local database is built in.

```bash
npm install
cp .env.example .env.local      # then paste your Anthropic key into .env.local (optional)
npm run setup                   # creates the database and loads demo data; prints a demo password
npm run dev                     # open http://localhost:3000
```

Demo accounts (password printed by `npm run setup`):

| Role | Email |
|---|---|
| Admin | morgan@lycans.example |
| Agent | alex@lycans.example |
| Employee | emma@lycans.example |

To start fresh, delete the `.data` folder and run `npm run setup` again.

## Guides

- [Get and store your Anthropic API key](docs/ANTHROPIC_API_KEY.md)
- [Deploy securely (Vercel + Neon) and operate it](docs/DEPLOYMENT.md)
- [Git and GitHub, step by step](docs/GIT_GUIDE.md)
- [Security model](docs/SECURITY.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Roadmap](docs/ROADMAP.md)

## Tech stack

Next.js 16 (App Router, server actions) and TypeScript, PostgreSQL with Drizzle ORM (embedded PGlite for local dev, Neon in production), Anthropic SDK for the agents. No other runtime services.

```
src/
  app/            pages (app)/..., server actions, API routes
  components/     design-system components
  db/             schema and connection
  lib/ai/         the five agents
  lib/workflows/  action catalogue, deterministic engine, code generator
drizzle/          SQL migrations (incl. the append-only audit trigger)
scripts/          migrate and seed
tests/            unit tests (npm test)
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Run locally with hot reload |
| `npm run setup` | Migrate the database and load demo data |
| `npm run db:migrate` | Apply database migrations only |
| `npm run typecheck` / `npm test` / `npm run build` | The checks CI runs on every pull request |

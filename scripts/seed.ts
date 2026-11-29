// Loads realistic demo data so you can try every screen.
// Usage:  npm run db:seed            (local embedded database)
//         DEMO_PASSWORD=... npm run db:seed -- --force   (a real Postgres; demo only!)
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { openDb } from "./db";
import * as s from "../src/db/schema";
import { generateTypeScript } from "../src/lib/workflows/codegen";
import { slaDue } from "../src/lib/itsm";

const H = 3600_000;
const D = 24 * H;
const ago = (ms: number) => new Date(Date.now() - ms);

async function main() {
  const force = process.argv.includes("--force");
  if ((process.env.DATABASE_URL || process.env.NODE_ENV === "production") && !force) {
    console.error("Refusing to load demo data into a real database. Re-run with --force if this is a demo environment.");
    process.exit(1);
  }
  const { db, migrate, close } = await openDb();
  await migrate();

  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.tickets);
  if (n > 0) {
    console.log("Demo data already loaded. Delete the .data folder to start fresh.");
    await close();
    return;
  }

  const password = process.env.DEMO_PASSWORD || `Demo-${randomBytes(6).toString("hex")}1`;
  const hash = await bcrypt.hash(password, 12);

  const people = [
    { email: "morgan@lycans.example", name: "Morgan Lee", role: "admin", department: "IT", title: "Head of IT" },
    { email: "alex@lycans.example", name: "Alex Rivera", role: "agent", department: "IT", title: "Service Desk Analyst" },
    { email: "sam@lycans.example", name: "Sam Patel", role: "agent", department: "IT", title: "Systems Engineer" },
    { email: "emma@lycans.example", name: "Emma Johnson", role: "employee", department: "Sales", title: "Account Executive" },
    { email: "noah@lycans.example", name: "Noah Kim", role: "employee", department: "Marketing", title: "Designer" },
    { email: "olivia@lycans.example", name: "Olivia Brown", role: "employee", department: "Finance", title: "Financial Analyst" },
    { email: "liam@lycans.example", name: "Liam Davis", role: "employee", department: "Sales", title: "Sales Manager" },
    { email: "ava@lycans.example", name: "Ava Wilson", role: "employee", department: "Engineering", title: "Software Engineer" },
  ] as const;

  const existingUsers = await db.select().from(s.users);
  const byEmail = new Map(existingUsers.map((u) => [u.email, u]));
  const u: Record<string, typeof s.users.$inferSelect> = {};
  for (const p of people) {
    const found = byEmail.get(p.email);
    u[p.email.split("@")[0]] = found ?? (await db.insert(s.users).values({ ...p, passwordHash: hash }).returning())[0];
  }

  // Context Graph: devices and apps
  const deviceRows: (typeof s.assets.$inferInsert)[] = [];
  const apps: Record<string, string[]> = {
    emma: ["Slack", "Google Workspace", "Salesforce", "Zoom"],
    noah: ["Slack", "Google Workspace", "Figma", "Adobe Creative Cloud"],
    olivia: ["Slack", "Google Workspace", "NetSuite", "Excel"],
    liam: ["Slack", "Google Workspace", "Salesforce", "Gong"],
    ava: ["Slack", "Google Workspace", "GitHub", "Datadog"],
    alex: ["Slack", "Google Workspace", "Lycans.ai"],
    sam: ["Slack", "Google Workspace", "Lycans.ai", "AWS Console"],
    morgan: ["Slack", "Google Workspace", "Lycans.ai"],
  };
  let serial = 4100;
  for (const [key, list] of Object.entries(apps)) {
    deviceRows.push({ ownerId: u[key].id, kind: "laptop", name: key === "noah" ? "MacBook Pro 16\"" : "MacBook Air 13\"", identifier: `C02-${serial++}`, source: "Jamf (demo)", lastSeenAt: ago(Math.random() * 6 * H) });
    deviceRows.push({ ownerId: u[key].id, kind: "phone", name: "iPhone 15", identifier: `IMEI-${serial++}`, source: "Intune (demo)", lastSeenAt: ago(Math.random() * 30 * H) });
    for (const a of list) deviceRows.push({ ownerId: u[key].id, kind: "app", name: a, source: "Okta (demo)", lastSeenAt: ago(Math.random() * 12 * H) });
  }
  await db.insert(s.assets).values(deviceRows);

  // Knowledge base
  const kb = await db
    .insert(s.kbArticles)
    .values([
      {
        title: "Connect to the company VPN",
        category: "Network",
        body: "1. Open the GlobalConnect VPN app from your menu bar.\n2. Enter portal vpn.lycans.example and sign in with your company email.\n3. Approve the MFA push on your phone.\n4. If you see 'Gateway certificate not trusted', quit the app, then reopen it and try again. If it persists, report it: it usually means the gateway certificate was just rotated.\nTroubleshooting: make sure your laptop date and time are correct and that you are on a working internet connection.",
        authorId: u.alex.id,
      },
      {
        title: "Reset your password",
        category: "Accounts",
        body: "1. Go to the sign-in page and choose 'Forgot password'.\n2. Enter your work email. You will get a reset link valid for 30 minutes.\n3. Choose a new password of at least 12 characters.\nIf you are locked out of MFA as well, ask the Assistant for 'password reset help' and the Identity team will verify you and reset it.",
        authorId: u.alex.id,
      },
      {
        title: "Set up multi-factor authentication (MFA)",
        category: "Accounts",
        body: "Install Okta Verify on your phone, then sign in at the company portal and follow the 'Set up MFA' prompt. Scan the QR code with the app. Keep at least two factors registered (push and a security key) so you are never locked out.",
        authorId: u.sam.id,
      },
      {
        title: "Request access to software",
        category: "Access",
        body: "Ask the Assistant or use 'Software access request' in the portal. Tell us the app name and your business reason. Most requests are approved by IT within one business day; licensed apps may need a manager's approval.",
        authorId: u.alex.id,
      },
      {
        title: "Outlook or Gmail not syncing",
        category: "Email",
        body: "1. Check the status page for an email outage.\n2. Quit and reopen the mail app.\n3. Remove and re-add your account if it still does not sync.\n4. On phones, make sure background app refresh is on.",
        authorId: u.sam.id,
      },
      {
        title: "Laptop replacement policy",
        category: "Hardware",
        body: "Laptops are replaced every 3 years, or sooner if damaged or underperforming. Request one with 'New laptop request'. Your manager or IT must approve. Back up your files to Google Drive before swapping devices.",
        authorId: u.morgan.id,
      },
      {
        title: "Connect to office Wi-Fi",
        category: "Network",
        body: "Employees use the 'Lycans-Corp' network and sign in with their company email (certificate-based, no password prompt on managed laptops). Guests use 'Lycans-Guest' with the code at reception.",
        authorId: u.alex.id,
      },
      {
        title: "Printer is offline",
        category: "Hardware",
        body: "Make sure you are on Lycans-Corp Wi-Fi, then remove and re-add the printer from System Settings > Printers. Floor printers are named by floor, e.g. 'Floor-3-East'.",
        authorId: u.alex.id,
      },
      {
        title: "Runbook: VPN gateway certificate rotation",
        category: "Network",
        visibility: "agents",
        body: "Internal. If many users report 'Gateway certificate not trusted' after a rotation, the intermediate certificate is usually missing from the gateway chain.\n1. Check the gateway's certificate chain.\n2. Re-upload the full chain (leaf + intermediate).\n3. Restart the portal service during a quiet window.\nRollback: restore the previous certificate bundle from the vault.",
        authorId: u.sam.id,
      },
    ])
    .returning();

  // Workflows (published)
  const wfDefs: { name: string; summary: string; category: string; description: string; requiresApproval: boolean; inputs: s.WorkflowInput[]; steps: s.WorkflowStep[] }[] = [
    {
      name: "Software access request",
      summary: "Requests access to an application, gets IT approval, then grants it and tells the requester.",
      category: "Access",
      description:
        "When an employee asks for access to an app, open a request for the Identity & Access team, ask an IT agent to approve, then grant the access, tell the employee it's ready and resolve the request.",
      requiresApproval: true,
      inputs: [
        { name: "app", label: "Which application?", required: true },
        { name: "reason", label: "What do you need it for?", required: true },
      ],
      steps: [
        { id: "s1", title: "Open request", action: "create_ticket", params: { type: "request", title: "Access to {{input.app}}", priority: "p3", assignment_group: "Identity & Access" } },
        { id: "s2", title: "Record business reason", action: "add_comment", params: { text: "Business reason: {{input.reason}}" } },
        { id: "s3", title: "IT approval", action: "request_approval", params: { approver_role: "agent" } },
        { id: "s4", title: "Grant access", action: "grant_app_access", params: { app: "{{input.app}}" } },
        { id: "s5", title: "Tell requester", action: "notify_requester", params: { message: "Your access to {{input.app}} is ready. It can take up to 10 minutes to appear." } },
        { id: "s6", title: "Resolve", action: "set_status", params: { status: "resolved" } },
      ],
    },
    {
      name: "Password reset help",
      summary: "Routes a locked-out employee to the Identity team for a verified password reset.",
      category: "Accounts",
      description: "When someone is locked out and self-service reset didn't work, open a P2 request for Identity & Access, add an internal note to verify identity by video call, and tell the requester what happens next.",
      requiresApproval: false,
      inputs: [{ name: "details", label: "What happened when you tried to sign in?", required: false }],
      steps: [
        { id: "s1", title: "Open request", action: "create_ticket", params: { type: "request", title: "Password reset for {{requester.name}}", priority: "p2", assignment_group: "Identity & Access" } },
        { id: "s2", title: "Verification note", action: "add_comment", params: { text: "Verify identity on a video call before resetting. Details from requester: {{input.details}}", internal: "true" } },
        { id: "s3", title: "Tell requester", action: "notify_requester", params: { message: "An identity specialist will contact you within 1 hour to verify you and reset your password." } },
      ],
    },
    {
      name: "New laptop request",
      summary: "Requests a replacement laptop with admin approval, then hands it to the Hardware team.",
      category: "Hardware",
      description: "When an employee needs a new laptop, open a request for Hardware, record the reason, require admin approval, then tell the requester the Hardware team will schedule the swap.",
      requiresApproval: true,
      inputs: [{ name: "reason", label: "Why do you need a new laptop?", required: true }],
      steps: [
        { id: "s1", title: "Open request", action: "create_ticket", params: { type: "request", title: "New laptop for {{requester.name}}", priority: "p3", assignment_group: "Hardware" } },
        { id: "s2", title: "Record reason", action: "add_comment", params: { text: "Reason: {{input.reason}}" } },
        { id: "s3", title: "Admin approval", action: "request_approval", params: { approver_role: "admin" } },
        { id: "s4", title: "Tell requester", action: "notify_requester", params: { message: "Approved. The Hardware team will contact you to schedule the swap. Please back up your files to Google Drive." } },
      ],
    },
  ];
  for (const w of wfDefs) {
    const code = generateTypeScript({ ...w, version: 1 });
    await db.insert(s.workflows).values({
      ...w,
      code,
      publishedCode: code,
      status: "published",
      version: 1,
      lastTestOk: true,
      employeeVisible: true,
      createdBy: u.sam.id,
      publishedBy: u.morgan.id,
      publishedAt: ago(10 * D),
    });
  }

  // Tickets: history for dashboards
  type T = typeof s.tickets.$inferInsert;
  const hist: { key: string; title: string; desc: string; cat: string; group: string; type: s.TicketType; pr: s.Priority; daysAgo: number; ai: boolean }[] = [
    { key: "emma", title: "How do I connect to VPN from home?", desc: "Working from home today, need VPN.", cat: "Network", group: "Network", type: "request", pr: "p4", daysAgo: 20, ai: true },
    { key: "noah", title: "Need Figma plugin access", desc: "Need the team library.", cat: "Access", group: "Identity & Access", type: "request", pr: "p3", daysAgo: 19, ai: true },
    { key: "olivia", title: "Excel crashes when opening large file", desc: "Every time I open the Q3 model Excel closes.", cat: "Software", group: "Applications", type: "incident", pr: "p3", daysAgo: 18, ai: false },
    { key: "liam", title: "Forgot password", desc: "Can't sign in.", cat: "Accounts", group: "Identity & Access", type: "request", pr: "p3", daysAgo: 17, ai: true },
    { key: "ava", title: "Datadog dashboard access", desc: "Need access to prod dashboards.", cat: "Access", group: "Identity & Access", type: "request", pr: "p3", daysAgo: 16, ai: false },
    { key: "emma", title: "Printer on floor 3 offline", desc: "Floor-3-East not printing.", cat: "Hardware", group: "End-User Computing", type: "incident", pr: "p4", daysAgo: 15, ai: true },
    { key: "noah", title: "Outlook not syncing on phone", desc: "Mail stopped syncing yesterday.", cat: "Email", group: "Applications", type: "incident", pr: "p3", daysAgo: 14, ai: true },
    { key: "olivia", title: "NetSuite report permissions", desc: "Can't see the AP aging report.", cat: "Access", group: "Applications", type: "request", pr: "p3", daysAgo: 13, ai: false },
    { key: "liam", title: "Set up MFA on new phone", desc: "Got a new phone, need MFA moved.", cat: "Accounts", group: "Identity & Access", type: "request", pr: "p3", daysAgo: 12, ai: true },
    { key: "ava", title: "Laptop battery swelling", desc: "Trackpad is lifting, battery looks swollen.", cat: "Hardware", group: "Hardware", type: "incident", pr: "p2", daysAgo: 11, ai: false },
    { key: "emma", title: "Salesforce is slow", desc: "Pages take 20 seconds to load.", cat: "Software", group: "Applications", type: "incident", pr: "p3", daysAgo: 10, ai: false },
    { key: "noah", title: "Guest Wi-Fi code", desc: "Client visiting, need guest Wi-Fi.", cat: "Network", group: "Network", type: "request", pr: "p4", daysAgo: 9, ai: true },
    { key: "olivia", title: "Password reset", desc: "Locked out after vacation.", cat: "Accounts", group: "Identity & Access", type: "request", pr: "p3", daysAgo: 8, ai: true },
    { key: "liam", title: "Gong recordings not uploading", desc: "Calls from yesterday missing.", cat: "Software", group: "Applications", type: "incident", pr: "p3", daysAgo: 7, ai: false },
    { key: "ava", title: "GitHub SSO error", desc: "SAML error when signing in to GitHub.", cat: "Access", group: "Identity & Access", type: "incident", pr: "p2", daysAgo: 6, ai: false },
    { key: "emma", title: "Zoom audio not working", desc: "Others can't hear me.", cat: "Software", group: "End-User Computing", type: "incident", pr: "p3", daysAgo: 5, ai: true },
    { key: "noah", title: "Adobe licence expired", desc: "Creative Cloud says my licence expired.", cat: "Access", group: "Identity & Access", type: "incident", pr: "p3", daysAgo: 4, ai: false },
    { key: "olivia", title: "How do I add a printer?", desc: "New to the office.", cat: "Hardware", group: "End-User Computing", type: "request", pr: "p4", daysAgo: 3, ai: true },
    { key: "liam", title: "Calendar invites duplicating", desc: "Every invite shows twice.", cat: "Email", group: "Applications", type: "incident", pr: "p3", daysAgo: 2, ai: false },
    { key: "ava", title: "Need more disk space on build VM", desc: "Disk at 95%.", cat: "Infrastructure", group: "Applications", type: "request", pr: "p3", daysAgo: 1, ai: false },
  ];
  const rows: T[] = hist.map((h, i) => {
    const created = ago(h.daysAgo * D + (i % 5) * H);
    const resolved = new Date(created.getTime() + (h.ai ? 2 * 60_000 : (3 + (i % 9)) * H));
    return {
      type: h.type,
      title: h.title,
      description: h.desc,
      category: h.cat,
      assignmentGroup: h.group,
      priority: h.pr,
      requesterId: u[h.key].id,
      assigneeId: h.ai ? null : i % 2 ? u.alex.id : u.sam.id,
      channel: h.ai ? "assistant" : i % 3 ? "web" : "email",
      status: "resolved",
      resolvedByAi: h.ai,
      createdAt: created,
      updatedAt: resolved,
      resolvedAt: resolved,
      slaDueAt: slaDue(h.type, h.pr, created),
    };
  });

  // Open work
  const open: T[] = [
    { type: "incident", title: "Salesforce dashboards not loading", description: "Since this morning the pipeline dashboard spins forever.", category: "Software", assignmentGroup: "Applications", priority: "p2", requesterId: u.liam.id, assigneeId: u.alex.id, status: "in_progress", channel: "web", createdAt: ago(5 * H), slaDueAt: slaDue("incident", "p2", ago(5 * H)) },
    { type: "request", title: "Access to Gong for new SDR", description: "Please give our new SDR access to Gong.", category: "Access", assignmentGroup: "Identity & Access", priority: "p3", requesterId: u.liam.id, status: "new", channel: "web", createdAt: ago(26 * H), slaDueAt: slaDue("request", "p3", ago(26 * H)) },
    { type: "incident", title: "Monitor flickering", description: "External monitor flickers on and off every few minutes.", category: "Hardware", assignmentGroup: "End-User Computing", priority: "p4", requesterId: u.olivia.id, status: "on_hold", channel: "email", createdAt: ago(3 * D), slaDueAt: slaDue("incident", "p4", ago(3 * D)) },
    // A developing multi-user incident for the Signals agent to find
    { type: "incident", title: "VPN says gateway certificate not trusted", description: "Can't connect to VPN since about 9am. Error: Gateway certificate not trusted. Restarted the app, same thing.", category: "Network", assignmentGroup: "Network", priority: "p3", requesterId: u.emma.id, status: "new", channel: "assistant", createdAt: ago(2.5 * H), slaDueAt: slaDue("incident", "p3", ago(2.5 * H)) },
    { type: "incident", title: "Cannot connect to VPN", description: "GlobalConnect shows a certificate warning and won't connect. Working from home and blocked.", category: "Network", assignmentGroup: "Network", priority: "p2", requesterId: u.ava.id, status: "new", channel: "web", createdAt: ago(1.8 * H), slaDueAt: slaDue("incident", "p2", ago(1.8 * H)) },
    { type: "incident", title: "VPN certificate error on laptop", description: "Getting 'certificate not trusted' when connecting to the VPN portal.", category: "Network", assignmentGroup: "Network", priority: "p3", requesterId: u.noah.id, status: "new", channel: "assistant", createdAt: ago(1.1 * H), slaDueAt: slaDue("incident", "p3", ago(1.1 * H)) },
    { type: "incident", title: "Outlook asking for password repeatedly", description: "Outlook keeps prompting for my password every 10 minutes.", category: "Email", assignmentGroup: "Applications", priority: "p3", requesterId: u.olivia.id, status: "new", channel: "web", createdAt: ago(40 * 60_000), slaDueAt: slaDue("incident", "p3", ago(40 * 60_000)) },
  ];
  const inserted = await db.insert(s.tickets).values([...rows, ...open]).returning();

  // Problem + changes
  const [problem] = await db
    .insert(s.tickets)
    .values({
      type: "problem",
      title: "Recurring Excel crashes on large finance models",
      description: "Several crashes traced to an add-in conflict. Workaround: disable the PDF add-in.",
      category: "Software",
      assignmentGroup: "Applications",
      priority: "p3",
      requesterId: u.sam.id,
      assigneeId: u.sam.id,
      status: "known_error",
      createdAt: ago(12 * D),
      slaDueAt: slaDue("problem", "p3", ago(12 * D)),
    })
    .returning();
  const excel = inserted.find((t) => t.title.startsWith("Excel crashes"));
  if (excel) await db.update(s.tickets).set({ problemId: problem.id }).where(sql`${s.tickets.id} = ${excel.id}`);

  const [chg1] = await db
    .insert(s.tickets)
    .values({
      type: "change",
      title: "Upgrade Wi-Fi controller firmware",
      description: "Apply vendor firmware 8.12 to fix roaming drops.",
      category: "Network",
      assignmentGroup: "Network",
      priority: "p3",
      requesterId: u.sam.id,
      assigneeId: u.sam.id,
      status: "awaiting_approval",
      risk: "medium",
      plannedStart: new Date(Date.now() + 3 * D),
      plannedEnd: new Date(Date.now() + 3 * D + 2 * H),
      rollbackPlan: "Re-flash firmware 8.11 from the controller backup.",
      createdAt: ago(1 * D),
      slaDueAt: slaDue("change", "p3", ago(1 * D)),
    })
    .returning();
  await db.insert(s.approvals).values({ kind: "change", targetId: chg1.id, title: chg1.title, requestedBy: u.sam.id, approverRole: "admin" });
  await db.insert(s.tickets).values({
    type: "change",
    title: "Rotate Okta signing certificate",
    description: "Annual rotation of the SAML signing certificate.",
    category: "Security",
    assignmentGroup: "Identity & Access",
    priority: "p2",
    requesterId: u.sam.id,
    assigneeId: u.sam.id,
    status: "scheduled",
    risk: "high",
    plannedStart: new Date(Date.now() + 6 * D),
    plannedEnd: new Date(Date.now() + 6 * D + H),
    rollbackPlan: "Re-activate the previous certificate in Okta (kept for 7 days).",
    createdAt: ago(5 * D),
    slaDueAt: slaDue("change", "p2", ago(5 * D)),
  });

  // Some conversation on open tickets
  const sf = inserted.find((t) => t.title === "Salesforce dashboards not loading");
  if (sf) {
    await db.insert(s.ticketComments).values([
      { ticketId: sf.id, authorId: u.liam.id, authorLabel: u.liam.name, body: "It's affecting my whole team's forecast call at 3pm." },
      { ticketId: sf.id, authorId: u.alex.id, authorLabel: u.alex.name, body: "Checking Salesforce status and your profile permissions now.", internal: false },
      { ticketId: sf.id, authorId: u.alex.id, authorLabel: u.alex.name, body: "No Salesforce incident posted. Might be the new dashboard filter.", internal: true },
    ]);
  }

  await db.insert(s.auditEvents).values({ actorType: "system", actorLabel: "seed", action: "system.seed", details: { kbArticles: kb.length, tickets: inserted.length + 3 } });

  console.log("\nDemo data loaded.\n");
  console.log("Sign in with any of these (same password for all):");
  for (const p of people) console.log(`  ${p.role.padEnd(9)} ${p.email}`);
  console.log(`\n  Password: ${password}\n`);
  await close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

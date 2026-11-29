import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type Role = "employee" | "agent" | "admin";
export type TicketType = "incident" | "request" | "problem" | "change";
export type Priority = "p1" | "p2" | "p3" | "p4";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<Role>().notNull().default("employee"),
    department: text("department").notNull().default("General"),
    title: text("title").notNull().default(""),
    active: boolean("active").notNull().default(true),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 hash of the cookie token. The raw token is never stored.
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent").notNull().default(""),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export type AiTriage = {
  summary: string;
  type: TicketType;
  priority: Priority;
  category: string;
  assignmentGroup: string;
  confidence: number;
  rationale: string;
  kbArticleIds: number[];
  model: string;
  at: string;
};

export const tickets = pgTable(
  "tickets",
  {
    id: serial("id").primaryKey(),
    type: text("type").$type<TicketType>().notNull().default("incident"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("new"),
    priority: text("priority").$type<Priority>().notNull().default("p3"),
    category: text("category").notNull().default("General"),
    assignmentGroup: text("assignment_group").notNull().default("Service Desk"),
    requesterId: integer("requester_id")
      .notNull()
      .references(() => users.id),
    assigneeId: integer("assignee_id").references(() => users.id),
    channel: text("channel").notNull().default("web"),
    slaDueAt: timestamp("sla_due_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedByAi: boolean("resolved_by_ai").notNull().default(false),
    problemId: integer("problem_id"),
    aiTriage: jsonb("ai_triage").$type<AiTriage>(),
    // Change-specific fields
    risk: text("risk"),
    plannedStart: timestamp("planned_start", { withTimezone: true }),
    plannedEnd: timestamp("planned_end", { withTimezone: true }),
    rollbackPlan: text("rollback_plan"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("tickets_status_idx").on(t.status),
    index("tickets_requester_idx").on(t.requesterId),
    index("tickets_type_idx").on(t.type),
  ],
);

export const ticketComments = pgTable(
  "ticket_comments",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorId: integer("author_id").references(() => users.id),
    authorLabel: text("author_label").notNull().default(""),
    body: text("body").notNull(),
    internal: boolean("internal").notNull().default(false),
    isAi: boolean("is_ai").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_ticket_idx").on(t.ticketId)],
);

export const kbArticles = pgTable("kb_articles", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  category: text("category").notNull().default("General"),
  // "all" = every signed-in user, "agents" = agents and admins only
  visibility: text("visibility").$type<"all" | "agents">().notNull().default("all"),
  published: boolean("published").notNull().default(true),
  authorId: integer("author_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const assets = pgTable(
  "assets",
  {
    id: serial("id").primaryKey(),
    ownerId: integer("owner_id").references(() => users.id),
    kind: text("kind").$type<"laptop" | "phone" | "app">().notNull(),
    name: text("name").notNull(),
    identifier: text("identifier").notNull().default(""),
    status: text("status").notNull().default("active"),
    source: text("source").notNull().default("Manual"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assets_owner_idx").on(t.ownerId)],
);

export const approvals = pgTable("approvals", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<"change" | "workflow_publish" | "workflow_run" | "signal_fix">().notNull(),
  targetId: integer("target_id").notNull(),
  title: text("title").notNull(),
  requestedBy: integer("requested_by").references(() => users.id),
  approverRole: text("approver_role").$type<Role>().notNull().default("admin"),
  status: text("status").$type<"pending" | "approved" | "rejected">().notNull().default("pending"),
  decidedBy: integer("decided_by").references(() => users.id),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  comment: text("comment").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type WorkflowStep = {
  id: string;
  title: string;
  action: string;
  params: Record<string, string>;
};

export type WorkflowInput = { name: string; label: string; required: boolean };

export const workflows = pgTable("workflows", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  summary: text("summary").notNull().default(""),
  category: text("category").notNull().default("General"),
  inputs: jsonb("inputs").$type<WorkflowInput[]>().notNull().default([]),
  steps: jsonb("steps").$type<WorkflowStep[]>().notNull().default([]),
  code: text("code").notNull().default(""),
  publishedCode: text("published_code").notNull().default(""),
  status: text("status")
    .$type<"draft" | "in_review" | "published" | "deprecated">()
    .notNull()
    .default("draft"),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  employeeVisible: boolean("employee_visible").notNull().default(true),
  version: integer("version").notNull().default(1),
  lastTestOk: boolean("last_test_ok").notNull().default(false),
  createdBy: integer("created_by").references(() => users.id),
  publishedBy: integer("published_by").references(() => users.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type RunLogEntry = { stepId: string; title: string; ok: boolean; message: string };

export const workflowRuns = pgTable("workflow_runs", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id")
    .notNull()
    .references(() => workflows.id),
  workflowVersion: integer("workflow_version").notNull(),
  ticketId: integer("ticket_id").references(() => tickets.id),
  triggeredBy: integer("triggered_by").references(() => users.id),
  sandbox: boolean("sandbox").notNull().default(false),
  status: text("status").$type<"succeeded" | "failed" | "awaiting_approval" | "rejected">().notNull(),
  // Index of the next step to run after an approval pause.
  resumeAt: integer("resume_at"),
  inputs: jsonb("inputs").$type<Record<string, string>>().notNull().default({}),
  log: jsonb("log").$type<RunLogEntry[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const signals = pgTable("signals", {
  id: serial("id").primaryKey(),
  type: text("type").$type<"incident" | "drift" | "licence">().notNull().default("incident"),
  severity: text("severity").$type<"critical" | "high" | "medium" | "low">().notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  ticketIds: jsonb("ticket_ids").$type<number[]>().notNull().default([]),
  fingerprint: text("fingerprint").notNull(),
  confidence: integer("confidence").notNull().default(50),
  proposedFix: text("proposed_fix").notNull().default(""),
  rollbackPlan: text("rollback_plan").notNull().default(""),
  status: text("status")
    .$type<"new" | "approved" | "rejected" | "false_positive">()
    .notNull()
    .default("new"),
  problemTicketId: integer("problem_ticket_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PendingAction = {
  id: string;
  workflowId: number;
  workflowName: string;
  inputs: Record<string, string>;
  reason: string;
  status: "proposed" | "confirmed" | "cancelled";
  runId?: number;
};

export type ChatEntry = {
  role: "user" | "assistant";
  text: string;
  sources?: { kind: "kb" | "ticket" | "asset"; id: number; title: string }[];
  actionId?: string;
  at: string;
};

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  // Model-facing history (Anthropic MessageParam[]), kept so the agent has memory.
  history: jsonb("history").$type<unknown[]>().notNull().default([]),
  // What the UI shows.
  transcript: jsonb("transcript").$type<ChatEntry[]>().notNull().default([]),
  actions: jsonb("actions").$type<PendingAction[]>().notNull().default([]),
  ticketId: integer("ticket_id"),
  feedback: text("feedback"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Append-only audit log. A database trigger blocks UPDATE and DELETE.
export const auditEvents = pgTable(
  "audit_events",
  {
    id: serial("id").primaryKey(),
    time: timestamp("time", { withTimezone: true }).notNull().defaultNow(),
    actorId: integer("actor_id"),
    actorType: text("actor_type").$type<"user" | "ai" | "system">().notNull(),
    actorLabel: text("actor_label").notNull().default(""),
    action: text("action").notNull(),
    targetType: text("target_type").notNull().default(""),
    targetId: text("target_id").notNull().default(""),
    outcome: text("outcome").$type<"success" | "failure">().notNull().default("success"),
    severity: text("severity").$type<"info" | "low" | "medium" | "high">().notNull().default("info"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    ip: text("ip").notNull().default(""),
  },
  (t) => [index("audit_time_idx").on(t.time)],
);

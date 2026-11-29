import type { Priority, TicketType } from "@/db/schema";

export const TICKET_TYPES: TicketType[] = ["incident", "request", "problem", "change"];
export const PRIORITIES: Priority[] = ["p1", "p2", "p3", "p4"];

export const PRIORITY_LABEL: Record<Priority, string> = {
  p1: "P1 Critical",
  p2: "P2 High",
  p3: "P3 Moderate",
  p4: "P4 Low",
};

export const TYPE_LABEL: Record<TicketType, string> = {
  incident: "Incident",
  request: "Service request",
  problem: "Problem",
  change: "Change",
};

export const TYPE_PREFIX: Record<TicketType, string> = {
  incident: "INC",
  request: "REQ",
  problem: "PRB",
  change: "CHG",
};

export const STATUSES: Record<TicketType, string[]> = {
  incident: ["new", "in_progress", "on_hold", "resolved", "closed"],
  request: ["new", "awaiting_approval", "in_progress", "on_hold", "resolved", "closed"],
  problem: ["new", "in_progress", "known_error", "resolved", "closed"],
  change: ["draft", "awaiting_approval", "approved", "scheduled", "implemented", "rejected", "closed"],
};

export const OPEN_STATUSES = [
  "new",
  "in_progress",
  "on_hold",
  "awaiting_approval",
  "known_error",
  "draft",
  "approved",
  "scheduled",
];

export const ASSIGNMENT_GROUPS = [
  "Service Desk",
  "Identity & Access",
  "End-User Computing",
  "Network",
  "Applications",
  "Hardware",
  "Security",
];

export function statusLabel(s: string): string {
  return s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function ticketNumber(t: { id: number; type: TicketType }): string {
  return `${TYPE_PREFIX[t.type]}-${String(t.id).padStart(4, "0")}`;
}

// Resolution targets in hours.
const SLA_HOURS: Record<TicketType, Record<Priority, number>> = {
  incident: { p1: 4, p2: 8, p3: 24, p4: 72 },
  request: { p1: 8, p2: 24, p3: 48, p4: 120 },
  problem: { p1: 72, p2: 120, p3: 240, p4: 480 },
  change: { p1: 24, p2: 72, p3: 168, p4: 336 },
};

export function slaDue(type: TicketType, priority: Priority, from = new Date()): Date {
  return new Date(from.getTime() + SLA_HOURS[type][priority] * 3600_000);
}

export type SlaState = "met" | "ok" | "at_risk" | "breached" | "none";

export function slaState(t: {
  type: TicketType;
  priority: Priority;
  slaDueAt: Date | null;
  createdAt: Date;
  resolvedAt: Date | null;
  status: string;
}): { state: SlaState; remainingMs: number } {
  if (!t.slaDueAt) return { state: "none", remainingMs: 0 };
  const due = t.slaDueAt.getTime();
  if (t.resolvedAt || !OPEN_STATUSES.includes(t.status)) {
    const end = (t.resolvedAt ?? new Date()).getTime();
    return { state: end <= due ? "met" : "breached", remainingMs: due - end };
  }
  const now = Date.now();
  const total = due - t.createdAt.getTime();
  const remaining = due - now;
  if (remaining <= 0) return { state: "breached", remainingMs: remaining };
  if (remaining < total * 0.25) return { state: "at_risk", remainingMs: remaining };
  return { state: "ok", remainingMs: remaining };
}

export function formatDuration(ms: number): string {
  const neg = ms < 0;
  let s = Math.abs(Math.round(ms / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  const out = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  return neg ? `-${out}` : out;
}

export function timeAgo(d: Date): string {
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "just now";
  return `${formatDuration(diff)} ago`;
}

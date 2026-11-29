import type { Priority, TicketType } from "@/db/schema";
import { PRIORITY_LABEL, TYPE_LABEL, formatDuration, slaState, statusLabel } from "@/lib/itsm";
import { Icons } from "./Icons";

export function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "resolved" || status === "closed" || status === "implemented" || status === "approved" || status === "published"
      ? "badge-green"
      : status === "awaiting_approval" || status === "in_review" || status === "on_hold" || status === "known_error"
        ? "badge-amber"
        : status === "rejected" || status === "failed"
          ? "badge-red"
          : status === "deprecated"
            ? "badge-strike"
            : status === "new"
              ? "badge-blue"
              : "";
  return <span className={`badge ${cls}`}>{statusLabel(status)}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const cls = priority === "p1" ? "badge-red" : priority === "p2" ? "badge-amber" : "";
  return (
    <span className={`badge ${cls}`} title={PRIORITY_LABEL[priority]}>
      {priority.toUpperCase()}
    </span>
  );
}

export function TypeBadge({ type }: { type: TicketType }) {
  return <span className="badge">{TYPE_LABEL[type]}</span>;
}

export function SlaBadge(props: Parameters<typeof slaState>[0]) {
  const { state, remainingMs } = slaState(props);
  if (state === "none") return null;
  if (state === "met") return <span className="badge badge-green">SLA met</span>;
  if (state === "breached")
    return <span className="badge badge-red">{props.resolvedAt ? "SLA missed" : `Breached ${formatDuration(-remainingMs)}`}</span>;
  return (
    <span className={`badge ${state === "at_risk" ? "badge-amber" : ""}`} title="Time left to resolve">
      {formatDuration(remainingMs)} left
    </span>
  );
}

export function AiBadge({ label = "AI-generated" }: { label?: string }) {
  return (
    <span className="badge badge-ai">
      <span style={{ width: 12, height: 12, display: "inline-flex" }}>{Icons.sparkle}</span>
      {label}
    </span>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function AiOffNotice() {
  return (
    <div className="alert alert-warn">
      AI agents are off. Add your <code>ANTHROPIC_API_KEY</code> (see docs/ANTHROPIC_API_KEY.md) and restart to turn them on.
    </div>
  );
}

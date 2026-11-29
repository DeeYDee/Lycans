import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, workflowRuns, workflows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/client";
import { timeAgo } from "@/lib/itsm";
import { actionSpec } from "@/lib/workflows/actions";
import { lineDiff } from "@/lib/workflows/codegen";
import { validateWorkflow } from "@/lib/workflows/engine";
import { setDeprecated, submitForReview } from "@/app/actions/workflows";
import { AiBadge, StatusBadge } from "@/components/ui";
import { EnglishPane, SandboxTest } from "@/components/WorkflowForms";

export default async function WorkflowPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser(["agent", "admin"]);
  const { id } = await params;
  const tab = (await searchParams).tab ?? "steps";
  const db = await getDb();
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, Number(id)));
  if (!wf) notFound();
  const [author] = wf.createdBy ? await db.select().from(users).where(eq(users.id, wf.createdBy)) : [];
  const runs = await db.select().from(workflowRuns).where(eq(workflowRuns.workflowId, wf.id)).orderBy(desc(workflowRuns.createdAt)).limit(8);
  const problems = validateWorkflow(wf);
  const checks = [
    { label: "Steps use only allowed actions", ok: problems.length === 0 },
    { label: "Sandbox test passed", ok: wf.lastTestOk },
    { label: "Reviewer approval (publish gate)", ok: wf.status === "published" },
  ];
  const diff = lineDiff(wf.publishedCode, wf.code);
  const changed = diff.some((d) => d.kind !== " ");
  const usedActions = [...new Set(wf.steps.map((s) => s.action))];
  const [summary, questions] = wf.summary.split("\n\nOpen questions:\n");

  return (
    <main className="page">
      <div className="stack" style={{ gap: 8 }}>
        <div className="row small muted">
          <Link href="/workflows" className="link">
            Workflow Studio
          </Link>
          <span>/</span>
          <span>{wf.name}</span>
        </div>
        <div className="row-between">
          <h1 style={{ fontSize: 24 }}>{wf.name}</h1>
          <div className="row">
            {wf.status === "draft" && (
              <form action={submitForReview}>
                <input type="hidden" name="id" value={wf.id} />
                <button className="btn btn-primary" disabled={problems.length > 0 || !wf.lastTestOk} title={!wf.lastTestOk ? "Pass a sandbox test first" : ""}>
                  Submit for review
                </button>
              </form>
            )}
            {user.role === "admin" && (wf.status === "published" || wf.status === "deprecated") && (
              <form action={setDeprecated}>
                <input type="hidden" name="id" value={wf.id} />
                <button className="btn">{wf.status === "deprecated" ? "Restore" : "Deprecate"}</button>
              </form>
            )}
          </div>
        </div>
        <div className="row">
          <StatusBadge status={wf.status} />
          <span className="badge">v{wf.version}</span>
          <span className="badge">{wf.category}</span>
          {wf.requiresApproval && <span className="badge badge-amber">Pauses for approval</span>}
          {wf.employeeVisible && <span className="badge">In employee catalogue</span>}
          <span className="xs faint">
            by {author?.name ?? "unknown"} · updated {timeAgo(wf.updatedAt)}
          </span>
        </div>
      </div>

      {wf.status === "in_review" && <div className="alert alert-info">In review. An admin approves it from Home before it goes live.</div>}
      {wf.status === "draft" && wf.publishedCode && <div className="alert alert-warn">This is an unpublished new version. Employees can't use it until it's approved again.</div>}

      <div className="split">
        <div className="stack-lg">
          <EnglishPane id={wf.id} description={wf.description} aiOn={aiEnabled()} locked={wf.status === "in_review"} />
          <section className="card">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="tabs" style={{ borderBottom: 0 }}>
                {[
                  ["steps", "Visual steps"],
                  ["code", "Code (TypeScript)"],
                  ["diff", `Diff${changed ? " •" : ""}`],
                ].map(([k, l]) => (
                  <Link key={k} href={`/workflows/${wf.id}?tab=${k}`} className="tab" aria-current={tab === k ? "page" : undefined}>
                    {l}
                  </Link>
                ))}
              </div>
              <AiBadge label="Compiled by Workflow Builder" />
            </div>
            <p className="small muted" style={{ marginBottom: 16 }}>
              {summary}
            </p>
            {questions && (
              <div className="alert alert-warn small" style={{ marginBottom: 16 }}>
                The builder has questions before this is safe to publish:
                <div className="prose">{questions}</div>
              </div>
            )}
            {tab === "steps" && (
              <div className="steps">
                {wf.steps.map((s) => (
                  <div className="step" key={s.id}>
                    <div className="row">
                      <strong className="small">{s.title}</strong>
                      <span className="badge">{actionSpec(s.action)?.label ?? s.action}</span>
                    </div>
                    <div className="xs faint mono" style={{ marginTop: 4 }}>
                      {Object.entries(s.params)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join("  ·  ")}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {tab === "code" && <pre className="code">{wf.code}</pre>}
            {tab === "diff" && (
              <pre className="code" style={{ whiteSpace: "pre" }}>
                {!wf.publishedCode && <span className="faint">{"// Not published yet: every line is new.\n"}</span>}
                {diff.map((d, i) => (
                  <span key={i} className={d.kind === "+" ? "diff-add" : d.kind === "-" ? "diff-del" : ""}>
                    {d.kind} {d.text}
                    {"\n"}
                  </span>
                ))}
              </pre>
            )}
          </section>
          <section className="card">
            <div className="card-header">
              <h3>Recent runs</h3>
            </div>
            <div className="list">
              {runs.map((r) => (
                <div className="list-item small" key={r.id}>
                  <span>
                    Run #{r.id} {r.sandbox && <span className="badge">Sandbox</span>} v{r.workflowVersion}
                  </span>
                  <span className="row">
                    <StatusBadge status={r.status} />
                    <span className="xs faint">{timeAgo(r.createdAt)}</span>
                  </span>
                </div>
              ))}
              {runs.length === 0 && <p className="small faint">No runs yet.</p>}
            </div>
          </section>
        </div>
        <aside className="stack-lg">
          <section className="card stack">
            <h3 style={{ fontSize: 14 }}>Checks</h3>
            {checks.map((c) => (
              <div key={c.label} className="row small">
                <span style={{ color: c.ok ? "var(--success)" : "var(--text-faint)" }}>{c.ok ? "✓" : "○"}</span> {c.label}
              </div>
            ))}
            {problems.map((p, i) => (
              <div key={i} className="alert alert-error small">
                {p}
              </div>
            ))}
          </section>
          <SandboxTest id={wf.id} inputs={wf.inputs} />
          <section className="card stack">
            <h3 style={{ fontSize: 14 }}>Inspector</h3>
            <span className="label">Inputs</span>
            {wf.inputs.map((i) => (
              <div key={i.name} className="small">
                <span className="mono">{i.name}</span> <span className="faint">{i.label}</span>
              </div>
            ))}
            {wf.inputs.length === 0 && <span className="small faint">None</span>}
            <span className="label">Actions and scopes</span>
            {usedActions.map((a) => (
              <div key={a} className="row-between small">
                <span>{actionSpec(a)?.label ?? a}</span>
                <span className={`badge ${actionSpec(a)?.writes ? "badge-amber" : ""}`}>{actionSpec(a)?.writes ? "write" : "read"}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </main>
  );
}

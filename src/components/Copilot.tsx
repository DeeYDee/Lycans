"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { addComment, getCopilotSuggestion, runWorkflowOnTicket } from "@/app/actions/tickets";
import type { CopilotSuggestion } from "@/lib/ai/copilot";
import type { RunLogEntry, WorkflowInput } from "@/db/schema";
import { AiBadge } from "./ui";

type Wf = { id: number; name: string; summary: string; inputs: WorkflowInput[]; requiresApproval: boolean; steps: { title: string }[] };

export function Copilot({ ticketId, workflows, aiOn }: { ticketId: number; workflows: Wf[]; aiOn: boolean }) {
  const [pending, start] = useTransition();
  const [s, setS] = useState<CopilotSuggestion | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [wfId, setWfId] = useState<number | null>(null);

  function suggest() {
    setErr(null);
    start(async () => {
      const r = await getCopilotSuggestion(ticketId);
      if (r.ok) {
        setS(r.data);
        setDraft(r.data.reply);
        if (r.data.workflow) setWfId(r.data.workflow.id);
      } else setErr(r.error);
    });
  }

  return (
    <div className="card card-ai stack">
      <div className="row-between">
        <h3 style={{ fontSize: 14 }}>Agent Copilot</h3>
        <AiBadge />
      </div>
      {!aiOn && <p className="small muted">Add an Anthropic API key to turn Copilot on.</p>}
      <button className="btn btn-primary" onClick={suggest} disabled={pending || !aiOn}>
        {pending ? (
          <>
            <span className="spinner" /> Thinking…
          </>
        ) : s ? (
          "Suggest again"
        ) : (
          "Suggest a reply"
        )}
      </button>
      {err && <div className="alert alert-error">{err}</div>}
      {s && (
        <>
          <form
            action={async (f) => {
              await addComment(f);
              setS(null);
              setDraft("");
            }}
            className="stack"
          >
            <input type="hidden" name="ticketId" value={ticketId} />
            <label className="label" htmlFor="copilot-draft">
              Suggested reply ({s.confidence}% confident). Edit before sending.
            </label>
            <textarea id="copilot-draft" className="textarea" name="body" rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn">Send reply to requester</button>
          </form>
          <div className="stack" style={{ gap: 6 }}>
            <span className="label">Why I think this</span>
            {s.kb.length === 0 && s.similar.length === 0 && <span className="small faint">No sources matched. Treat the draft with care.</span>}
            {s.kb.map((k) => (
              <Link key={k.id} href={`/kb/${k.id}`} className="small link">
                KB: {k.title}
              </Link>
            ))}
            {s.similar.map((t) => (
              <Link key={t.id} href={`/desk/${t.id}`} className="small link">
                Similar: {t.number} {t.title} ({t.status})
              </Link>
            ))}
            {s.nextSteps.length > 0 && (
              <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                {s.nextSteps.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      <hr className="divider" />
      <RunWorkflow ticketId={ticketId} workflows={workflows} suggested={s?.workflow ?? null} selected={wfId} onSelect={setWfId} />
    </div>
  );
}

function RunWorkflow({
  ticketId,
  workflows,
  suggested,
  selected,
  onSelect,
}: {
  ticketId: number;
  workflows: Wf[];
  suggested: { id: number; name: string; reason: string } | null;
  selected: number | null;
  onSelect: (id: number | null) => void;
}) {
  const [pending, start] = useTransition();
  const [log, setLog] = useState<RunLogEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const wf = workflows.find((w) => w.id === selected);

  return (
    <div className="stack">
      <span className="label">Run a published workflow</span>
      {suggested && (
        <div className="alert alert-ok small">
          Copilot suggests <strong>{suggested.name}</strong>. {suggested.reason}
        </div>
      )}
      <select className="select" value={selected ?? ""} onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Choose a workflow…</option>
        {workflows.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
      {wf && (
        <form
          className="stack"
          action={(f) => {
            setErr(null);
            const inputs: Record<string, string> = {};
            for (const i of wf.inputs) inputs[i.name] = String(f.get(i.name) ?? "");
            start(async () => {
              const r = await runWorkflowOnTicket(ticketId, wf.id, inputs);
              if ("error" in r) setErr(r.error);
              else setLog(r.log);
            });
          }}
        >
          <div className="small muted">{wf.summary}</div>
          <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {wf.steps.map((st, i) => (
              <li key={i}>{st.title}</li>
            ))}
          </ol>
          {wf.requiresApproval && <div className="alert alert-warn small">This workflow pauses for approval before it changes access.</div>}
          {wf.inputs.map((i) => (
            <div className="field" key={i.name}>
              <label htmlFor={`in-${i.name}`}>{i.label}</label>
              <input className="input" id={`in-${i.name}`} name={i.name} required={i.required} />
            </div>
          ))}
          <button className="btn btn-primary" disabled={pending}>
            {pending ? "Running…" : "Confirm and run"}
          </button>
        </form>
      )}
      {err && <div className="alert alert-error">{err}</div>}
      {log && (
        <div className="stack" style={{ gap: 4 }}>
          {log.map((l, i) => (
            <div key={i} className={`small ${l.ok ? "" : "alert alert-error"}`}>
              {l.ok ? "✓" : "✕"} {l.title}: {l.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

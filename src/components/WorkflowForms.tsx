"use client";
import { useActionState, useState, useTransition } from "react";
import { createFromEnglish, recompile, sandboxTest, type CompileState } from "@/app/actions/workflows";
import type { RunLogEntry, WorkflowInput } from "@/db/schema";

const EXAMPLES = [
  "When a new employee joins, open an onboarding request for End-User Computing, grant Slack and Google Workspace access, add an internal note to ship a laptop, and tell the new hire their accounts are ready.",
  "When someone asks to remove an app they no longer use, revoke their access to it, tell them it's done and resolve the request.",
];

export function NewWorkflowForm({ aiOn }: { aiOn: boolean }) {
  const [state, action, pending] = useActionState<CompileState, FormData>(createFromEnglish, undefined);
  const [text, setText] = useState("");
  return (
    <form action={action} className="card card-ai stack">
      <label className="label" htmlFor="description">
        Describe the procedure in plain English
      </label>
      <textarea id="description" name="description" className="textarea" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="When an employee asks for…" />
      <div className="row">
        <span className="xs faint">Try an example:</span>
        {EXAMPLES.map((e, i) => (
          <button type="button" key={i} className="btn btn-sm" onClick={() => setText(e)}>
            Example {i + 1}
          </button>
        ))}
      </div>
      {state?.error && <div className="alert alert-error">{state.error}</div>}
      <div className="row">
        <button className="btn btn-primary" disabled={pending || !aiOn}>
          {pending ? (
            <>
              <span className="spinner" /> Compiling: parse, plan, generate, type-check…
            </>
          ) : (
            "Compile workflow"
          )}
        </button>
      </div>
    </form>
  );
}

export function EnglishPane({ id, description, aiOn, locked }: { id: number; description: string; aiOn: boolean; locked: boolean }) {
  const [state, action, pending] = useActionState<CompileState, FormData>(recompile, undefined);
  return (
    <form action={action} className="card card-ai stack">
      <input type="hidden" name="id" value={id} />
      <label className="label" htmlFor="desc">
        Plain-English description
      </label>
      <textarea id="desc" name="description" className="textarea" rows={6} defaultValue={description} disabled={locked} />
      {state?.error && <div className="alert alert-error">{state.error}</div>}
      <div className="row">
        <button className="btn btn-primary" disabled={pending || !aiOn || locked}>
          {pending ? (
            <>
              <span className="spinner" /> Recompiling…
            </>
          ) : (
            "Recompile"
          )}
        </button>
        <span className="xs faint">Recompiling shows exactly what changed in the Diff tab.</span>
      </div>
    </form>
  );
}

export function SandboxTest({ id, inputs }: { id: number; inputs: WorkflowInput[] }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok: boolean; log: RunLogEntry[]; problems: string[] } | null>(null);
  return (
    <form
      className="card stack"
      action={(f) => {
        const vals: Record<string, string> = {};
        for (const i of inputs) vals[i.name] = String(f.get(i.name) ?? "");
        start(async () => setRes(await sandboxTest(id, vals)));
      }}
    >
      <div className="row-between">
        <h3 style={{ fontSize: 14 }}>Sandbox test</h3>
        <span className="xs faint">Nothing is changed</span>
      </div>
      {inputs.map((i) => (
        <div className="field" key={i.name}>
          <label htmlFor={`t-${i.name}`}>
            {i.label} {i.required && <span className="faint">(required)</span>}
          </label>
          <input className="input" id={`t-${i.name}`} name={i.name} />
        </div>
      ))}
      <button className="btn" disabled={pending}>
        {pending ? "Running…" : "Run test"}
      </button>
      {res && (
        <div className="stack" style={{ gap: 4 }}>
          {res.problems.map((p, i) => (
            <div key={i} className="alert alert-error small">
              {p}
            </div>
          ))}
          {res.log.map((l, i) => (
            <div key={i} className="mono xs" style={{ color: l.ok ? "var(--text-muted)" : "var(--danger)" }}>
              {l.ok ? "✓" : "✕"} {l.title}: {l.message}
            </div>
          ))}
          {res.problems.length === 0 && <div className={`alert ${res.ok ? "alert-ok" : "alert-error"} small`}>{res.ok ? "Test passed." : "Test failed."}</div>}
        </div>
      )}
    </form>
  );
}

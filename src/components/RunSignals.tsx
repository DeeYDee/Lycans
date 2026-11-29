"use client";
import { useState, useTransition } from "react";
import { runSignalsNow } from "@/app/actions/signals";

export function RunSignals({ aiOn }: { aiOn: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="row">
      {msg && <span className={`small ${msg.ok ? "muted" : ""}`} style={msg.ok ? {} : { color: "var(--danger)" }}>{msg.message}</span>}
      <button className="btn btn-primary" disabled={pending || !aiOn} onClick={() => start(async () => setMsg(await runSignalsNow()))}>
        {pending ? (
          <>
            <span className="spinner" /> Analysing…
          </>
        ) : (
          "Run background agent now"
        )}
      </button>
    </div>
  );
}

"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { decideAction, rateConversation, sendToAssistant, type ChatView } from "@/app/actions/portal";
import { AiBadge } from "./ui";

const SUGGESTIONS = ["I can't connect to the VPN", "I need access to Figma", "How do I reset my password?", "What's the status of my tickets?"];

export function Assistant({ initial, aiOn, name }: { initial: ChatView; aiOn: boolean; name: string }) {
  const [chat, setChat] = useState<ChatView>(initial);
  const [text, setText] = useState("");
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [rated, setRated] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chat.transcript.length, pendingMsg]);

  function send(msg: string) {
    if (!msg.trim() || pending) return;
    setText("");
    setPendingMsg(msg);
    start(async () => {
      const next = await sendToAssistant(chat.conversationId, msg);
      setChat(next);
      setPendingMsg(null);
    });
  }

  function decide(actionId: string, confirm: boolean) {
    if (!chat.conversationId) return;
    start(async () => setChat(await decideAction(chat.conversationId!, actionId, confirm)));
  }

  return (
    <section className="hero-ask" aria-label="Lycans Assistant">
      <div className="row-between">
        <div>
          <h1>What do you need help with?</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Hi {name.split(" ")[0]}. Ask the Lycans Assistant anything about IT. It can look things up, open tickets and run approved requests for you.
          </p>
        </div>
        <AiBadge label="AI Assistant" />
      </div>

      {(chat.transcript.length > 0 || pendingMsg) && (
        <div className="chat" aria-live="polite">
          {chat.transcript.map((m, i) => {
            const action = m.actionId ? chat.actions.find((a) => a.id === m.actionId) : undefined;
            return (
              <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: m.role === "user" ? "flex-end" : "flex-start" }}>
                <div className={`bubble ${m.role}`}>{m.text}</div>
                {m.sources && m.sources.length > 0 && (
                  <details className="xs muted" style={{ marginTop: 6 }}>
                    <summary style={{ cursor: "pointer" }}>Why I think this ({m.sources.length} source{m.sources.length > 1 ? "s" : ""})</summary>
                    <div className="sources">
                      {m.sources.map((s) => (
                        <span key={`${s.kind}${s.id}`} className="badge">
                          {s.kind === "kb" ? "KB" : s.kind === "ticket" ? "Ticket" : "Device"}: {s.title}
                        </span>
                      ))}
                    </div>
                  </details>
                )}
                {action && (
                  <div className="card" style={{ marginTop: 8, maxWidth: 480, borderColor: "var(--accent-border)" }}>
                    <div className="row-between">
                      <strong className="small">{action.workflowName}</strong>
                      <span className="badge">Published workflow</span>
                    </div>
                    <p className="small muted" style={{ marginTop: 6 }}>
                      {action.reason}
                    </p>
                    {Object.keys(action.inputs).length > 0 && (
                      <ul className="xs muted" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                        {Object.entries(action.inputs).map(([k, v]) => (
                          <li key={k}>
                            {k}: {v}
                          </li>
                        ))}
                      </ul>
                    )}
                    {action.status === "proposed" ? (
                      <div className="row" style={{ marginTop: 12 }}>
                        <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => decide(action.id, true)}>
                          Confirm
                        </button>
                        <button className="btn btn-sm" disabled={pending} onClick={() => decide(action.id, false)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="xs faint" style={{ marginTop: 8 }}>
                        {action.status === "confirmed" ? "Confirmed" : "Cancelled"}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {pendingMsg && (
            <>
              <div className="bubble user">{pendingMsg}</div>
              <div className="bubble assistant">
                <span className="row small muted">
                  <span className="spinner" /> Looking into it…
                </span>
              </div>
            </>
          )}
          <div ref={end} />
        </div>
      )}

      {chat.error && <div className="alert alert-error">{chat.error}</div>}
      {!aiOn && <div className="alert alert-warn small">The Assistant is off until IT adds an AI key. You can still raise a request below.</div>}

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label htmlFor="ask" className="sr-only">
          Ask the Assistant
        </label>
        <input
          id="ask"
          className="input"
          style={{ flex: 1, height: 44, fontSize: 15 }}
          placeholder="Describe your issue or what you need…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!aiOn}
          autoComplete="off"
          maxLength={4000}
        />
        <button className="btn btn-primary" style={{ height: 44 }} disabled={pending || !aiOn || !text.trim()}>
          Ask
        </button>
      </form>
      <div className="row">
        {chat.transcript.length === 0 &&
          SUGGESTIONS.map((s) => (
            <button key={s} className="btn btn-sm" onClick={() => send(s)} disabled={!aiOn || pending}>
              {s}
            </button>
          ))}
        {chat.transcript.length > 0 && chat.conversationId && (
          <div className="row xs faint">
            {rated ? (
              <span>Thanks for the feedback.</span>
            ) : (
              <>
                <span>Was this helpful?</span>
                {(["up", "down"] as const).map((r) => (
                  <button
                    key={r}
                    className="btn btn-sm btn-ghost"
                    aria-label={r === "up" ? "Helpful" : "Not helpful"}
                    onClick={async () => {
                      await rateConversation(chat.conversationId!, r);
                      setRated(true);
                    }}
                  >
                    {r === "up" ? "👍" : "👎"}
                  </button>
                ))}
              </>
            )}
            <Link href="/portal?new=1" className="link">
              Start a new conversation
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

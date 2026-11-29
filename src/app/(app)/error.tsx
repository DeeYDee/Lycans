"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="page" style={{ maxWidth: 640 }}>
      <div className="card stack">
        <h2>Something went wrong</h2>
        <p className="muted small">{process.env.NODE_ENV === "development" ? error.message : "The action could not be completed. If it keeps happening, tell IT and quote the reference below."}</p>
        {error.digest && <p className="mono xs faint">Reference: {error.digest}</p>}
        <div className="row">
          <button className="btn btn-primary" onClick={reset}>
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}

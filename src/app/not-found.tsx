import Link from "next/link";

export default function NotFound() {
  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <h1 style={{ fontSize: 22 }}>Not found</h1>
        <p className="muted">That page doesn't exist or you don't have access to it.</p>
        <Link className="btn btn-primary" href="/">
          Go home
        </Link>
      </div>
    </main>
  );
}

// Original Lycans.ai mark: a crescent moon cut by a rising green chevron.
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--surface-2)" stroke="var(--border-strong)" />
      <path d="M19.5 7.5a9 9 0 1 0 5 13.6 7.2 7.2 0 0 1-5-13.6Z" fill="var(--text)" opacity="0.9" />
      <path d="M9 21.5 15.5 15l3 3 5-5" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="row" style={{ gap: 10 }}>
      <LogoMark />
      <span>
        Lycans<span style={{ color: "var(--accent)" }}>.ai</span>
      </span>
    </span>
  );
}

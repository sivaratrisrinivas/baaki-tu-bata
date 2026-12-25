export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 184 52" role="img" aria-label="Baaki Tu Bata">
      <defs>
        <linearGradient id="logoGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c6973f" />
          <stop offset="50%" stopColor="#e6c26e" />
          <stop offset="100%" stopColor="#c6973f" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="84" height="40" fill="rgba(255,252,246,0.72)" stroke="rgba(82,58,40,0.28)" strokeWidth="1" />
      <rect x="96" y="6" width="84" height="40" fill="rgba(255,252,246,0.52)" stroke="rgba(82,58,40,0.28)" strokeWidth="1" />
      <path d="M92 4 L91 16 L93 26 L91.5 36 L92 48" fill="none" stroke="url(#logoGold)" strokeWidth="2.2" strokeLinecap="round" />
      <text x="46" y="31" textAnchor="middle" fill="#1e1a16" fontFamily="var(--font-literata), Literata, serif" fontSize="14.5" fontWeight="500">Baaki</text>
      <text x="138" y="31" textAnchor="middle" fill="#1e1a16" fontFamily="var(--font-literata), Literata, serif" fontSize="14.5" fontWeight="500">Tu Bata</text>
    </svg>
  );
}

interface MouseVisualG3mProps {
  ledColor: string;
  activeDpi: number;
  pollingRateHz: number;
  connected: boolean;
}

export function MouseVisualG3m({
  ledColor,
  activeDpi,
  pollingRateHz,
  connected,
}: MouseVisualG3mProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px 12px",
        borderRadius: 12,
        background: "var(--md-surface-container-lowest)",
        border: "1px solid var(--md-card-outline)",
        gap: 10,
      }}
    >
      <svg
        width="124"
        height="196"
        viewBox="0 0 124 196"
        fill="none"
        role="img"
        aria-label={`HECATE G3M PRO 示意图，当前指示灯颜色 ${ledColor}`}
      >
        <defs>
          <radialGradient id="g3m-glow" cx="50%" cy="32%" r="48%">
            <stop offset="0%" stopColor={connected ? ledColor : "#79747e"} stopOpacity="0.48" />
            <stop offset="100%" stopColor={connected ? ledColor : "#79747e"} stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="62" cy="70" rx="58" ry="62" fill="url(#g3m-glow)" />
        {/* Body */}
        <path
          d="M62 12C33 12 20 34 19 68C18 100 22 146 31 168C37 181 49 186 62 186C75 186 87 181 93 168C102 146 106 100 105 68C104 34 91 12 62 12Z"
          fill="var(--md-surface-container-high)"
          stroke="var(--md-outline-variant)"
          strokeWidth="2"
        />
        {/* Button split */}
        <path d="M62 12V74" stroke="var(--md-outline-variant)" strokeWidth="1.5" />
        <path d="M21 74C38 78 86 78 103 74" stroke="var(--md-outline-variant)" strokeWidth="1.5" />
        {/* Side buttons */}
        <rect x="16" y="76" width="4" height="22" rx="2" fill="var(--md-outline)" />
        <rect x="16" y="103" width="4" height="20" rx="2" fill="var(--md-outline)" />
        {/* Scroll wheel */}
        <rect
          x="56"
          y="34"
          width="12"
          height="28"
          rx="6"
          fill="var(--md-surface-container-highest)"
          stroke={connected ? ledColor : "var(--md-outline)"}
          strokeWidth="2"
        />
        {/* DPI button / LED */}
        <rect
          x="58"
          y="80"
          width="8"
          height="14"
          rx="4"
          fill={connected ? ledColor : "var(--md-outline-variant)"}
        />
        {/* Palm accent */}
        <circle
          cx="62"
          cy="144"
          r="5"
          fill={connected ? ledColor : "var(--md-outline-variant)"}
          opacity={connected ? 0.9 : 0.4}
        />
      </svg>
      <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12, color: "var(--md-on-surface-variant)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              background: connected ? ledColor : "var(--md-outline)",
              border: "1px solid var(--md-card-outline)",
            }}
          />
          {connected ? `${activeDpi} DPI` : "离线"}
        </span>
        <span>·</span>
        <span>{connected ? `${pollingRateHz} Hz` : "—"}</span>
      </div>
    </div>
  );
}

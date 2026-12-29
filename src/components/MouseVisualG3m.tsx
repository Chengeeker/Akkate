import type { G3mButtonSlot } from "../types";

interface MouseVisualG3mProps {
  ledColor: string;
  activeDpi: number;
  pollingRateHz: number;
  connected: boolean;
  interactive?: boolean;
  buttons?: G3mButtonSlot[];
  selectedSlot?: number | null;
  onSelectSlot?: (slot: number) => void;
}

const LEFT_CALLOUTS = [0, 3, 4]; // 左键, 前进侧键, 后退侧键
const RIGHT_CALLOUTS = [2, 1, 5]; // 右键, 中键, DPI 切换键

export function MouseVisualG3m({
  ledColor,
  activeDpi,
  pollingRateHz,
  connected,
  interactive = false,
  buttons = [],
  selectedSlot = null,
  onSelectSlot,
}: MouseVisualG3mProps) {
  const getSlot = (slot: number) => buttons.find((b) => b.slot === slot);

  const renderCallout = (slotIdx: number) => {
    const b = getSlot(slotIdx);
    const active = selectedSlot === slotIdx;
    return (
      <button
        key={slotIdx}
        type="button"
        className={`mouse-callout ${active ? "active" : ""}`}
        aria-pressed={active}
        onClick={() => onSelectSlot?.(slotIdx)}
      >
        <span className="mouse-callout-name">
          {b?.name ?? `槽位 ${slotIdx}`}
          {b?.isCustom && <span className="mouse-custom-dot" title="已自定义" />}
        </span>
        <span className="mouse-callout-val">{b?.label ?? "读取中…"}</span>
      </button>
    );
  };

  if (!interactive) {
    return (
      <div className="mouse-stage-card">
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
          <path
            d="M62 12C33 12 20 34 19 68C18 100 22 146 31 168C37 181 49 186 62 186C75 186 87 181 93 168C102 146 106 100 105 68C104 34 91 12 62 12Z"
            fill="var(--md-surface-container-high)"
            stroke="var(--md-outline-variant)"
            strokeWidth="2"
          />
          <path d="M62 12V74" stroke="var(--md-outline-variant)" strokeWidth="1.5" />
          <path d="M21 74C38 78 86 78 103 74" stroke="var(--md-outline-variant)" strokeWidth="1.5" />
          <rect x="16" y="76" width="4" height="22" rx="2" fill="var(--md-outline)" />
          <rect x="16" y="103" width="4" height="20" rx="2" fill="var(--md-outline)" />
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
          <rect
            x="58"
            y="80"
            width="8"
            height="14"
            rx="4"
            fill={connected ? ledColor : "var(--md-outline-variant)"}
          />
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
                boxShadow: "inset 0 0 0 1px rgba(128,128,128,0.28)",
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

  return (
    <div className="mouse-stage-card">
      <div className="mouse-blueprint">
        <div className="mouse-callout-col">
          {LEFT_CALLOUTS.map(renderCallout)}
        </div>

        <svg
          width="140"
          height="240"
          viewBox="0 0 140 240"
          fill="none"
          role="group"
          aria-label="HECATE G3M PRO 交互式按键图"
        >
          {/* Body silhouette */}
          <path
            d="M70 14C37 14 22 40 21 82C20 124 25 182 36 208C43 224 56 230 70 230C84 230 97 224 104 208C115 182 120 124 119 82C118 40 103 14 70 14Z"
            fill="var(--md-surface-container-high)"
            stroke="var(--md-outline-variant)"
            strokeWidth="2"
          />

          {/* Slot 0: Left Button */}
          <path
            d="M68 16C40 16 26 38 23 78L23 86C42 90 56 91 68 91L68 16Z"
            className={`mouse-hit ${selectedSlot === 0 ? "active" : ""}`}
            fill="var(--md-surface-container-highest)"
            stroke="var(--md-outline-variant)"
            strokeWidth="1.5"
            onClick={() => onSelectSlot?.(0)}
          >
            <title>左键：{getSlot(0)?.label ?? "鼠标左键"}</title>
          </path>

          {/* Slot 2: Right Button */}
          <path
            d="M72 16C100 16 114 38 117 78L117 86C98 90 84 91 72 91L72 16Z"
            className={`mouse-hit ${selectedSlot === 2 ? "active" : ""}`}
            fill="var(--md-surface-container-highest)"
            stroke="var(--md-outline-variant)"
            strokeWidth="1.5"
            onClick={() => onSelectSlot?.(2)}
          >
            <title>右键：{getSlot(2)?.label ?? "鼠标右键"}</title>
          </path>

          {/* Slot 1: Middle Wheel */}
          <rect
            x="62"
            y="40"
            width="16"
            height="36"
            rx="8"
            className={`mouse-hit ${selectedSlot === 1 ? "active" : ""}`}
            fill="var(--md-surface-container-low)"
            stroke={selectedSlot === 1 ? "var(--md-primary)" : connected ? ledColor : "var(--md-outline)"}
            strokeWidth="2"
            onClick={() => onSelectSlot?.(1)}
          >
            <title>中键（滚轮）：{getSlot(1)?.label ?? "鼠标中键"}</title>
          </rect>

          {/* Slot 5: DPI Cycle */}
          <rect
            x="63"
            y="96"
            width="14"
            height="22"
            rx="6"
            className={`mouse-hit ${selectedSlot === 5 ? "active" : ""}`}
            fill={selectedSlot === 5 ? "var(--md-primary-container)" : connected ? ledColor : "var(--md-outline-variant)"}
            stroke={selectedSlot === 5 ? "var(--md-primary)" : "var(--md-outline-variant)"}
            strokeWidth="1.5"
            onClick={() => onSelectSlot?.(5)}
          >
            <title>DPI 切换键：{getSlot(5)?.label ?? "DPI 循环"}</title>
          </rect>

          {/* Slot 3: Forward Side Button (upper left) */}
          <rect
            x="10"
            y="92"
            width="11"
            height="32"
            rx="5"
            className={`mouse-hit ${selectedSlot === 3 ? "active" : ""}`}
            fill="var(--md-surface-container-highest)"
            stroke="var(--md-outline)"
            strokeWidth="1.5"
            onClick={() => onSelectSlot?.(3)}
          >
            <title>前进侧键：{getSlot(3)?.label ?? "前进"}</title>
          </rect>

          {/* Slot 4: Back Side Button (lower left) */}
          <rect
            x="10"
            y="130"
            width="11"
            height="30"
            rx="5"
            className={`mouse-hit ${selectedSlot === 4 ? "active" : ""}`}
            fill="var(--md-surface-container-highest)"
            stroke="var(--md-outline)"
            strokeWidth="1.5"
            onClick={() => onSelectSlot?.(4)}
          >
            <title>后退侧键：{getSlot(4)?.label ?? "后退"}</title>
          </rect>

          {/* Palm LED dot */}
          <circle
            cx="70"
            cy="182"
            r="6"
            fill={connected ? ledColor : "var(--md-outline-variant)"}
            opacity={connected ? 0.85 : 0.4}
          />
        </svg>

        <div className="mouse-callout-col">
          {RIGHT_CALLOUTS.map(renderCallout)}
        </div>
      </div>

      <span className="caption" style={{ textAlign: "center" }}>
        点击鼠标示意图或两侧标签即可选中按键，圆点表示已自定义。
      </span>
    </div>
  );
}

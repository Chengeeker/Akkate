import { AKKO_5108B_KEYS, rgbToHex } from "../data/akko5108bLayout";
import type { RgbColor } from "../types";

interface KeyboardMatrix108Props {
  selectedIndex: number | null;
  onSelectKey: (index: number) => void;
  keyColors?: RgbColor[];
  subtitleMap?: Record<number, string>;
  paintMode?: boolean;
}

const UNIT = 38;
const GAP = 3;

export function KeyboardMatrix108({
  selectedIndex,
  onSelectKey,
  keyColors,
  subtitleMap,
  paintMode = false,
}: KeyboardMatrix108Props) {
  const width = 22.6 * UNIT + 4;
  const height = 6.25 * UNIT + 4;

  return (
    <div className="kb-wrap">
      <div
        className="kb-canvas"
        style={{ width, height, touchAction: paintMode ? "none" : undefined }}
        role="group"
        aria-label="Akko 5108B 108 键布局"
      >
        {AKKO_5108B_KEYS.map((key) => {
          const w = (key.w ?? 1) * UNIT - GAP;
          const h = (key.h ?? 1) * UNIT - GAP;
          const left = key.x * UNIT;
          const top = key.y * UNIT;
          const color = keyColors?.[key.index];
          const isSelected = selectedIndex === key.index;
          const sub = subtitleMap?.[key.index];

          const bgStyle = color
            ? {
                backgroundColor: rgbToHex(color.r, color.g, color.b),
                color: color.r * 0.299 + color.g * 0.587 + color.b * 0.114 > 140 ? "#1d1b20" : "#f5eff7",
              }
            : undefined;

          return (
            <button
              key={key.index}
              type="button"
              className={`keycap ${isSelected ? "selected" : ""}`}
              style={{
                left,
                top,
                width: w,
                height: h,
                ...bgStyle,
              }}
              onPointerDown={
                paintMode
                  ? (e) => {
                      if (e.button !== 0) return;
                      onSelectKey(key.index);
                    }
                  : undefined
              }
              onPointerEnter={
                paintMode
                  ? (e) => {
                      if (e.buttons === 1) onSelectKey(key.index);
                    }
                  : undefined
              }
              onClick={paintMode ? undefined : () => onSelectKey(key.index)}
              title={`${key.label} (索引 ${key.index})${sub ? ` · ${sub}` : ""}`}
              aria-label={`按键 ${key.label}${sub ? `，当前绑定 ${sub}` : ""}`}
              aria-pressed={isSelected}
            >
              <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                <span>{key.label}</span>
                {sub && (
                  <span style={{ fontSize: 8, opacity: 0.78, maxWidth: w - 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {sub}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

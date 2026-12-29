import { useLayoutEffect, useRef, useState } from "react";
import { AKKO_5108B_KEYS, isDefaultBindingLabel, rgbToHex } from "../data/akko5108bLayout";
import type { RgbColor } from "../types";

interface KeyboardMatrix108Props {
  selectedIndex: number | null;
  onSelectKey: (index: number) => void;
  keyColors?: RgbColor[];
  subtitleMap?: Record<number, string>;
  paintMode?: boolean;
  isFnLayer?: boolean;
}

const TOTAL_UNITS_X = 22.6;
const TOTAL_UNITS_Y = 6.25;

export function KeyboardMatrix108({
  selectedIndex,
  onSelectKey,
  keyColors,
  subtitleMap,
  paintMode = false,
  isFnLayer = false,
}: KeyboardMatrix108Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [unit, setUnit] = useState(48);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const avail = el.clientWidth;
      if (avail <= 0) return;
      const next = Math.floor(Math.max(44, Math.min(72, (avail - 32) / TOTAL_UNITS_X)));
      setUnit((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = unit >= 56 ? 5 : 4;
  const width = Math.round(TOTAL_UNITS_X * unit) + 4;
  const height = Math.round(TOTAL_UNITS_Y * unit) + 4;
  const labelFontSize = Math.round(Math.max(12, Math.min(15, unit * 0.24)));
  const subFontSize = Math.round(Math.max(11, Math.min(12.5, unit * 0.19)) * 2) / 2;

  return (
    <div className="kb-wrap" ref={wrapRef}>
      <div
        className="kb-canvas"
        style={{ width, height, touchAction: paintMode ? "none" : undefined }}
        role="group"
        aria-label="Akko 5108B 108 键布局"
      >
        {AKKO_5108B_KEYS.map((key) => {
          const w = Math.round((key.w ?? 1) * unit) - gap;
          const h = Math.round((key.h ?? 1) * unit) - gap;
          const left = Math.round(key.x * unit);
          const top = Math.round(key.y * unit);
          const color = keyColors?.[key.index];
          const isLit = Boolean(color && (color.r > 0 || color.g > 0 || color.b > 0));
          const isSelected = selectedIndex === key.index;
          const rawSub = subtitleMap?.[key.index];

          let showSub = false;
          if (rawSub && rawSub !== "默认") {
            if (isFnLayer) {
              showSub = rawSub !== "已禁用";
            } else {
              showSub = !isDefaultBindingLabel(key.label, rawSub);
            }
          }

          const rgbClass = keyColors
            ? isLit
              ? "keycap-rgb-lit"
              : "keycap-rgb-off"
            : "";

          const ledStyle =
            keyColors && isLit && color
              ? ({ "--key-led": rgbToHex(color.r, color.g, color.b) } as React.CSSProperties)
              : undefined;

          return (
            <button
              key={key.index}
              type="button"
              className={`keycap ${rgbClass} ${showSub ? "remapped" : ""} ${isSelected ? "selected" : ""}`}
              style={{
                left,
                top,
                width: w,
                height: h,
                fontSize: labelFontSize,
                ...ledStyle,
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
              title={`${key.label} (索引 ${key.index})${showSub && rawSub ? ` · ${rawSub}` : ""}${keyColors ? (isLit && color ? ` · LED ${rgbToHex(color.r, color.g, color.b)}` : " · LED 已熄灭") : ""}`}
              aria-label={`按键 ${key.label}${showSub && rawSub ? `，当前绑定 ${rawSub}` : ""}`}
              aria-pressed={isSelected}
            >
              <span
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  maxWidth: "100%",
                  paddingBottom: keyColors ? 4 : 0,
                }}
              >
                <span style={{ lineHeight: 1.05 }}>{key.label}</span>
                {showSub && rawSub && (
                  <span className="keycap-sub" style={{ fontSize: subFontSize }}>
                    {rawSub}
                  </span>
                )}
              </span>
              {keyColors && <span className="keycap-led-bar" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

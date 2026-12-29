import { useEffect, useRef, useState } from "react";
import { Battery, BatteryCharging, Gauge, Sliders } from "lucide-react";
import { MouseVisualG3m } from "../components/MouseVisualG3m";
import type { G3mProEdit, G3mProStatus } from "../types";

interface MousePageProps {
  status: G3mProStatus | null;
  busy: boolean;
  onEdit: (edit: G3mProEdit, successMsg: string) => Promise<void>;
}

type MouseTab = "dpi" | "sensor";

const POLLING_OPTIONS = [125, 250, 500, 1000];
const DEBOUNCE_OPTIONS = [4, 6, 8, 10, 12];
const LIFT_OPTIONS = [
  { id: "Low", label: "低 (Low)" },
  { id: "Medium", label: "中 (Medium)" },
  { id: "High", label: "高 (High)" },
];

const QUICK_DPI_PRESETS = [800, 1200, 1600, 2400, 3200];

export function MousePage({ status, busy, onEdit }: MousePageProps) {
  const [tab, setTab] = useState<MouseTab>("dpi");
  const [dpiDrafts, setDpiDrafts] = useState<Record<number, number>>({});
  const [colorDrafts, setColorDrafts] = useState<Record<number, string>>({});
  const colorTimersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const timers = colorTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const connected = Boolean(status?.connected && status.settings);
  const settings = status?.settings;
  const activeStage = settings?.stages.find((s) => s.slot === settings.activeSlot);

  const commitDpi = async (slot: number, rawVal: number) => {
    const step = settings?.dpiStep ?? 50;
    const base = settings?.dpiBase ?? 50;
    const snapped = Math.max(
      base,
      Math.min(26000, base + Math.round((rawVal - base) / step) * step)
    );
    await onEdit(
      { kind: "dpi", slot, dpi: snapped },
      `档位 ${slot + 1} 已设为 ${snapped} DPI`
    );
    setDpiDrafts((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const scheduleStageColor = (slot: number, color: string) => {
    setColorDrafts((prev) => ({ ...prev, [slot]: color }));
    const existing = colorTimersRef.current[slot];
    if (existing !== undefined) window.clearTimeout(existing);
    colorTimersRef.current[slot] = window.setTimeout(async () => {
      delete colorTimersRef.current[slot];
      await onEdit(
        { kind: "color", slot, color },
        `已更新档位 ${slot + 1} 指示灯颜色`
      );
      setColorDrafts((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
    }, 220);
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">鼠标 · HECATE G3M PRO</h1>
          <p className="page-subtitle">
            {connected
              ? `${status?.connectionType} · VID 0x${status?.vid.toString(16).toUpperCase()} / PID 0x${status?.pid.toString(16).toUpperCase()} · 传感器 ${settings?.sensorId}`
              : "未检测到鼠标，请确认已插入 USB-C 数据线或 2.4G 无线接收器。"}
          </p>
        </div>
        {connected && status?.battery && (
          <span className="badge badge-ok" style={{ padding: "6px 12px", fontSize: 13 }}>
            {status.battery.state === "Charging" || status.battery.state === "Full" ? (
              <BatteryCharging size={15} />
            ) : (
              <Battery size={15} />
            )}
            {status.battery.percent}%
            {status.battery.state === "Charging"
              ? " · 充电中"
              : status.battery.state === "Full"
                ? " · 已充满"
                : status.battery.state === "Discharging"
                  ? " · 无线供电"
                  : ""}
          </span>
        )}
      </div>

      {!connected && (
        <div className="notice-banner">
          <span>
            如果使用的是 2.4G 无线接收器，请先轻晃鼠标唤醒后再点击左侧「首页 → 刷新设备」。
          </span>
        </div>
      )}

      <div className="m3-tabs" role="tablist" aria-label="鼠标功能分页">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "dpi"}
          className={`m3-tab ${tab === "dpi" ? "active" : ""}`}
          onClick={() => setTab("dpi")}
        >
          <Gauge size={16} /> DPI 与指示灯
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sensor"}
          className={`m3-tab ${tab === "sensor" ? "active" : ""}`}
          onClick={() => setTab("sensor")}
        >
          <Sliders size={16} /> 传感器与回报率
        </button>
      </div>

      <div className="mouse-layout">
        <MouseVisualG3m
          ledColor={
            activeStage
              ? colorDrafts[activeStage.slot] ?? activeStage.color
              : "#3e6837"
          }
          activeDpi={settings?.activeDpi ?? 0}
          pollingRateHz={settings?.pollingRateHz ?? 1000}
          connected={connected}
        />

        {tab === "dpi" && (
          <section className="m3-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 className="section-title">DPI 档位（共 7 档）</h2>
                <p className="caption" style={{ margin: "3px 0 0" }}>
                  每次修改都会自动写入并重新回读校验字节，确保设置真实生效。
                </p>
              </div>
              {busy && <span className="badge badge-primary">正在写入并校验…</span>}
            </div>

            {connected && activeStage && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="caption">当前档位快捷 DPI：</span>
                {QUICK_DPI_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-sm ${activeStage.dpi === preset ? "btn-filled" : "btn-tonal"}`}
                    disabled={busy || activeStage.dpi === preset}
                    onClick={() => void commitDpi(activeStage.slot, preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(settings?.stages ?? []).map((stage) => {
                const isActive = stage.slot === settings?.activeSlot;
                const val = dpiDrafts[stage.slot] ?? stage.dpi;
                return (
                  <div key={stage.slot} className={`dpi-row ${isActive ? "active" : ""}`}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isActive ? "btn-filled" : "btn-outlined"}`}
                      disabled={busy || !stage.enabled || isActive}
                      onClick={() =>
                        onEdit(
                          { kind: "activeStage", slot: stage.slot },
                          `已切换到档位 ${stage.slot + 1} (${stage.dpi} DPI)`
                        )
                      }
                      style={{ minWidth: 82 }}
                    >
                      {isActive ? "当前" : `档位 ${stage.slot + 1}`}
                    </button>

                    <input
                      type="color"
                      className="color-input"
                      aria-label={`档位 ${stage.slot + 1} 指示灯颜色`}
                      value={colorDrafts[stage.slot] ?? stage.color}
                      disabled={busy}
                      onChange={(e) => scheduleStageColor(stage.slot, e.target.value)}
                    />

                    <div style={{ flex: 1, minWidth: 160, display: "flex", alignItems: "center", gap: 10 }}>
                      <input
                        type="range"
                        className="m3-slider"
                        min={settings?.dpiBase ?? 50}
                        max={26000}
                        step={settings?.dpiStep ?? 50}
                        value={val}
                        disabled={busy}
                        aria-label={`档位 ${stage.slot + 1} DPI 滑块`}
                        onChange={(e) =>
                          setDpiDrafts((prev) => ({ ...prev, [stage.slot]: Number(e.target.value) }))
                        }
                      />
                      <input
                        type="number"
                        className="m3-input"
                        style={{ width: 88, minHeight: 34 }}
                        min={settings?.dpiBase ?? 50}
                        max={26000}
                        step={settings?.dpiStep ?? 50}
                        value={val}
                        disabled={busy}
                        aria-label={`档位 ${stage.slot + 1} DPI 数值`}
                        onChange={(e) =>
                          setDpiDrafts((prev) => ({ ...prev, [stage.slot]: Number(e.target.value) }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && val !== stage.dpi) {
                            void commitDpi(stage.slot, val);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-tonal btn-sm"
                        disabled={busy || val === stage.dpi}
                        onClick={() => void commitDpi(stage.slot, val)}
                      >
                        应用
                      </button>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={stage.enabled}
                      aria-label={`启用档位 ${stage.slot + 1}`}
                      className={`m3-switch ${stage.enabled ? "checked" : ""}`}
                      disabled={busy || isActive}
                      onClick={() =>
                        onEdit(
                          { kind: "stageEnabled", slot: stage.slot, enabled: !stage.enabled },
                          `${stage.enabled ? "已禁用" : "已启用"}档位 ${stage.slot + 1}`
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === "sensor" && (
          <section className="m3-card">
            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">回报率 (Polling Rate)</span>
                <span className="caption">高回报率响应更跟手，无线模式下会略微增加耗电。</span>
              </div>
              <div className="segmented" role="group" aria-label="回报率">
                {POLLING_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    className={settings?.pollingRateHz === rate ? "active" : ""}
                    disabled={busy || !connected}
                    onClick={() =>
                      onEdit({ kind: "pollingRate", rate }, `回报率已设为 ${rate} Hz`)
                    }
                  >
                    {rate} Hz
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">按键去抖动 (Debounce)</span>
                <span className="caption">越低延迟越小；如出现双击误触，可适当调高。</span>
              </div>
              <div className="segmented" role="group" aria-label="按键去抖动">
                {DEBOUNCE_OPTIONS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    className={settings?.debounceMs === ms ? "active" : ""}
                    disabled={busy || !connected}
                    onClick={() =>
                      onEdit({ kind: "debounce", milliseconds: ms }, `去抖动已设为 ${ms} ms`)
                    }
                  >
                    {ms} ms
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">静默高度 (LOD)</span>
                <span className="caption">抬起鼠标停止追踪的距离。</span>
              </div>
              <div className="segmented" role="group" aria-label="静默高度">
                {LIFT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={settings?.liftOffDistance === opt.id ? "active" : ""}
                    disabled={busy || !connected}
                    onClick={() =>
                      onEdit({ kind: "liftOff", level: opt.id }, `静默高度已设为 ${opt.label}`)
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">直线修正 (Angle Snapping)</span>
                <span className="caption">自动平滑微小抖动，适合绘图或办公直线移动；FPS 游戏建议关闭。</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings?.angleSnapping)}
                aria-label="直线修正"
                className={`m3-switch ${settings?.angleSnapping ? "checked" : ""}`}
                disabled={busy || !connected}
                onClick={() =>
                  onEdit(
                    { kind: "angleSnapping", enabled: !settings?.angleSnapping },
                    `已${settings?.angleSnapping ? "关闭" : "开启"}直线修正`
                  )
                }
              />
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">波纹控制 (Ripple Control)</span>
                <span className="caption">高 DPI 下抑制微小传感器抖动。</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings?.rippleControl)}
                aria-label="波纹控制"
                className={`m3-switch ${settings?.rippleControl ? "checked" : ""}`}
                disabled={busy || !connected}
                onClick={() =>
                  onEdit(
                    { kind: "rippleControl", enabled: !settings?.rippleControl },
                    `已${settings?.rippleControl ? "关闭" : "开启"}波纹控制`
                  )
                }
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

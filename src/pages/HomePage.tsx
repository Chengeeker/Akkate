import { Keyboard, Mouse, RefreshCw, Zap, ChevronRight, BatteryCharging, Battery } from "lucide-react";
import { AKKO_LED_EFFECTS, rgbToHex } from "../data/akko5108bLayout";
import type { NavPage, OverviewState, QuickPreset } from "../types";

interface HomePageProps {
  overview: OverviewState;
  presets: QuickPreset[];
  busy: boolean;
  onRefresh: () => void;
  onNavigate: (page: NavPage) => void;
  onApplyPreset: (preset: QuickPreset) => void;
}

export function HomePage({
  overview,
  presets,
  busy,
  onRefresh,
  onNavigate,
  onApplyPreset,
}: HomePageProps) {
  const kb = overview.keyboard;
  const mouse = overview.mouse;
  const kbEffect = kb ? AKKO_LED_EFFECTS.find((e) => e.id === kb.led.mode)?.name ?? `模式 ${kb.led.mode}` : "—";
  const kbHex = kb ? rgbToHex(kb.led.r, kb.led.g, kb.led.b) : "var(--md-primary)";
  const activeStage = mouse?.settings?.stages.find((s) => s.slot === mouse.settings?.activeSlot);
  const batteryText = mouse?.battery
    ? mouse.battery.state === "Charging"
      ? `${mouse.battery.percent}% 充电中`
      : mouse.battery.state === "Full"
        ? `${mouse.battery.percent}% 已充满`
        : `${mouse.battery.percent}% 放电中`
    : "未读取";

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">外设总览</h1>
          <p className="page-subtitle">统一管理 Akko 5108B 键盘与 HECATE G3M PRO 鼠标，原生 HID 直连。</p>
        </div>
        <button type="button" className="btn btn-text" onClick={onRefresh} disabled={busy}>
          <RefreshCw size={15} />
          刷新设备
        </button>
      </div>

      <div className="home-grid">
        <section className="m3-card" aria-label="我的设备">
          <div>
            <h2 className="section-title">我的设备</h2>
            <p className="caption" style={{ margin: "3px 0 0" }}>
              无需后台服务或管理员权限，直接读写设备配置区。
            </p>
          </div>

          {/* Akko 5108B */}
          <div className="device-item">
            <div className="device-card-head">
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div className="device-icon-box">
                  <Keyboard size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>Akko 5108B</div>
                  <div className="caption">
                    {kb?.connected
                      ? `${kb.connectionType} · ${kb.protocolFamily} · ${kb.firmwareVersion || "v3"}`
                      : "未检测到设备（请确认 USB 有线直连）"}
                  </div>
                </div>
              </div>
              <span className={`badge ${kb?.connected ? "badge-ok" : ""}`}>
                {kb?.connected ? "已连接" : "未连接"}
              </span>
            </div>

            {kb?.connected && (
              <div className="metric-strip">
                <div className="metric">
                  <span className="metric-label">当前配置</span>
                  <span className="metric-val">配置 {kb.activeProfile + 1}</span>
                </div>
                <div className="metric">
                  <span className="metric-label">主灯效</span>
                  <span className="metric-val">
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: kb.led.dazzle ? "linear-gradient(135deg,#ff5f6d,#ffc371,#47cacc)" : kbHex,
                        boxShadow: "inset 0 0 0 1px rgba(128,128,128,0.28)",
                      }}
                    />
                    {kbEffect}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">亮度 / 速度</span>
                  <span className="metric-val">{kb.led.brightness}/4 · {kb.led.speed}/4</span>
                </div>
                <div className="metric">
                  <span className="metric-label">设备 ID</span>
                  <span className="metric-val">0x{kb.deviceId.toString(16).toUpperCase().padStart(4, "0")}</span>
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-text btn-sm"
                onClick={() => onNavigate("keyboard")}
              >
                进入配置 <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* HECATE G3M PRO */}
          <div className="device-item">
            <div className="device-card-head">
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div className="device-icon-box">
                  <Mouse size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>HECATE G3M PRO</div>
                  <div className="caption">
                    {mouse?.connected
                      ? `${mouse.connectionType} · 传感器 ID ${mouse.settings?.sensorId ?? "—"}`
                      : "未检测到设备（请插入 USB-C 线或 2.4G 接收器）"}
                  </div>
                </div>
              </div>
              <span className={`badge ${mouse?.connected ? "badge-ok" : ""}`}>
                {mouse?.connected ? "已连接" : "未连接"}
              </span>
            </div>

            {mouse?.connected && mouse.settings && (
              <div className="metric-strip">
                <div className="metric">
                  <span className="metric-label">电量状态</span>
                  <span className="metric-val">
                    {mouse.battery?.state === "Charging" || mouse.battery?.state === "Full" ? (
                      <BatteryCharging size={15} />
                    ) : (
                      <Battery size={15} />
                    )}
                    <span className="battery-bar" aria-hidden="true">
                      <span
                        className="battery-fill"
                        style={{
                          width: `${mouse.battery?.percent ?? 0}%`,
                          background:
                            (mouse.battery?.percent ?? 100) <= 20
                              ? "var(--md-error)"
                              : "var(--md-ok)",
                        }}
                      />
                    </span>
                    {batteryText}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">当前 DPI</span>
                  <span className="metric-val">
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: activeStage?.color ?? "var(--md-primary)",
                        boxShadow: "inset 0 0 0 1px rgba(128,128,128,0.28)",
                      }}
                    />
                    {mouse.settings.activeDpi}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">回报率</span>
                  <span className="metric-val">{mouse.settings.pollingRateHz} Hz</span>
                </div>
                <div className="metric">
                  <span className="metric-label">去抖动 / LOD</span>
                  <span className="metric-val">
                    {mouse.settings.debounceMs ?? "—"} ms · {mouse.settings.liftOffDistance ?? "—"}
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-text btn-sm"
                onClick={() => onNavigate("mouse")}
              >
                进入配置 <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Right card: Quick Presets */}
        <section className="m3-card" aria-label="快捷场景">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div>
              <h2 className="section-title">快捷场景</h2>
              <p className="caption" style={{ margin: "3px 0 0" }}>
                一键联动切换键鼠灯效、DPI 与回报率。
              </p>
            </div>
            <button
              type="button"
              className="btn btn-text btn-sm"
              onClick={() => onNavigate("presets")}
            >
              管理
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {presets.slice(0, 4).map((preset) => (
              <div
                key={preset.id}
                className="m3-inset"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Zap size={15} color="var(--md-primary)" />
                    {preset.name}
                  </div>
                  <div className="caption" style={{ marginTop: 2 }}>{preset.description}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-filled btn-sm"
                  disabled={busy || (!kb?.connected && !mouse?.connected)}
                  onClick={() => onApplyPreset(preset)}
                >
                  应用
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

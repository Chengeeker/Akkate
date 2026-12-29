import { useEffect, useRef, useState } from "react";
import { Battery, BatteryCharging, Gauge, Sliders, MousePointerClick, MonitorCog, RotateCcw } from "lucide-react";
import { api } from "../api/bridge";
import { MouseVisualG3m } from "../components/MouseVisualG3m";
import { HID_KEY_OPTIONS } from "../data/akko5108bLayout";
import type { G3mButtonSlot, G3mProEdit, G3mProStatus, SystemMouseSettings } from "../types";

interface MousePageProps {
  status: G3mProStatus | null;
  busy: boolean;
  onEdit: (edit: G3mProEdit, successMsg: string) => Promise<void>;
  onStatusUpdate: (next: G3mProStatus) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type MouseTab = "dpi" | "sensor" | "buttons" | "system";

const POLLING_OPTIONS = [125, 250, 500, 1000];
const DEBOUNCE_OPTIONS = [4, 6, 8, 10, 12];
const LIFT_OPTIONS = [
  { id: "Low", label: "低 (Low)" },
  { id: "Medium", label: "中 (Medium)" },
  { id: "High", label: "高 (High)" },
];
const QUICK_DPI_PRESETS = [800, 1200, 1600, 2400, 3200];

const MOUSE_TARGET_OPTIONS: Array<{ label: string; raw: [number, number, number] }> = [
  { label: "鼠标左键", raw: [0x10, 0x01, 0x00] },
  { label: "鼠标右键", raw: [0x10, 0x02, 0x00] },
  { label: "鼠标中键", raw: [0x10, 0x04, 0x00] },
  { label: "鼠标后退", raw: [0x10, 0x08, 0x01] },
  { label: "鼠标前进", raw: [0x10, 0x10, 0x01] },
];

export function MousePage({ status, busy, onEdit, onStatusUpdate, onNotify }: MousePageProps) {
  const [tab, setTab] = useState<MouseTab>("dpi");
  const [dpiDrafts, setDpiDrafts] = useState<Record<number, number>>({});
  const [colorDrafts, setColorDrafts] = useState<Record<number, string>>({});
  const colorTimersRef = useRef<Record<number, number>>({});

  // Buttons mapping state
  const [buttons, setButtons] = useState<G3mButtonSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [btnKind, setBtnKind] = useState<"mouse" | "dpi_cycle" | "keyboard" | "empty">("mouse");
  const [btnMouseIdx, setBtnMouseIdx] = useState(0);
  const [btnMods, setBtnMods] = useState(0);
  const [btnHidCode, setBtnHidCode] = useState(0x06);
  const [btnBusy, setBtnBusy] = useState(false);

  // Windows system mouse settings
  const [sysSettings, setSysSettings] = useState<SystemMouseSettings>({
    pointerSpeed: 10,
    enhancePrecision: false,
    doubleClickMs: 500,
    wheelLines: 3,
  });
  const [sysBusy, setSysBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const timers = colorTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const connected = Boolean(status?.connected && status.settings);
  const settings = status?.settings;
  const activeStage = settings?.stages.find((s) => s.slot === settings.activeSlot);

  useEffect(() => {
    if (tab === "buttons" && connected) {
      api
        .hecateReadButtons()
        .then((list) => {
          setButtons(list);
          if (selectedSlot === null && list.length > 0) setSelectedSlot(list[0].slot);
        })
        .catch((e) => onNotify(String(e), true));
    } else if (tab === "system") {
      api
        .getSystemMouseSettings()
        .then(setSysSettings)
        .catch((e) => onNotify(String(e), true));
    }
  }, [tab, connected, selectedSlot, onNotify]);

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

  const saveSysSettings = async (next: SystemMouseSettings, msg?: string) => {
    setSysSettings(next);
    setSysBusy(true);
    try {
      const saved = await api.setSystemMouseSettings(next);
      setSysSettings(saved);
      if (msg) onNotify(msg);
    } catch (e) {
      onNotify(String(e), true);
    } finally {
      setSysBusy(false);
    }
  };

  const handleSaveButton = async () => {
    if (selectedSlot === null) return;
    let raw: [number, number, number] = [0, 0, 0];
    if (btnKind === "mouse") {
      raw = MOUSE_TARGET_OPTIONS[btnMouseIdx].raw;
    } else if (btnKind === "dpi_cycle") {
      raw = [0x13, 0x03, 0x00];
    } else if (btnKind === "keyboard") {
      raw = [0x20, btnMods, btnHidCode];
    }
    setBtnBusy(true);
    try {
      const updated = await api.hecateSetButton(selectedSlot, raw);
      setButtons(updated);
      onNotify(`槽位 ${selectedSlot} 按键映射已写入并校验`);
    } catch (e) {
      onNotify(String(e), true);
    } finally {
      setBtnBusy(false);
    }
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
        <button type="button" role="tab" aria-selected={tab === "dpi"} className={`m3-tab ${tab === "dpi" ? "active" : ""}`} onClick={() => setTab("dpi")}>
          <Gauge size={16} /> DPI 与指示灯
        </button>
        <button type="button" role="tab" aria-selected={tab === "sensor"} className={`m3-tab ${tab === "sensor" ? "active" : ""}`} onClick={() => setTab("sensor")}>
          <Sliders size={16} /> 传感器与回报率
        </button>
        <button type="button" role="tab" aria-selected={tab === "buttons"} className={`m3-tab ${tab === "buttons" ? "active" : ""}`} onClick={() => setTab("buttons")}>
          <MousePointerClick size={16} /> 按键映射
        </button>
        <button type="button" role="tab" aria-selected={tab === "system"} className={`m3-tab ${tab === "system" ? "active" : ""}`} onClick={() => setTab("system")}>
          <MonitorCog size={16} /> 系统与高级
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

        {tab === "buttons" && (
          <section className="m3-card">
            <div>
              <h2 className="section-title">鼠标按键映射（0x07 读取 / 0x0B·0x09 回读校验写入）</h2>
              <p className="caption" style={{ margin: "3px 0 0" }}>
                选中任意槽位即可修改目标功能。写入后会强制回读校验，若当前接收器固件忽略写入会明确提示且不损坏原配置。
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {buttons.map((b) => {
                const active = selectedSlot === b.slot;
                return (
                  <button
                    key={b.slot}
                    type="button"
                    className={`palette-option ${active ? "active" : ""}`}
                    onClick={() => setSelectedSlot(b.slot)}
                    style={{ width: "100%", textAlign: "left" }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ fontWeight: 600, minWidth: 96 }}>{b.name}</span>
                      <span>{b.label}</span>
                    </span>
                    <span className="caption" style={{ fontFamily: "ui-monospace, Consolas, monospace" }}>
                      {b.raw.map((v) => v.toString(16).toUpperCase().padStart(2, "0")).join(" ")}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedSlot !== null && (
              <div className="m3-inset" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="segmented" role="group" aria-label="目标动作类型" style={{ alignSelf: "flex-start" }}>
                  <button type="button" className={btnKind === "mouse" ? "active" : ""} onClick={() => setBtnKind("mouse")}>鼠标按键</button>
                  <button type="button" className={btnKind === "dpi_cycle" ? "active" : ""} onClick={() => setBtnKind("dpi_cycle")}>DPI 循环</button>
                  <button type="button" className={btnKind === "keyboard" ? "active" : ""} onClick={() => setBtnKind("keyboard")}>键盘按键</button>
                  <button type="button" className={btnKind === "empty" ? "active" : ""} onClick={() => setBtnKind("empty")}>取消分配</button>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {btnKind === "mouse" && (
                    <select className="m3-select" value={btnMouseIdx} onChange={(e) => setBtnMouseIdx(Number(e.target.value))}>
                      {MOUSE_TARGET_OPTIONS.map((opt, idx) => (
                        <option key={opt.label} value={idx}>{opt.label}</option>
                      ))}
                    </select>
                  )}

                  {btnKind === "keyboard" && (
                    <>
                      <select className="m3-select" value={btnHidCode} onChange={(e) => setBtnHidCode(Number(e.target.value))}>
                        {HID_KEY_OPTIONS.map((k) => (
                          <option key={k.code} value={k.code}>{k.label}</option>
                        ))}
                      </select>
                      {[
                        { bit: 0x01, label: "Ctrl" },
                        { bit: 0x02, label: "Shift" },
                        { bit: 0x04, label: "Alt" },
                        { bit: 0x08, label: "Win" },
                      ].map((m) => (
                        <button
                          key={m.bit}
                          type="button"
                          className={`mod-chip ${(btnMods & m.bit) !== 0 ? "active" : ""}`}
                          onClick={() => setBtnMods((p) => p ^ m.bit)}
                        >
                          {m.label}
                        </button>
                      ))}
                    </>
                  )}

                  <button
                    type="button"
                    className="btn btn-filled"
                    disabled={btnBusy || !connected}
                    onClick={handleSaveButton}
                  >
                    {btnBusy ? "正在写入校验…" : "写入并校验"}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {tab === "system" && (
          <section className="m3-card">
            <div>
              <h2 className="section-title">Windows 系统鼠标参数</h2>
              <p className="caption" style={{ margin: "3px 0 0" }}>
                直接对接 Windows 系统 API（与 HECATE Connect 同款项），无需常驻后台进程。
              </p>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">指针移动速度：{sysSettings.pointerSpeed} / 20</span>
                <span className="caption">默认值为 10（1:1 无插值）。</span>
              </div>
              <div style={{ width: 220, display: "flex", alignItems: "center", gap: 10 }}>
                <input
                  type="range"
                  className="m3-slider"
                  min={1}
                  max={20}
                  step={1}
                  value={sysSettings.pointerSpeed}
                  disabled={sysBusy}
                  onChange={(e) =>
                    setSysSettings((p) => ({ ...p, pointerSpeed: Number(e.target.value) }))
                  }
                  onMouseUp={() => void saveSysSettings(sysSettings)}
                  onKeyUp={() => void saveSysSettings(sysSettings)}
                />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">提高指针精确度</span>
                <span className="caption">Windows 鼠标加速度，FPS 游戏玩家通常建议关闭。</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sysSettings.enhancePrecision}
                className={`m3-switch ${sysSettings.enhancePrecision ? "checked" : ""}`}
                disabled={sysBusy}
                onClick={() =>
                  void saveSysSettings(
                    { ...sysSettings, enhancePrecision: !sysSettings.enhancePrecision },
                    `已${sysSettings.enhancePrecision ? "关闭" : "开启"}提高指针精确度`
                  )
                }
              />
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">双击速度：{sysSettings.doubleClickMs} ms</span>
                <span className="caption">数值越小，双击判定间隔越快（默认 500 ms）。</span>
              </div>
              <div style={{ width: 220 }}>
                <input
                  type="range"
                  className="m3-slider"
                  min={200}
                  max={900}
                  step={25}
                  value={sysSettings.doubleClickMs}
                  disabled={sysBusy}
                  onChange={(e) =>
                    setSysSettings((p) => ({ ...p, doubleClickMs: Number(e.target.value) }))
                  }
                  onMouseUp={() => void saveSysSettings(sysSettings)}
                  onKeyUp={() => void saveSysSettings(sysSettings)}
                />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-row-text">
                <span className="setting-row-title">滚轮每次滚动</span>
                <span className="caption">设置滚动一格对应的行数或整屏滚动。</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <select
                  className="m3-select"
                  value={sysSettings.wheelLines < 0 ? -1 : sysSettings.wheelLines}
                  disabled={sysBusy}
                  onChange={(e) =>
                    void saveSysSettings(
                      { ...sysSettings, wheelLines: Number(e.target.value) },
                      "滚轮滚动设置已更新"
                    )
                  }
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>{n} 行</option>
                  ))}
                  <option value={-1}>每次滚动一屏</option>
                </select>
              </div>
            </div>

            <div className="setting-row" style={{ borderBottom: "none" }}>
              <div className="setting-row-text">
                <span className="setting-row-title">恢复鼠标默认传感器配置</span>
                <span className="caption">重置 7 档 DPI、1000 Hz、8 ms 去抖动与默认指示灯颜色。</span>
              </div>
              {confirmReset ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy || !connected}
                    onClick={async () => {
                      setConfirmReset(false);
                      try {
                        const s = await api.hecateFactoryReset();
                        onStatusUpdate(s);
                        onNotify("鼠标已恢复默认传感器配置");
                      } catch (e) {
                        onNotify(String(e), true);
                      }
                    }}
                  >
                    确认恢复？
                  </button>
                  <button type="button" className="btn btn-text btn-sm" onClick={() => setConfirmReset(false)}>
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-outlined btn-sm"
                  disabled={busy || !connected}
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={14} /> 恢复默认
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

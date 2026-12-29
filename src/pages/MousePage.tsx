import { useEffect, useRef, useState } from "react";
import {
  Battery,
  BatteryCharging,
  Gauge,
  Sliders,
  MousePointerClick,
  Terminal,
  MonitorCog,
  RotateCcw,
  Download,
  ArrowRight,
  Radio,
  Plus,
  Trash2,
  Circle,
  Square,
  ArrowUp,
  ArrowDown,
  Search,
} from "lucide-react";
import { api } from "../api/bridge";
import { MouseVisualG3m } from "../components/MouseVisualG3m";
import {
  HID_KEY_GROUPS,
  HID_KEY_OPTIONS,
  domCodeToHid,
  keycodeLabel,
} from "../data/akko5108bLayout";
import type {
  G3mButtonSlot,
  G3mMacro,
  G3mMacroEvent,
  G3mProEdit,
  G3mProStatus,
  SystemMouseSettings,
} from "../types";

interface MousePageProps {
  status: G3mProStatus | null;
  busy: boolean;
  onEdit: (edit: G3mProEdit, successMsg: string) => Promise<void>;
  onStatusUpdate: (next: G3mProStatus) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type MouseTab = "dpi" | "sensor" | "buttons" | "macros" | "system";
type BtnKind = "mouse" | "keyboard" | "dpi" | "macro" | "empty";

const POLLING_OPTIONS = [125, 250, 500, 1000];
const DEBOUNCE_OPTIONS = [4, 6, 8, 10, 12];
const LIFT_OPTIONS = [
  { id: "Low", label: "低 (Low)" },
  { id: "Medium", label: "中 (Medium)" },
  { id: "High", label: "高 (High)" },
];
const QUICK_DPI_PRESETS = [800, 1200, 1600, 2400, 3200];

const MOUSE_TARGET_OPTIONS: Array<{ label: string; raw: [number, number, number]; code: number }> = [
  { label: "鼠标左键", raw: [0x10, 0x01, 0x00], code: 0x01 },
  { label: "鼠标右键", raw: [0x10, 0x02, 0x00], code: 0x02 },
  { label: "鼠标中键", raw: [0x10, 0x04, 0x00], code: 0x04 },
  { label: "鼠标后退", raw: [0x10, 0x08, 0x01], code: 0x08 },
  { label: "鼠标前进", raw: [0x10, 0x10, 0x01], code: 0x10 },
];

const OFFICE_SHORTCUTS: Array<{ label: string; mods: number; code: number }> = [
  { label: "复制 (Ctrl+C)", mods: 0x10, code: 0x06 },
  { label: "粘贴 (Ctrl+V)", mods: 0x10, code: 0x19 },
  { label: "剪切 (Ctrl+X)", mods: 0x10, code: 0x1b },
  { label: "撤销 (Ctrl+Z)", mods: 0x10, code: 0x1d },
  { label: "保存 (Ctrl+S)", mods: 0x10, code: 0x16 },
  { label: "全选 (Ctrl+A)", mods: 0x10, code: 0x04 },
  { label: "查找 (Ctrl+F)", mods: 0x10, code: 0x09 },
];

const DPI_ACTIONS: Array<{ label: string; raw: [number, number, number] }> = [
  { label: "DPI 循环", raw: [0x13, 0x03, 0x00] },
  { label: "DPI +", raw: [0x13, 0x01, 0x00] },
  { label: "DPI -", raw: [0x13, 0x02, 0x00] },
];

function modifierLabel(code: number): string {
  const map: Record<number, string> = {
    0x01: "左 Ctrl",
    0x02: "左 Shift",
    0x04: "左 Alt",
    0x08: "左 Win",
    0x10: "右 Ctrl",
    0x20: "右 Shift",
    0x40: "右 Alt",
    0x80: "右 Win",
  };
  return map[code] ?? `修饰键 0x${code.toString(16).toUpperCase()}`;
}

function mouseCodeLabel(code: number): string {
  return MOUSE_TARGET_OPTIONS.find((m) => m.code === code)?.label ?? `鼠标键 0x${code.toString(16).toUpperCase()}`;
}

function eventToModBit(code: string): number | null {
  switch (code) {
    case "ControlLeft": return 0x01;
    case "ShiftLeft": return 0x02;
    case "AltLeft": return 0x04;
    case "MetaLeft": return 0x08;
    case "ControlRight": return 0x10;
    case "ShiftRight": return 0x20;
    case "AltRight": return 0x40;
    case "MetaRight": return 0x80;
    default: return null;
  }
}

export function MousePage({ status, busy, onEdit, onStatusUpdate, onNotify }: MousePageProps) {
  const [tab, setTab] = useState<MouseTab>("dpi");
  const [dpiDrafts, setDpiDrafts] = useState<Record<number, number>>({});
  const [colorDrafts, setColorDrafts] = useState<Record<number, string>>({});
  const colorTimersRef = useRef<Record<number, number>>({});

  // Buttons mapping state
  const [buttons, setButtons] = useState<G3mButtonSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number>(3);
  const [importedBanner, setImportedBanner] = useState(false);
  const [btnKind, setBtnKind] = useState<BtnKind>("mouse");
  const [btnMouseIdx, setBtnMouseIdx] = useState(0);
  const [btnMods, setBtnMods] = useState(0);
  const [btnHidCode, setBtnHidCode] = useState(0x06);
  const [btnDpiMode, setBtnDpiMode] = useState<"cycle" | "up" | "down" | "fire">("cycle");
  const [fireInterval, setFireInterval] = useState(50);
  const [fireCount, setFireCount] = useState(3);
  const [btnMacroIdx, setBtnMacroIdx] = useState(0);
  const [btnMacroMode, setBtnMacroMode] = useState<"count" | "hold" | "toggle">("count");
  const [btnMacroRepeat, setBtnMacroRepeat] = useState(1);
  const [btnBusy, setBtnBusy] = useState(false);
  const [capturingKey, setCapturingKey] = useState(false);
  const [keyFilter, setKeyFilter] = useState("");

  // Macros state
  const [macros, setMacros] = useState<G3mMacro[]>([]);
  const [selectedMacroId, setSelectedMacroId] = useState<string | null>(null);
  const [macroBusy, setMacroBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const lastRecTimeRef = useRef(0);
  const [addKeyCode, setAddKeyCode] = useState(0x04);
  const [addMouseCode, setAddMouseCode] = useState(0x01);
  const [addDelay, setAddDelay] = useState(25);
  const [batchDelay, setBatchDelay] = useState(20);

  // Windows system mouse settings
  const [sysSettings, setSysSettings] = useState<SystemMouseSettings>({
    pointerSpeed: 10,
    enhancePrecision: false,
    doubleClickMs: 500,
    wheelLines: 3,
  });
  const [sysBusy, setSysBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const connected = Boolean(status?.connected && status.settings);
  const settings = status?.settings;
  const activeStage = settings?.stages.find((s) => s.slot === settings.activeSlot);
  const activeButton = buttons.find((b) => b.slot === selectedSlot) ?? null;
  const activeMacro = macros.find((m) => m.id === selectedMacroId) ?? null;

  useEffect(() => {
    const timers = colorTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (tab !== "buttons" && capturingKey) setCapturingKey(false);
    if (tab !== "macros" && recording) setRecording(false);
  }, [tab, capturingKey, recording]);

  // Load buttons, macros, or system settings when tab opens
  useEffect(() => {
    if (tab === "buttons") {
      api
        .hecateGetMacros()
        .then(setMacros)
        .catch(() => {});
      if (connected) {
        api
          .hecateReadButtons()
          .then((res) => {
            setButtons(res.slots);
            if (res.importedFromOfficial) {
              setImportedBanner(true);
              onNotify("已自动识别并导入 HECATE Connect 的按键映射");
            }
          })
          .catch((e) => onNotify(String(e), true));
      }
    } else if (tab === "macros") {
      api
        .hecateGetMacros()
        .then((list) => {
          setMacros(list);
          if (list.length > 0 && !selectedMacroId) setSelectedMacroId(list[0].id);
        })
        .catch((e) => onNotify(String(e), true));
    } else if (tab === "system") {
      api
        .getSystemMouseSettings()
        .then(setSysSettings)
        .catch((e) => onNotify(String(e), true));
    }
  }, [tab, connected, onNotify, selectedMacroId]);

  // Auto-sync right-hand inspector with selected button slot
  useEffect(() => {
    if (!activeButton) return;
    const [b0, b1, b2] = activeButton.raw;
    if (b0 === 0x00) {
      setBtnKind("empty");
    } else if (b0 === 0x10) {
      setBtnKind("mouse");
      const idx = MOUSE_TARGET_OPTIONS.findIndex((m) => m.code === b1);
      setBtnMouseIdx(idx >= 0 ? idx : 0);
    } else if (b0 === 0x13) {
      setBtnKind("dpi");
      setBtnDpiMode(b1 === 0x01 ? "up" : b1 === 0x02 ? "down" : "cycle");
    } else if (b0 === 0x16) {
      setBtnKind("dpi");
      setBtnDpiMode("fire");
      setFireInterval(Math.max(1, b1 || 50));
      setFireCount(Math.max(1, b2 || 3));
    } else if (b0 === 0x20) {
      setBtnKind("keyboard");
      // Normalize both left & right modifier nibbles into bit 0..3 for toggle chips (writing uses official 0x10/0x20/0x40/0x80 or 0x01..0x08)
      setBtnMods(b1);
      setBtnHidCode(b2 || 0x06);
    } else if (b0 === 0x70) {
      setBtnKind("macro");
      setBtnMacroIdx(b1);
      setBtnMacroMode("count");
      setBtnMacroRepeat(Math.max(1, b2 || 1));
    } else if (b0 === 0x71) {
      setBtnKind("macro");
      setBtnMacroIdx(b1);
      setBtnMacroMode(b2 === 1 ? "toggle" : "hold");
    }
  }, [activeButton]);

  // Live key/combo capture on Buttons tab
  useEffect(() => {
    if (!capturingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setCapturingKey(false);
        return;
      }
      if (eventToModBit(e.code) !== null) return;
      const hid = domCodeToHid(e.code);
      if (hid === null) return;
      let mods = 0;
      if (e.ctrlKey) mods |= 0x10;
      if (e.shiftKey) mods |= 0x20;
      if (e.altKey) mods |= 0x40;
      if (e.metaKey) mods |= 0x80;
      setBtnKind("keyboard");
      setBtnMods(mods);
      setBtnHidCode(hid);
      setCapturingKey(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturingKey]);

  // Live macro recorder on Macros tab
  useEffect(() => {
    if (!recording || !selectedMacroId) return;
    lastRecTimeRef.current = performance.now();
    const pushEvent = (kind: G3mMacroEvent["kind"], code: number, isDown: boolean) => {
      const now = performance.now();
      const delayMs = Math.max(5, Math.min(5000, Math.round(now - lastRecTimeRef.current)));
      lastRecTimeRef.current = now;
      setMacros((prev) =>
        prev.map((m) => {
          if (m.id !== selectedMacroId || m.events.length >= 250) return m;
          return { ...m, events: [...m.events, { kind, code, isDown, delayMs }] };
        })
      );
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault();
      const mod = eventToModBit(e.code);
      if (mod !== null) {
        pushEvent("modifier", mod, true);
        return;
      }
      const hid = domCodeToHid(e.code);
      if (hid !== null) pushEvent("key", hid, true);
    };
    const onUp = (e: KeyboardEvent) => {
      e.preventDefault();
      const mod = eventToModBit(e.code);
      if (mod !== null) {
        pushEvent("modifier", mod, false);
        return;
      }
      const hid = domCodeToHid(e.code);
      if (hid !== null) pushEvent("key", hid, false);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [recording, selectedMacroId]);

  const commitDpi = async (slot: number, rawVal: number) => {
    const step = settings?.dpiStep ?? 50;
    const base = settings?.dpiBase ?? 50;
    const snapped = Math.max(base, Math.min(26000, base + Math.round((rawVal - base) / step) * step));
    await onEdit({ kind: "dpi", slot, dpi: snapped }, `档位 ${slot + 1} 已设为 ${snapped} DPI`);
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
      await onEdit({ kind: "color", slot, color }, `已更新档位 ${slot + 1} 指示灯颜色`);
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
    if (!activeButton) return;
    let raw: [number, number, number] = [0, 0, 0];
    if (btnKind === "mouse") {
      raw = MOUSE_TARGET_OPTIONS[btnMouseIdx].raw;
    } else if (btnKind === "keyboard") {
      raw = [0x20, btnMods, btnHidCode];
    } else if (btnKind === "dpi") {
      raw =
        btnDpiMode === "up"
          ? [0x13, 0x01, 0x00]
          : btnDpiMode === "down"
            ? [0x13, 0x02, 0x00]
            : btnDpiMode === "fire"
              ? [0x16, Math.max(1, Math.min(255, fireInterval)), Math.max(1, Math.min(255, fireCount))]
              : [0x13, 0x03, 0x00];
    } else if (btnKind === "macro") {
      if (macros.length === 0) {
        onNotify("请先在「宏管理」创建至少一个宏", true);
        return;
      }
      const idx = Math.max(0, Math.min(macros.length - 1, btnMacroIdx));
      raw =
        btnMacroMode === "count"
          ? [0x70, idx, Math.max(1, Math.min(255, btnMacroRepeat))]
          : [0x71, idx, btnMacroMode === "toggle" ? 1 : 0];
    }

    setBtnBusy(true);
    try {
      if (btnKind === "macro" && macros.length > 0) {
        await api.hecateSaveMacros(macros, true);
      }
      const updated = await api.hecateSetButton(selectedSlot, raw);
      setButtons(updated);
      setImportedBanner(false);
      onNotify(`${activeButton.name} 已写入鼠标闪存`);
    } catch (e) {
      onNotify(String(e), true);
    } finally {
      setBtnBusy(false);
    }
  };

  const handleRestoreSingleDefault = async () => {
    if (!activeButton) return;
    setBtnBusy(true);
    try {
      const updated = await api.hecateSetButton(selectedSlot, activeButton.defaultRaw);
      setButtons(updated);
      onNotify(`${activeButton.name} 已恢复出厂默认`);
    } catch (e) {
      onNotify(String(e), true);
    } finally {
      setBtnBusy(false);
    }
  };

  const handleCreateMacro = () => {
    const id = `m_${Date.now()}`;
    const next: G3mMacro = { id, name: `宏 ${macros.length + 1}`, events: [] };
    setMacros((prev) => [...prev, next]);
    setSelectedMacroId(id);
  };

  const handleDeleteMacro = (id: string) => {
    const next = macros.filter((m) => m.id !== id);
    setMacros(next);
    if (selectedMacroId === id) {
      setSelectedMacroId(next[0]?.id ?? null);
    }
  };

  const updateActiveMacro = (fn: (m: G3mMacro) => G3mMacro) => {
    if (!selectedMacroId) return;
    setMacros((prev) => prev.map((m) => (m.id === selectedMacroId ? fn(m) : m)));
  };

  const moveMacroEvent = (idx: number, dir: -1 | 1) => {
    updateActiveMacro((m) => {
      const target = idx + dir;
      if (target < 0 || target >= m.events.length) return m;
      const copy = m.events.slice();
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...m, events: copy };
    });
  };

  const handleSaveMacros = async (syncToHardware: boolean) => {
    setMacroBusy(true);
    try {
      const saved = await api.hecateSaveMacros(macros, syncToHardware);
      setMacros(saved);
      onNotify(syncToHardware ? "鼠标宏已保存并同步到硬件 (0x15)" : "鼠标宏已保存到本地");
    } catch (e) {
      onNotify(String(e), true);
    } finally {
      setMacroBusy(false);
    }
  };

  const targetButtonPreview = (() => {
    if (btnKind === "empty") return "已禁用 / 未分配";
    if (btnKind === "mouse") return MOUSE_TARGET_OPTIONS[btnMouseIdx]?.label ?? "鼠标按键";
    if (btnKind === "dpi") {
      if (btnDpiMode === "up") return "DPI +";
      if (btnDpiMode === "down") return "DPI -";
      if (btnDpiMode === "fire") return `火力键 (${fireInterval}ms × ${fireCount}发)`;
      return "DPI 循环";
    }
    if (btnKind === "macro") {
      const m = macros[btnMacroIdx];
      const name = m ? m.name : `宏 #${btnMacroIdx + 1}`;
      if (btnMacroMode === "hold") return `${name} (按住循环)`;
      if (btnMacroMode === "toggle") return `${name} (开关循环)`;
      return `${name} (×${btnMacroRepeat}次)`;
    }
    const mods: string[] = [];
    if (btnMods & 0x11) mods.push("Ctrl");
    if (btnMods & 0x22) mods.push("Shift");
    if (btnMods & 0x44) mods.push("Alt");
    if (btnMods & 0x88) mods.push("Win");
    const k = keycodeLabel(btnHidCode);
    return mods.length ? `${mods.join("+")}+${k}` : k;
  })();

  const normalizedFilter = keyFilter.trim().toLowerCase();
  const filteredKeyGroups = normalizedFilter
    ? HID_KEY_GROUPS.map((g) => ({
        ...g,
        keys: g.keys.filter((k) => k.label.toLowerCase().includes(normalizedFilter)),
      })).filter((g) => g.keys.length > 0)
    : HID_KEY_GROUPS;

  const isWideTab = tab === "buttons" || tab === "macros";

  return (
    <div className={`page-stack ${isWideTab ? "wide" : ""}`}>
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
          <span>如果使用的是 2.4G 无线接收器，请先轻晃鼠标唤醒后再点击左侧「首页 → 刷新设备」。</span>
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
        <button type="button" role="tab" aria-selected={tab === "macros"} className={`m3-tab ${tab === "macros" ? "active" : ""}`} onClick={() => setTab("macros")}>
          <Terminal size={16} /> 宏管理
        </button>
        <button type="button" role="tab" aria-selected={tab === "system"} className={`m3-tab ${tab === "system" ? "active" : ""}`} onClick={() => setTab("system")}>
          <MonitorCog size={16} /> 系统与高级
        </button>
      </div>

      {(tab === "dpi" || tab === "sensor" || tab === "system") && (
        <div className="mouse-layout">
          <MouseVisualG3m
            ledColor={activeStage ? colorDrafts[activeStage.slot] ?? activeStage.color : "#3e6837"}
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
                          onChange={(e) =>
                            setDpiDrafts((prev) => ({ ...prev, [stage.slot]: Number(e.target.value) }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && val !== stage.dpi) void commitDpi(stage.slot, val);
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
                      onClick={() => onEdit({ kind: "pollingRate", rate }, `回报率已设为 ${rate} Hz`)}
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
                      onClick={() => onEdit({ kind: "debounce", milliseconds: ms }, `去抖动已设为 ${ms} ms`)}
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
                      onClick={() => onEdit({ kind: "liftOff", level: opt.id }, `静默高度已设为 ${opt.label}`)}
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
                <div style={{ width: 220 }}>
                  <input
                    type="range"
                    className="m3-slider"
                    min={1}
                    max={20}
                    step={1}
                    value={sysSettings.pointerSpeed}
                    disabled={sysBusy}
                    onChange={(e) => setSysSettings((p) => ({ ...p, pointerSpeed: Number(e.target.value) }))}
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
                    onChange={(e) => setSysSettings((p) => ({ ...p, doubleClickMs: Number(e.target.value) }))}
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
                <select
                  className="m3-select"
                  value={sysSettings.wheelLines < 0 ? -1 : sysSettings.wheelLines}
                  disabled={sysBusy}
                  onChange={(e) =>
                    void saveSysSettings({ ...sysSettings, wheelLines: Number(e.target.value) }, "滚轮滚动设置已更新")
                  }
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>{n} 行</option>
                  ))}
                  <option value={-1}>每次滚动一屏</option>
                </select>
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
      )}

      {tab === "buttons" && (
        <div className="mouse-buttons-layout">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <MouseVisualG3m
              ledColor={activeStage ? colorDrafts[activeStage.slot] ?? activeStage.color : "#3e6837"}
              activeDpi={settings?.activeDpi ?? 0}
              pollingRateHz={settings?.pollingRateHz ?? 1000}
              connected={connected}
              interactive
              buttons={buttons}
              selectedSlot={selectedSlot}
              onSelectSlot={setSelectedSlot}
            />

            <div className="m3-card" style={{ gap: 10, padding: "14px 16px" }}>
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={btnBusy || !connected}
                onClick={async () => {
                  setBtnBusy(true);
                  try {
                    const next = await api.hecateImportOfficialButtons();
                    setButtons(next);
                    setImportedBanner(false);
                    onNotify("已从 HECATE Connect 导入并恢复到鼠标闪存");
                  } catch (e) {
                    onNotify(String(e), true);
                  } finally {
                    setBtnBusy(false);
                  }
                }}
              >
                <Download size={15} /> 从 HECATE Connect 导入并写入鼠标
              </button>
              <button
                type="button"
                className="btn btn-outlined btn-sm"
                disabled={btnBusy || !connected}
                onClick={async () => {
                  setBtnBusy(true);
                  try {
                    const next = await api.hecateResetButtons();
                    setButtons(next);
                    onNotify("所有鼠标按键已恢复出厂默认");
                  } catch (e) {
                    onNotify(String(e), true);
                  } finally {
                    setBtnBusy(false);
                  }
                }}
              >
                <RotateCcw size={15} /> 恢复全部按键默认
              </button>
              <p className="caption" style={{ margin: 0, lineHeight: 1.5 }}>
                说明：G3M PRO 硬件指令 0x07 仅返回出厂默认槽位表；Akkate 会完整保留全部自定义映射，通过 0x09 一次性写入闪存并在本地持久化记录。
              </p>
            </div>
          </div>

          <section className="m3-card">
            {importedBanner && (
              <div className="notice-banner">
                <span>已自动识别到 HECATE Connect 本地配置；点击左侧「从 HECATE Connect 导入并写入鼠标」可一键恢复到硬件闪存。</span>
              </div>
            )}

            <div className="remap-summary">
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="caption">
                  当前选中物理按键 {activeButton ? `· 槽位 #${activeButton.slot}` : ""}
                  {activeButton?.raw
                    ? ` · 字节 ${activeButton.raw.map((v) => v.toString(16).toUpperCase().padStart(2, "0")).join(" ")}`
                    : ""}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span className="remap-key-badge">{activeButton?.name ?? "未选择"}</span>
                  <ArrowRight size={18} color="var(--md-on-surface-variant)" />
                  <span className="remap-target-badge">{targetButtonPreview}</span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {activeButton?.isCustom && (
                  <button
                    type="button"
                    className="btn btn-outlined btn-sm"
                    disabled={btnBusy || !connected}
                    onClick={handleRestoreSingleDefault}
                  >
                    恢复此键默认
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-filled"
                  disabled={btnBusy || !connected || !activeButton}
                  onClick={handleSaveButton}
                >
                  {btnBusy ? "正在写入…" : "写入鼠标闪存"}
                </button>
              </div>
            </div>

            <div className="segmented" role="group" aria-label="动作类型" style={{ alignSelf: "flex-start", flexWrap: "wrap" }}>
              {(
                [
                  { id: "mouse", label: "鼠标按键" },
                  { id: "keyboard", label: "键盘与快捷键" },
                  { id: "dpi", label: "DPI 与火力" },
                  { id: "macro", label: "触发宏" },
                  { id: "empty", label: "禁用此键" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={btnKind === item.id ? "active" : ""}
                  onClick={() => {
                    setCapturingKey(false);
                    setBtnKind(item.id);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {btnKind === "mouse" && (
              <div className="option-picker-grid">
                {MOUSE_TARGET_OPTIONS.map((opt, idx) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`picker-btn ${btnMouseIdx === idx ? "active" : ""}`}
                    onClick={() => setBtnMouseIdx(idx)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {btnKind === "keyboard" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <h3 className="picker-group-title">常用办公快捷预设（一键填入）</h3>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {OFFICE_SHORTCUTS.map((sc) => {
                      const active = btnMods === sc.mods && btnHidCode === sc.code;
                      return (
                        <button
                          key={sc.label}
                          type="button"
                          className={`btn btn-sm ${active ? "btn-filled" : "btn-tonal"}`}
                          onClick={() => {
                            setBtnMods(sc.mods);
                            setBtnHidCode(sc.code);
                          }}
                        >
                          {sc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div className="mod-chips">
                    <button
                      type="button"
                      className={`btn btn-sm ${capturingKey ? "btn-danger" : "btn-tonal"}`}
                      onClick={() => setCapturingKey((v) => !v)}
                    >
                      <Radio size={15} />
                      {capturingKey ? "请按下按键/组合键（Esc 取消）" : "按键捕获"}
                    </button>
                    {(
                      [
                        { mask: 0x11, setBit: 0x10, label: "Ctrl" },
                        { mask: 0x22, setBit: 0x20, label: "Shift" },
                        { mask: 0x44, setBit: 0x40, label: "Alt" },
                        { mask: 0x88, setBit: 0x80, label: "Win" },
                      ] as const
                    ).map((m) => {
                      const checked = (btnMods & m.mask) !== 0;
                      return (
                        <button
                          key={m.label}
                          type="button"
                          className={`mod-chip ${checked ? "active" : ""}`}
                          onClick={() =>
                            setBtnMods((prev) => (checked ? prev & ~m.mask : prev | m.setBit))
                          }
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                    <Search size={15} style={{ position: "absolute", left: 12, color: "var(--md-on-surface-variant)", pointerEvents: "none" }} />
                    <input
                      type="text"
                      className="m3-input"
                      style={{ paddingLeft: 34, width: 190 }}
                      placeholder="筛选按键…"
                      value={keyFilter}
                      onChange={(e) => setKeyFilter(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12, maxHeight: 320, overflowY: "auto", paddingRight: 4 }}>
                  {filteredKeyGroups.map((group) => (
                    <div key={group.title}>
                      <h3 className="picker-group-title">{group.title}</h3>
                      <div className="key-picker-grid">
                        {group.keys.map((k) => (
                          <button
                            key={k.code}
                            type="button"
                            className={`picker-btn ${btnHidCode === k.code ? "active" : ""}`}
                            onClick={() => setBtnHidCode(k.code)}
                          >
                            {k.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {btnKind === "dpi" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="option-picker-grid">
                  {DPI_ACTIONS.map((d) => {
                    const mode = d.raw[1] === 0x01 ? "up" : d.raw[1] === 0x02 ? "down" : "cycle";
                    return (
                      <button
                        key={d.label}
                        type="button"
                        className={`picker-btn ${btnDpiMode === mode ? "active" : ""}`}
                        onClick={() => setBtnDpiMode(mode)}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={`picker-btn ${btnDpiMode === "fire" ? "active" : ""}`}
                    onClick={() => setBtnDpiMode("fire")}
                  >
                    火力连发键
                  </button>
                </div>

                {btnDpiMode === "fire" && (
                  <div className="m3-inset" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                      间隔 (ms)
                      <input
                        type="number"
                        className="m3-input"
                        style={{ width: 90, minHeight: 36 }}
                        min={1}
                        max={255}
                        value={fireInterval}
                        onChange={(e) => setFireInterval(Math.max(1, Math.min(255, Number(e.target.value) || 1)))}
                      />
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                      连发次数
                      <input
                        type="number"
                        className="m3-input"
                        style={{ width: 90, minHeight: 36 }}
                        min={1}
                        max={255}
                        value={fireCount}
                        onChange={(e) => setFireCount(Math.max(1, Math.min(255, Number(e.target.value) || 1)))}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {btnKind === "macro" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {macros.length === 0 ? (
                  <div className="notice-banner">
                    <span>尚未创建鼠标宏，请先前往「宏管理」新增并编辑宏。</span>
                    <button type="button" className="btn btn-tonal btn-sm" onClick={() => setTab("macros")}>
                      前往宏管理
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="option-picker-grid">
                      {macros.map((m, idx) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`picker-btn ${btnMacroIdx === idx ? "active" : ""}`}
                          onClick={() => setBtnMacroIdx(idx)}
                        >
                          #{idx + 1} · {m.name} ({m.events.length}步)
                        </button>
                      ))}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <div className="segmented" role="group" aria-label="宏触发方式">
                        <button type="button" className={btnMacroMode === "count" ? "active" : ""} onClick={() => setBtnMacroMode("count")}>执行指定次数</button>
                        <button type="button" className={btnMacroMode === "hold" ? "active" : ""} onClick={() => setBtnMacroMode("hold")}>按住循环</button>
                        <button type="button" className={btnMacroMode === "toggle" ? "active" : ""} onClick={() => setBtnMacroMode("toggle")}>开关循环</button>
                      </div>
                      {btnMacroMode === "count" && (
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                          次数
                          <input
                            type="number"
                            className="m3-input"
                            style={{ width: 80, minHeight: 36 }}
                            min={1}
                            max={255}
                            value={btnMacroRepeat}
                            onChange={(e) => setBtnMacroRepeat(Math.max(1, Math.min(255, Number(e.target.value) || 1)))}
                          />
                        </label>
                      )}
                    </div>
                    <p className="caption" style={{ margin: 0 }}>
                      点击「写入鼠标闪存」时会自动通过 0x15 同步当前宏列表到鼠标，再绑定按键。
                    </p>
                  </>
                )}
              </div>
            )}

            {btnKind === "empty" && (
              <div className="notice-banner">
                <span>点击「写入鼠标闪存」后，<strong>{activeButton?.name}</strong> 将不再响应任何操作。</span>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "macros" && (
        <div className="mouse-macros-layout">
          <section className="m3-card" style={{ gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 className="section-title">宏列表</h2>
              <button type="button" className="btn btn-tonal btn-sm" onClick={handleCreateMacro}>
                <Plus size={14} /> 新建
              </button>
            </div>
            {macros.length === 0 ? (
              <p className="caption" style={{ margin: 0 }}>暂无鼠标宏，点击右上角「新建」开始。</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {macros.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`macro-list-item ${selectedMacroId === m.id ? "active" : ""}`}
                    onClick={() => setSelectedMacroId(m.id)}
                  >
                    <span style={{ fontWeight: 600, fontSize: 13 }}>#{idx + 1} · {m.name}</span>
                    <span className="caption" style={{ color: "inherit", opacity: 0.78 }}>{m.events.length} / 250 步</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn btn-filled btn-sm"
              disabled={macroBusy || (!connected && macros.length === 0)}
              onClick={() => void handleSaveMacros(connected)}
              style={{ marginTop: 4 }}
            >
              {macroBusy ? "正在保存…" : connected ? "保存并同步到鼠标" : "保存到本地"}
            </button>
          </section>

          <section className="m3-card">
            {!activeMacro ? (
              <div style={{ padding: "28px 0", textAlign: "center" }}>
                <p className="caption" style={{ margin: 0 }}>请在左侧选择或新建一个鼠标宏，支持键盘、修饰键与鼠标按键混合录制（单宏上限 250 步）。</p>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <input
                    type="text"
                    className="m3-input"
                    style={{ width: 220, fontWeight: 600 }}
                    value={activeMacro.name}
                    aria-label="宏名称"
                    onChange={(e) => updateActiveMacro((m) => ({ ...m, name: e.target.value }))}
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${recording ? "btn-danger" : "btn-tonal"}`}
                      onClick={() => setRecording((v) => !v)}
                    >
                      {recording ? (
                        <>
                          <Square size={14} /> 停止录制 ({activeMacro.events.length}/250)
                        </>
                      ) : (
                        <>
                          <Circle size={14} /> 开始录制
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outlined btn-sm"
                      onClick={() => updateActiveMacro((m) => ({ ...m, events: [] }))}
                    >
                      清空步骤
                    </button>
                    <button
                      type="button"
                      className="btn btn-outlined btn-sm"
                      onClick={() => handleDeleteMacro(activeMacro.id)}
                    >
                      <Trash2 size={14} /> 删除宏
                    </button>
                  </div>
                </div>

                {recording && (
                  <div className="notice-banner">
                    <span>正在录制键盘与修饰键操作… 直接按下目标按键即可自动记录间隔（再次点击「停止录制」结束）。</span>
                  </div>
                )}

                <div className="m3-inset" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <select className="m3-select" value={addKeyCode} onChange={(e) => setAddKeyCode(Number(e.target.value))}>
                    {HID_KEY_OPTIONS.map((k) => (
                      <option key={k.code} value={k.code}>{k.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-tonal btn-sm"
                    onClick={() =>
                      updateActiveMacro((m) => ({
                        ...m,
                        events: [
                          ...m.events,
                          { kind: "key" as const, code: addKeyCode, isDown: true, delayMs: addDelay },
                          { kind: "key" as const, code: addKeyCode, isDown: false, delayMs: addDelay },
                        ].slice(0, 250),
                      }))
                    }
                  >
                    <Plus size={14} /> 键盘点按
                  </button>

                  <select className="m3-select" value={addMouseCode} onChange={(e) => setAddMouseCode(Number(e.target.value))}>
                    {MOUSE_TARGET_OPTIONS.map((mt) => (
                      <option key={mt.code} value={mt.code}>{mt.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-tonal btn-sm"
                    onClick={() =>
                      updateActiveMacro((m) => ({
                        ...m,
                        events: [
                          ...m.events,
                          { kind: "mouse" as const, code: addMouseCode, isDown: true, delayMs: addDelay },
                          { kind: "mouse" as const, code: addMouseCode, isDown: false, delayMs: addDelay },
                        ].slice(0, 250),
                      }))
                    }
                  >
                    <Plus size={14} /> 鼠标点按
                  </button>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                    延迟
                    <input
                      type="number"
                      className="m3-input"
                      style={{ width: 68, minHeight: 32, padding: "0 8px" }}
                      min={1}
                      max={5000}
                      value={addDelay}
                      onChange={(e) => setAddDelay(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
                    />
                    ms
                  </label>

                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
                    <input
                      type="number"
                      className="m3-input"
                      style={{ width: 68, minHeight: 32, padding: "0 8px" }}
                      min={1}
                      max={5000}
                      value={batchDelay}
                      onChange={(e) => setBatchDelay(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
                    />
                    <button
                      type="button"
                      className="btn btn-outlined btn-sm"
                      onClick={() =>
                        updateActiveMacro((m) => ({
                          ...m,
                          events: m.events.map((ev) => ({ ...ev, delayMs: batchDelay })),
                        }))
                      }
                    >
                      统一延迟
                    </button>
                  </div>
                </div>

                {activeMacro.events.length === 0 ? (
                  <p className="caption" style={{ margin: "6px 0" }}>暂无步骤。点击「开始录制」实时捕获，或使用上方按钮手动插入键盘/鼠标动作。</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 360, overflowY: "auto" }}>
                    {activeMacro.events.map((ev, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: "7px 12px",
                          borderRadius: 12,
                          background: "var(--md-surface-container-low)",
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
                          <strong>#{idx + 1}</strong>
                          <span className="badge">
                            {ev.kind === "mouse" ? "鼠标" : ev.kind === "modifier" ? "修饰键" : "键盘"}
                          </span>
                          <span>
                            {ev.kind === "mouse"
                              ? mouseCodeLabel(ev.code)
                              : ev.kind === "modifier"
                                ? modifierLabel(ev.code)
                                : keycodeLabel(ev.code)}
                          </span>
                          <span>{ev.isDown ? "按下 ↓" : "抬起 ↑"}</span>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--md-on-surface-variant)" }}>
                            延迟
                            <input
                              type="number"
                              className="m3-input"
                              style={{ width: 68, minHeight: 28, padding: "0 8px", borderRadius: 8 }}
                              min={1}
                              max={5000}
                              value={ev.delayMs}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(5000, Number(e.target.value) || 1));
                                updateActiveMacro((m) => ({
                                  ...m,
                                  events: m.events.map((item, i) => (i === idx ? { ...item, delayMs: val } : item)),
                                }));
                              }}
                            />
                            ms
                          </label>
                        </span>
                        <div style={{ display: "inline-flex", gap: 2 }}>
                          <button type="button" className="btn-icon" style={{ width: 32, height: 32, minHeight: 32 }} disabled={idx === 0} onClick={() => moveMacroEvent(idx, -1)} aria-label="上移">
                            <ArrowUp size={15} />
                          </button>
                          <button type="button" className="btn-icon" style={{ width: 32, height: 32, minHeight: 32 }} disabled={idx === activeMacro.events.length - 1} onClick={() => moveMacroEvent(idx, 1)} aria-label="下移">
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ width: 32, height: 32, minHeight: 32 }}
                            aria-label={`删除第 ${idx + 1} 步`}
                            onClick={() => updateActiveMacro((m) => ({ ...m, events: m.events.filter((_, i) => i !== idx) }))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

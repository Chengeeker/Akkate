import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles, Palette, Keyboard as KeyboardIcon, Terminal, Moon, Trash2, Plus, Circle, Square, Eraser } from "lucide-react";
import { api } from "../api/bridge";
import { KeyboardMatrix108 } from "../components/KeyboardMatrix108";
import {
  AKKO_5108B_KEYS,
  AKKO_LED_EFFECTS,
  HID_KEY_OPTIONS,
  MEDIA_KEY_OPTIONS,
  MOUSE_KEY_OPTIONS,
  describeBinding,
  domCodeToHid,
  hexToRgb,
  keycodeLabel,
  rgbToHex,
} from "../data/akko5108bLayout";
import type {
  AkkoLedParams,
  AkkoSleepTimes,
  AkkoStatus,
  KeyBinding,
  MacroDefinition,
  MacroEvent,
  RgbColor,
} from "../types";

interface KeyboardPageProps {
  status: AkkoStatus | null;
  busy: boolean;
  onStatusUpdate: (s: AkkoStatus) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type KbTab = "led" | "userpic" | "keymap" | "macro" | "sleep";

const SWATCHES = ["#ffffff", "#bef0b2", "#3e6837", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];

export function KeyboardPage({ status, busy, onStatusUpdate, onNotify }: KeyboardPageProps) {
  const [tab, setTab] = useState<KbTab>("led");
  const connected = Boolean(status?.connected);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const localDirtyUntilRef = useRef<number>(0);
  const ledThrottleRef = useRef<number | null>(null);
  const sideThrottleRef = useRef<number | null>(null);
  const pendingLedRef = useRef<AkkoLedParams | null>(null);
  const pendingSideRef = useRef<AkkoLedParams | null>(null);
  const syncedTimerRef = useRef<number | null>(null);

  // LED draft
  const [ledDraft, setLedDraft] = useState<AkkoLedParams>(
    status?.led ?? { mode: 1, speed: 2, brightness: 4, direction: 0, dazzle: false, r: 250, g: 255, b: 250, userpicSlot: 0 }
  );
  const [sideDraft, setSideDraft] = useState<AkkoLedParams>(
    status?.sideLed ?? { mode: 1, speed: 2, brightness: 4, direction: 0, dazzle: true, r: 255, g: 255, b: 255, userpicSlot: 0 }
  );

  // UserPic
  const [picSlot, setPicSlot] = useState(0);
  const [paintColor, setPaintColor] = useState("#3e6837");
  const [eraseMode, setEraseMode] = useState(false);
  const [keyColors, setKeyColors] = useState<RgbColor[]>(() =>
    Array.from({ length: 114 }, () => ({ r: 255, g: 255, b: 255 }))
  );

  // Keymap & Fn
  const [mapProfile, setMapProfile] = useState(status?.activeProfile ?? 0);
  const [mapLayer, setMapLayer] = useState<"base" | "fn_win" | "fn_mac">("base");
  const [bindings, setBindings] = useState<KeyBinding[]>([]);
  const [selectedKey, setSelectedKey] = useState<number | null>(0);
  const [bindKind, setBindKind] = useState<"hid" | "media" | "mouse" | "macro" | "disable">("hid");
  const [bindHidCode, setBindHidCode] = useState(0x04);
  const [bindMods, setBindMods] = useState(0);
  const [bindMediaIdx, setBindMediaIdx] = useState(0);
  const [bindMouseCode, setBindMouseCode] = useState(0x01);
  const [bindMacroIdx, setBindMacroIdx] = useState(0);

  // Macro editor
  const [macroSlot, setMacroSlot] = useState(0);
  const [macroRepeat, setMacroRepeat] = useState(1);
  const [macroEvents, setMacroEvents] = useState<MacroEvent[]>([]);
  const [newEventCode, setNewEventCode] = useState(0x04);
  const [newEventDelay, setNewEventDelay] = useState(30);
  const [recording, setRecording] = useState(false);
  const lastRecordTimeRef = useRef<number>(0);

  // Sleep & debounce
  const [sleepDraft, setSleepDraft] = useState<AkkoSleepTimes>(
    status?.sleep ?? { idle24gSec: 120, idleBtSec: 120, deep24gSec: 900, deepBtSec: 600 }
  );
  const [debounceDraft, setDebounceDraft] = useState(status?.debounceMs ?? 0);

  useEffect(() => {
    if (!status) return;
    if (Date.now() < localDirtyUntilRef.current) return;
    setLedDraft(status.led);
    setSideDraft(status.sideLed);
    setSleepDraft(status.sleep);
    setDebounceDraft(status.debounceMs);
  }, [status]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    api
      .onAkkoSync((payload) => {
        if (payload.status === "syncing") {
          setSyncState("syncing");
        } else if (payload.status === "synced") {
          setSyncState("synced");
          if (syncedTimerRef.current !== null) window.clearTimeout(syncedTimerRef.current);
          syncedTimerRef.current = window.setTimeout(() => setSyncState("idle"), 1600);
        } else {
          setSyncState("error");
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
      if (ledThrottleRef.current !== null) window.clearTimeout(ledThrottleRef.current);
      if (sideThrottleRef.current !== null) window.clearTimeout(sideThrottleRef.current);
      if (syncedTimerRef.current !== null) window.clearTimeout(syncedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (tab !== "macro" && recording) {
      setRecording(false);
    }
  }, [tab, recording]);

  useEffect(() => {
    if (!recording) return;
    lastRecordTimeRef.current = performance.now();
    const recordKey = (e: KeyboardEvent, isDown: boolean) => {
      if (e.repeat) return;
      const hid = domCodeToHid(e.code);
      if (hid === null) return;
      e.preventDefault();
      const now = performance.now();
      const delayMs = Math.max(10, Math.min(2000, Math.round(now - lastRecordTimeRef.current)));
      lastRecordTimeRef.current = now;
      setMacroEvents((prev) => {
        if (prev.length >= 64) return prev;
        return [...prev, { keycode: hid, isDown, delayMs }];
      });
    };
    const onDown = (e: KeyboardEvent) => recordKey(e, true);
    const onUp = (e: KeyboardEvent) => recordKey(e, false);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [recording]);

  useEffect(() => {
    if (!connected) return;
    if (tab === "userpic") {
      api.akkoReadUserpic(picSlot).then(setKeyColors).catch((e) => onNotify(String(e), true));
    } else if (tab === "keymap") {
      const loader =
        mapLayer === "base"
          ? api.akkoReadKeymap(mapProfile)
          : api.akkoReadFnLayer(mapLayer === "fn_win" ? 0 : 1, mapProfile);
      loader.then(setBindings).catch((e) => onNotify(String(e), true));
    } else if (tab === "macro") {
      api
        .akkoReadMacro(macroSlot)
        .then((def) => {
          setMacroRepeat(def.repeatCount);
          setMacroEvents(def.events);
        })
        .catch((e) => onNotify(String(e), true));
    }
  }, [connected, tab, picSlot, mapProfile, mapLayer, macroSlot, onNotify]);

  const applyLed = useCallback(
    async (next: AkkoLedParams) => {
      localDirtyUntilRef.current = Date.now() + 1200;
      setLedDraft(next);
      setSyncState("syncing");
      try {
        const s = await api.akkoSetLed(next);
        onStatusUpdate(s);
      } catch (e) {
        setSyncState("error");
        onNotify(String(e), true);
      }
    },
    [onNotify, onStatusUpdate]
  );

  const scheduleLed = useCallback(
    (next: AkkoLedParams) => {
      localDirtyUntilRef.current = Date.now() + 1200;
      setLedDraft(next);
      pendingLedRef.current = next;
      if (ledThrottleRef.current !== null) return;
      setSyncState("syncing");
      ledThrottleRef.current = window.setTimeout(async () => {
        ledThrottleRef.current = null;
        const payload = pendingLedRef.current;
        pendingLedRef.current = null;
        if (!payload) return;
        try {
          const s = await api.akkoSetLed(payload);
          onStatusUpdate(s);
        } catch (e) {
          setSyncState("error");
          onNotify(String(e), true);
        }
      }, 50);
    },
    [onNotify, onStatusUpdate]
  );

  const applySideLed = useCallback(
    async (next: AkkoLedParams) => {
      localDirtyUntilRef.current = Date.now() + 1200;
      setSideDraft(next);
      setSyncState("syncing");
      try {
        const s = await api.akkoSetSideLed(next);
        onStatusUpdate(s);
      } catch (e) {
        setSyncState("error");
        onNotify(String(e), true);
      }
    },
    [onNotify, onStatusUpdate]
  );

  const scheduleSideLed = useCallback(
    (next: AkkoLedParams) => {
      localDirtyUntilRef.current = Date.now() + 1200;
      setSideDraft(next);
      pendingSideRef.current = next;
      if (sideThrottleRef.current !== null) return;
      setSyncState("syncing");
      sideThrottleRef.current = window.setTimeout(async () => {
        sideThrottleRef.current = null;
        const payload = pendingSideRef.current;
        pendingSideRef.current = null;
        if (!payload) return;
        try {
          const s = await api.akkoSetSideLed(payload);
          onStatusUpdate(s);
        } catch (e) {
          setSyncState("error");
          onNotify(String(e), true);
        }
      }, 50);
    },
    [onNotify, onStatusUpdate]
  );

  const handleBindSave = async () => {
    if (selectedKey === null) return;
    let raw: [number, number, number, number] = [0, 0, 0, 0];
    if (bindKind === "hid") {
      raw = [0, bindMods, bindHidCode, 0];
    } else if (bindKind === "media") {
      const m = MEDIA_KEY_OPTIONS[bindMediaIdx];
      raw = [3, 0, m.lo, m.hi];
    } else if (bindKind === "mouse") {
      raw = [1, 0, bindMouseCode, 0];
    } else if (bindKind === "macro") {
      raw = [9, 0, bindMacroIdx, 0];
    } else {
      raw = [0, 0, 0, 0];
    }
    try {
      if (mapLayer === "base") {
        await api.akkoSetKey(mapProfile, selectedKey, 0, raw);
        setBindings(await api.akkoReadKeymap(mapProfile));
      } else {
        const sys = mapLayer === "fn_win" ? 0 : 1;
        await api.akkoSetFnKey(sys, mapProfile, selectedKey, raw);
        setBindings(await api.akkoReadFnLayer(sys, mapProfile));
      }
      onNotify("按键映射已写入键盘");
    } catch (e) {
      onNotify(String(e), true);
    }
  };

  const subtitleMap: Record<number, string> = {};
  for (const b of bindings) {
    subtitleMap[b.index] = describeBinding(b);
  }

  const selectedKeyDef = AKKO_5108B_KEYS.find((k) => k.index === selectedKey);

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">键盘 · Akko 5108B</h1>
          <p className="page-subtitle">
            {connected
              ? `${status?.connectionType} · ${status?.protocolFamily} · 设备 ID 0x${status?.deviceId.toString(16).toUpperCase().padStart(4, "0")} · ${status?.firmwareVersion}`
              : "未检测到 Akko 5108B 键盘，请确认 USB 有线直连并切到有线模式。"}
          </p>
        </div>
        {connected && (
          <div className="segmented" role="group" aria-label="键盘配置槽位">
            {[0, 1, 2, 3].map((p) => (
              <button
                key={p}
                type="button"
                className={status?.activeProfile === p ? "active" : ""}
                disabled={busy}
                onClick={async () => {
                  try {
                    const s = await api.akkoSetProfile(p);
                    onStatusUpdate(s);
                    setMapProfile(p);
                    onNotify(`已切换到键盘配置 ${p + 1}`);
                  } catch (e) {
                    onNotify(String(e), true);
                  }
                }}
              >
                配置 {p + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      {!connected && (
        <div className="notice-banner">
          <span>
            请将键盘背面开关拨到有线档（必要时按 Fn + U），再点击左侧「首页 → 刷新设备」。
          </span>
        </div>
      )}

      <div className="m3-tabs" role="tablist" aria-label="键盘功能分页">
        <button type="button" role="tab" aria-selected={tab === "led"} className={`m3-tab ${tab === "led" ? "active" : ""}`} onClick={() => setTab("led")}>
          <Sparkles size={16} /> 灯效与侧灯
        </button>
        <button type="button" role="tab" aria-selected={tab === "userpic"} className={`m3-tab ${tab === "userpic" ? "active" : ""}`} onClick={() => setTab("userpic")}>
          <Palette size={16} /> 单键改色
        </button>
        <button type="button" role="tab" aria-selected={tab === "keymap"} className={`m3-tab ${tab === "keymap" ? "active" : ""}`} onClick={() => setTab("keymap")}>
          <KeyboardIcon size={16} /> 改键与 Fn 层
        </button>
        <button type="button" role="tab" aria-selected={tab === "macro"} className={`m3-tab ${tab === "macro" ? "active" : ""}`} onClick={() => setTab("macro")}>
          <Terminal size={16} /> 宏编辑
        </button>
        <button type="button" role="tab" aria-selected={tab === "sleep"} className={`m3-tab ${tab === "sleep" ? "active" : ""}`} onClick={() => setTab("sleep")}>
          <Moon size={16} /> 高级与休眠
        </button>
      </div>

      {tab === "led" && (
        <>
          <section className="m3-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 className="section-title">主背光灯效</h2>
                <p className="caption" style={{ margin: "3px 0 0" }}>切换即时下发；连续操作自动合并写入避免总线拥塞。</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {syncState === "syncing" && <span className="badge badge-primary">同步中…</span>}
                {syncState === "synced" && <span className="badge badge-ok">已同步</span>}
                {syncState === "error" && <span className="badge">写入失败</span>}
              </div>
            </div>

            <div className="effect-grid">
              {AKKO_LED_EFFECTS.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  className={`effect-pill ${ledDraft.mode === ef.id ? "active" : ""}`}
                  disabled={busy || !connected}
                  onClick={() => applyLed({ ...ledDraft, mode: ef.id })}
                >
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{ef.name}</span>
                  <span className="caption" style={{ fontSize: 11 }}>{ef.en}</span>
                </button>
              ))}
            </div>

            <div className="two-col-grid">
              <div className="setting-row" style={{ borderBottom: "none", padding: 0 }}>
                <div className="setting-row-text" style={{ width: "100%" }}>
                  <span className="setting-row-title">亮度：{ledDraft.brightness} / 4</span>
                  <input
                    type="range"
                    className="m3-slider"
                    min={0}
                    max={4}
                    step={1}
                    value={ledDraft.brightness}
                    disabled={busy || !connected}
                    onChange={(e) => scheduleLed({ ...ledDraft, brightness: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="setting-row" style={{ borderBottom: "none", padding: 0 }}>
                <div className="setting-row-text" style={{ width: "100%" }}>
                  <span className="setting-row-title">速度：{ledDraft.speed} / 4</span>
                  <input
                    type="range"
                    className="m3-slider"
                    min={0}
                    max={4}
                    step={1}
                    value={ledDraft.speed}
                    disabled={busy || !connected}
                    onChange={(e) => scheduleLed({ ...ledDraft, speed: Number(e.target.value) })}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="color"
                  className="color-input"
                  aria-label="主背光颜色"
                  value={rgbToHex(ledDraft.r, ledDraft.g, ledDraft.b)}
                  disabled={busy || !connected || ledDraft.dazzle}
                  onChange={(e) => {
                    const c = hexToRgb(e.target.value);
                    scheduleLed({ ...ledDraft, ...c, dazzle: false });
                  }}
                />
                {SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`swatch ${!ledDraft.dazzle && rgbToHex(ledDraft.r, ledDraft.g, ledDraft.b) === hex ? "active" : ""}`}
                    style={{ background: hex }}
                    aria-label={`选择颜色 ${hex}`}
                    disabled={busy || !connected}
                    onClick={() => {
                      const c = hexToRgb(hex);
                      applyLed({ ...ledDraft, ...c, dazzle: false });
                    }}
                  />
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <div className="segmented" role="group" aria-label="灯效方向">
                  <button
                    type="button"
                    className={ledDraft.direction === 0 ? "active" : ""}
                    disabled={busy || !connected}
                    onClick={() => applyLed({ ...ledDraft, direction: 0 })}
                  >
                    正向
                  </button>
                  <button
                    type="button"
                    className={ledDraft.direction === 1 ? "active" : ""}
                    disabled={busy || !connected}
                    onClick={() => applyLed({ ...ledDraft, direction: 1 })}
                  >
                    反向
                  </button>
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                  <span className="setting-row-title">彩虹流光</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ledDraft.dazzle}
                    className={`m3-switch ${ledDraft.dazzle ? "checked" : ""}`}
                    disabled={busy || !connected}
                    onClick={() => applyLed({ ...ledDraft, dazzle: !ledDraft.dazzle })}
                  />
                </label>
              </div>
            </div>
          </section>

          <section className="m3-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 className="section-title">侧灯参数</h2>
                <p className="caption" style={{ margin: "3px 0 0" }}>独立控制机身侧边 RGB 灯带。</p>
              </div>
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={busy || !connected}
                onClick={() => applySideLed(sideDraft)}
              >
                写入侧灯
              </button>
            </div>
            <div className="two-col-grid">
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="setting-row-title">亮度：{sideDraft.brightness} / 4</span>
                <input
                  type="range"
                  className="m3-slider"
                  min={0}
                  max={4}
                  value={sideDraft.brightness}
                  disabled={busy || !connected}
                  onChange={(e) => scheduleSideLed({ ...sideDraft, brightness: Number(e.target.value) })}
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="setting-row-title">速度：{sideDraft.speed} / 4</span>
                <input
                  type="range"
                  className="m3-slider"
                  min={0}
                  max={4}
                  value={sideDraft.speed}
                  disabled={busy || !connected}
                  onChange={(e) => scheduleSideLed({ ...sideDraft, speed: Number(e.target.value) })}
                />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <select
                  className="m3-select"
                  value={sideDraft.mode}
                  disabled={busy || !connected}
                  onChange={(e) => applySideLed({ ...sideDraft, mode: Number(e.target.value) })}
                >
                  <option value={0}>关闭</option>
                  <option value={1}>常亮</option>
                  <option value={2}>呼吸</option>
                  <option value={3}>霓虹</option>
                  <option value={4}>波浪</option>
                </select>
                <input
                  type="color"
                  className="color-input"
                  value={rgbToHex(sideDraft.r, sideDraft.g, sideDraft.b)}
                  disabled={busy || !connected || sideDraft.dazzle}
                  onChange={(e) => {
                    const c = hexToRgb(e.target.value);
                    scheduleSideLed({ ...sideDraft, ...c, dazzle: false });
                  }}
                />
              </div>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <span className="setting-row-title">彩虹循环</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sideDraft.dazzle}
                  className={`m3-switch ${sideDraft.dazzle ? "checked" : ""}`}
                  disabled={busy || !connected}
                  onClick={() => applySideLed({ ...sideDraft, dazzle: !sideDraft.dazzle })}
                />
              </label>
            </div>
          </section>
        </>
      )}

      {tab === "userpic" && (
        <section className="m3-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div className="segmented" role="group" aria-label="自定义灯光槽位">
                {[0, 1, 2, 3].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={picSlot === slot ? "active" : ""}
                    onClick={() => setPicSlot(slot)}
                  >
                    槽位 {slot + 1}
                  </button>
                ))}
              </div>
              <input
                type="color"
                className="color-input"
                aria-label="画笔颜色"
                value={paintColor}
                onChange={(e) => setPaintColor(e.target.value)}
              />
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${paintColor === hex ? "active" : ""}`}
                  style={{ background: hex }}
                  onClick={() => setPaintColor(hex)}
                  aria-label={`画笔 ${hex}`}
                />
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn btn-sm ${eraseMode ? "btn-filled" : "btn-outlined"}`}
                onClick={() => setEraseMode((v) => !v)}
              >
                <Eraser size={15} /> {eraseMode ? "橡皮擦已开启" : "橡皮擦 (熄灭)"}
              </button>
              <button
                type="button"
                className="btn btn-outlined btn-sm"
                onClick={() => {
                  const c = hexToRgb(paintColor);
                  setEraseMode(false);
                  setKeyColors(Array.from({ length: 114 }, () => ({ ...c })));
                }}
              >
                全部填充
              </button>
              <button
                type="button"
                className="btn btn-outlined btn-sm"
                onClick={() => setKeyColors(Array.from({ length: 114 }, () => ({ r: 0, g: 0, b: 0 })))}
              >
                全部清空
              </button>
              <button
                type="button"
                className="btn btn-filled btn-sm"
                disabled={busy || !connected}
                onClick={async () => {
                  try {
                    await api.akkoSetUserpic(picSlot, keyColors);
                    const s = await api.akkoSetLed({ ...ledDraft, mode: 13, userpicSlot: picSlot });
                    onStatusUpdate(s);
                    onNotify(`已保存并启用自定义单键灯光（槽位 ${picSlot + 1}）`);
                  } catch (e) {
                    onNotify(String(e), true);
                  }
                }}
              >
                写入并启用
              </button>
            </div>
          </div>

          <KeyboardMatrix108
            selectedIndex={null}
            keyColors={keyColors}
            paintMode
            onSelectKey={(idx) => {
              const c = eraseMode ? { r: 0, g: 0, b: 0 } : hexToRgb(paintColor);
              setKeyColors((prev) => {
                const next = prev.slice();
                next[idx] = c;
                return next;
              });
            }}
          />
          <p className="caption" style={{ margin: 0 }}>
            点击或按住拖动涂抹按键颜色（开启橡皮擦可拖动熄灭）；完成后点「写入并启用」，键盘会自动切到自定义单键模式 (Mode 13)。
          </p>
        </section>
      )}

      {tab === "keymap" && (
        <section className="m3-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div className="segmented" role="group" aria-label="按键层">
              <button type="button" className={mapLayer === "base" ? "active" : ""} onClick={() => setMapLayer("base")}>
                标准层
              </button>
              <button type="button" className={mapLayer === "fn_win" ? "active" : ""} onClick={() => setMapLayer("fn_win")}>
                Fn 层 (Win)
              </button>
              <button type="button" className={mapLayer === "fn_mac" ? "active" : ""} onClick={() => setMapLayer("fn_mac")}>
                Fn 层 (Mac)
              </button>
            </div>
            <select
              className="m3-select"
              value={mapProfile}
              onChange={(e) => setMapProfile(Number(e.target.value))}
              aria-label="目标配置"
            >
              {[0, 1, 2, 3].map((p) => (
                <option key={p} value={p}>配置 {p + 1}</option>
              ))}
            </select>
          </div>

          <KeyboardMatrix108
            selectedIndex={selectedKey}
            onSelectKey={setSelectedKey}
            subtitleMap={subtitleMap}
          />

          <div className="m3-inset" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <span className="section-title">
                选中按键：{selectedKeyDef?.label ?? "未选中"} {selectedKey !== null ? `(索引 ${selectedKey})` : ""}
              </span>
              <span className="caption">
                当前：{selectedKey !== null ? describeBinding(bindings.find((b) => b.index === selectedKey)) : "—"}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <select className="m3-select" value={bindKind} onChange={(e) => setBindKind(e.target.value as typeof bindKind)}>
                <option value="hid">标准按键 / 组合键</option>
                <option value="media">多媒体 / 系统功能</option>
                <option value="mouse">鼠标按键</option>
                <option value="macro">触发宏</option>
                <option value="disable">禁用此键</option>
              </select>

              {bindKind === "hid" && (
                <>
                  <select className="m3-select" value={bindHidCode} onChange={(e) => setBindHidCode(Number(e.target.value))}>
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
                    <label key={m.bit} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13 }}>
                      <input
                        type="checkbox"
                        checked={(bindMods & m.bit) !== 0}
                        onChange={() => setBindMods((prev) => prev ^ m.bit)}
                      />
                      {m.label}
                    </label>
                  ))}
                </>
              )}

              {bindKind === "media" && (
                <select className="m3-select" value={bindMediaIdx} onChange={(e) => setBindMediaIdx(Number(e.target.value))}>
                  {MEDIA_KEY_OPTIONS.map((m, idx) => (
                    <option key={m.label} value={idx}>{m.label}</option>
                  ))}
                </select>
              )}

              {bindKind === "mouse" && (
                <select className="m3-select" value={bindMouseCode} onChange={(e) => setBindMouseCode(Number(e.target.value))}>
                  {MOUSE_KEY_OPTIONS.map((m) => (
                    <option key={m.code} value={m.code}>{m.label}</option>
                  ))}
                </select>
              )}

              {bindKind === "macro" && (
                <select className="m3-select" value={bindMacroIdx} onChange={(e) => setBindMacroIdx(Number(e.target.value))}>
                  {Array.from({ length: 16 }, (_, i) => (
                    <option key={i} value={i}>宏 {i + 1}</option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="btn btn-filled"
                disabled={busy || !connected || selectedKey === null}
                onClick={handleBindSave}
              >
                写入改键
              </button>
            </div>
          </div>
        </section>
      )}

      {tab === "macro" && (
        <section className="m3-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <select className="m3-select" value={macroSlot} onChange={(e) => setMacroSlot(Number(e.target.value))}>
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i} value={i}>宏槽位 {i + 1}</option>
                ))}
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                重复次数
                <input
                  type="number"
                  className="m3-input"
                  style={{ width: 72, minHeight: 34 }}
                  min={1}
                  max={999}
                  value={macroRepeat}
                  onChange={(e) => setMacroRepeat(Math.max(1, Number(e.target.value)))}
                />
              </label>
            </div>
            <button
              type="button"
              className="btn btn-filled btn-sm"
              disabled={busy || !connected}
              onClick={async () => {
                const def: MacroDefinition = { index: macroSlot, repeatCount: macroRepeat, events: macroEvents };
                try {
                  await api.akkoSetMacro(def);
                  onNotify(`宏 ${macroSlot + 1} 已写入键盘`);
                } catch (e) {
                  onNotify(String(e), true);
                }
              }}
            >
              保存到键盘
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <select className="m3-select" value={newEventCode} onChange={(e) => setNewEventCode(Number(e.target.value))}>
              {HID_KEY_OPTIONS.map((k) => (
                <option key={k.code} value={k.code}>{k.label}</option>
              ))}
            </select>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              延迟 (ms)
              <input
                type="number"
                className="m3-input"
                style={{ width: 80, minHeight: 34 }}
                min={1}
                max={5000}
                value={newEventDelay}
                onChange={(e) => setNewEventDelay(Math.max(1, Number(e.target.value)))}
              />
            </label>
            <button
              type="button"
              className="btn btn-tonal btn-sm"
              onClick={() =>
                setMacroEvents((prev) => [
                  ...prev,
                  { keycode: newEventCode, isDown: true, delayMs: newEventDelay },
                  { keycode: newEventCode, isDown: false, delayMs: newEventDelay },
                ])
              }
            >
              <Plus size={15} /> 添加点按
            </button>
            <button
              type="button"
              className={`btn btn-sm ${recording ? "btn-danger" : "btn-tonal"}`}
              onClick={() => setRecording((v) => !v)}
            >
              {recording ? (
                <>
                  <Square size={14} /> 停止录制 ({macroEvents.length}/64)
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
              onClick={() => setMacroEvents([])}
            >
              清空步骤
            </button>
          </div>

          {recording && (
            <div className="notice-banner">
              <span>正在录制按键操作… 请直接按下需要录入的按键（最多 64 步，再次点击「停止录制」结束）。</span>
            </div>
          )}

          {macroEvents.length === 0 ? (
            <p className="caption" style={{ margin: "6px 0" }}>暂无宏事件。点击「开始录制」实时捕获按键，或「添加点按」手动编排。</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 280, overflowY: "auto" }}>
              {macroEvents.map((ev, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "8px 12px",
                    borderRadius: 12,
                    background: "var(--md-surface-container-low)",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>#{idx + 1}</strong> · {keycodeLabel(ev.keycode)} · {ev.isDown ? "按下 ↓" : "抬起 ↑"}
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--md-on-surface-variant)" }}>
                      延迟
                      <input
                        type="number"
                        className="m3-input"
                        style={{ width: 70, minHeight: 28, padding: "0 8px", borderRadius: 8 }}
                        min={1}
                        max={5000}
                        value={ev.delayMs}
                        aria-label={`第 ${idx + 1} 步延迟毫秒`}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(5000, Number(e.target.value) || 1));
                          setMacroEvents((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, delayMs: val } : item))
                          );
                        }}
                      />
                      ms
                    </label>
                  </span>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`删除第 ${idx + 1} 步`}
                    onClick={() => setMacroEvents((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "sleep" && (
        <section className="m3-card">
          <div className="setting-row">
            <div className="setting-row-text">
              <span className="setting-row-title">按键去抖动 (Debounce)</span>
              <span className="caption">硬件滤波时间 (ms)，数值越低响应越快。</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="number"
                className="m3-input"
                style={{ width: 84 }}
                min={0}
                max={50}
                value={debounceDraft}
                disabled={busy || !connected}
                onChange={(e) => setDebounceDraft(Number(e.target.value))}
              />
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={busy || !connected}
                onClick={async () => {
                  try {
                    const s = await api.akkoSetDebounce(debounceDraft);
                    onStatusUpdate(s);
                    onNotify("键盘去抖动已保存");
                  } catch (e) {
                    onNotify(String(e), true);
                  }
                }}
              >
                应用
              </button>
            </div>
          </div>

          {(
            [
              { key: "idle24gSec", label: "2.4G 浅休眠时间（秒）" },
              { key: "idleBtSec", label: "蓝牙浅休眠时间（秒）" },
              { key: "deep24gSec", label: "2.4G 深休眠时间（秒）" },
              { key: "deepBtSec", label: "蓝牙深休眠时间（秒）" },
            ] as const
          ).map((item) => (
            <div className="setting-row" key={item.key}>
              <span className="setting-row-title">{item.label}</span>
              <input
                type="number"
                className="m3-input"
                style={{ width: 110 }}
                min={10}
                max={7200}
                value={sleepDraft[item.key]}
                disabled={busy || !connected}
                onChange={(e) => setSleepDraft({ ...sleepDraft, [item.key]: Number(e.target.value) })}
              />
            </div>
          ))}

          <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 6 }}>
            <button
              type="button"
              className="btn btn-filled"
              disabled={busy || !connected}
              onClick={async () => {
                try {
                  const s = await api.akkoSetSleep(sleepDraft);
                  onStatusUpdate(s);
                  onNotify("无线休眠定时器已写入键盘");
                } catch (e) {
                  onNotify(String(e), true);
                }
              }}
            >
              保存休眠设置
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

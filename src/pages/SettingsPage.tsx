import { useEffect, useState } from "react";
import { enable, disable } from "@tauri-apps/plugin-autostart";
import { ArrowLeft, ChevronRight, Palette, MonitorCog, ShieldCheck } from "lucide-react";
import { isTauri } from "../api/bridge";
import { HINGE_PALETTES, generateCustomPalette } from "../styles/palettes";
import type { AppSettings, OverviewState } from "../types";

interface SettingsPageProps {
  settings: AppSettings;
  overview: OverviewState;
  resetTick?: number;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

type SettingsView = "hub" | "personalization" | "windows" | "diagnostics";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function SettingsPage({
  settings,
  overview,
  resetTick = 0,
  onSaveSettings,
  onNotify,
}: SettingsPageProps) {
  const [view, setView] = useState<SettingsView>("hub");
  const [hexDraft, setHexDraft] = useState(settings.customSeedHex || "#3E6837");

  useEffect(() => {
    if (resetTick > 0) setView("hub");
  }, [resetTick]);

  const activePalette = settings.palette || "sage";
  const fontScale = settings.fontScale || 100;
  const customPreview = generateCustomPalette(
    HEX_RE.test(hexDraft) ? hexDraft : settings.customSeedHex || "#3E6837"
  );

  const handleAutostartToggle = async () => {
    const nextVal = !settings.autostart;
    try {
      if (isTauri()) {
        if (nextVal) await enable();
        else await disable();
      }
      await onSaveSettings({ ...settings, autostart: nextVal });
      onNotify(nextVal ? "已开启开机自启动（最小化到托盘）" : "已关闭开机自启动");
    } catch (e) {
      onNotify(`设置自启动失败: ${String(e)}`, true);
    }
  };

  const commitCustomHex = (raw: string) => {
    const normalized = raw.startsWith("#") ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
    setHexDraft(normalized);
    if (HEX_RE.test(normalized)) {
      onSaveSettings({ ...settings, palette: "custom", customSeedHex: normalized });
    }
  };

  if (view === "personalization") {
    return (
      <div className="page-stack">
        <div className="page-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="btn-icon"
              aria-label="返回设置"
              onClick={() => setView("hub")}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="page-title">个性化</h1>
              <p className="page-subtitle">主题模式、Material 3 配色方案与界面字号。</p>
            </div>
          </div>
        </div>

        <div className="settings-group">
          <h2 className="settings-group-title">窗口主题</h2>
          <section className="m3-card">
            <div className="setting-row" style={{ padding: 0, borderBottom: "none" }}>
              <div className="setting-row-text">
                <span className="setting-row-title">外观模式</span>
                <span className="caption">跟随 Windows 系统深浅色，或手动固定。</span>
              </div>
              <div className="segmented" role="group" aria-label="外观模式">
                {(
                  [
                    { id: "system", label: "跟随系统" },
                    { id: "light", label: "浅色模式" },
                    { id: "dark", label: "深色模式" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={settings.theme === opt.id ? "active" : ""}
                    onClick={() => onSaveSettings({ ...settings, theme: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        <div className="settings-group">
          <h2 className="settings-group-title">Material 3 配色</h2>
          <section className="m3-card">
            <div className="palette-grid">
              {HINGE_PALETTES.map((p) => {
                const selected = activePalette === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`palette-option ${selected ? "active" : ""}`}
                    aria-pressed={selected}
                    onClick={() => onSaveSettings({ ...settings, palette: p.id })}
                  >
                    <span style={{ fontWeight: selected ? 600 : 500 }}>{p.name}</span>
                    <span className="swatch-strip" aria-hidden="true">
                      {p.swatches.map((hex, i) => (
                        <span key={i} className="swatch-sq" style={{ background: hex }} />
                      ))}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                className={`palette-option ${activePalette === "custom" ? "active" : ""}`}
                aria-pressed={activePalette === "custom"}
                onClick={() =>
                  onSaveSettings({
                    ...settings,
                    palette: "custom",
                    customSeedHex: HEX_RE.test(hexDraft) ? hexDraft : settings.customSeedHex,
                  })
                }
              >
                <span style={{ fontWeight: activePalette === "custom" ? 600 : 500 }}>自定义主题色</span>
                <span className="swatch-strip" aria-hidden="true">
                  {customPreview.swatches.map((hex, i) => (
                    <span key={i} className="swatch-sq" style={{ background: hex }} />
                  ))}
                </span>
              </button>
            </div>

            {activePalette === "custom" && (
              <div
                className="m3-inset"
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
              >
                <div className="setting-row-text">
                  <span className="setting-row-title">种子色 (Hex)</span>
                  <span className="caption">自动生成匹配的浅色 / 深色 Material 3 语义色阶。</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="color"
                    className="color-input"
                    aria-label="选择自定义种子色"
                    value={HEX_RE.test(hexDraft) ? hexDraft : "#3E6837"}
                    onChange={(e) => commitCustomHex(e.target.value)}
                  />
                  <input
                    type="text"
                    className="m3-input"
                    style={{ width: 108, fontFamily: "ui-monospace, Consolas, monospace" }}
                    value={hexDraft}
                    maxLength={7}
                    aria-label="输入自定义种子色十六进制值"
                    onChange={(e) => commitCustomHex(e.target.value)}
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="settings-group">
          <h2 className="settings-group-title">界面字号</h2>
          <section className="m3-card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div className="setting-row-text">
                <span className="setting-row-title">全局缩放：{fontScale}%</span>
                <span className="caption">调整文字与控件密度（85% – 130%）。</span>
              </div>
              <button
                type="button"
                className="btn btn-text btn-sm"
                disabled={fontScale === 100}
                onClick={() => onSaveSettings({ ...settings, fontScale: 100 })}
              >
                重置为 100%
              </button>
            </div>
            <input
              type="range"
              className="m3-slider"
              min={85}
              max={130}
              step={5}
              value={fontScale}
              aria-label="界面字号缩放"
              onChange={(e) => onSaveSettings({ ...settings, fontScale: Number(e.target.value) })}
            />
          </section>
        </div>
      </div>
    );
  }

  if (view === "windows") {
    return (
      <div className="page-stack">
        <div className="page-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="btn-icon"
              aria-label="返回设置"
              onClick={() => setView("hub")}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="page-title">系统与托盘</h1>
              <p className="page-subtitle">窗口关闭行为、开机自启与后台轮询策略。</p>
            </div>
          </div>
        </div>

        <section className="m3-card">
          <div className="setting-row">
            <div className="setting-row-text">
              <span className="setting-row-title">关闭窗口时最小化到托盘</span>
              <span className="caption">保持托盘实时显示键鼠状态与快速切换 DPI。</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.minimizeToTray}
              className={`m3-switch ${settings.minimizeToTray ? "checked" : ""}`}
              onClick={() =>
                onSaveSettings({ ...settings, minimizeToTray: !settings.minimizeToTray })
              }
            />
          </div>

          <div className="setting-row">
            <div className="setting-row-text">
              <span className="setting-row-title">开机自动启动</span>
              <span className="caption">登录 Windows 后静默驻留系统托盘。</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autostart}
              className={`m3-switch ${settings.autostart ? "checked" : ""}`}
              onClick={handleAutostartToggle}
            />
          </div>

          <div className="setting-row">
            <div className="setting-row-text">
              <span className="setting-row-title">后台电量轮询间隔</span>
              <span className="caption">定时刷新鼠标电量与设备连接状态；操作时自动避让。</span>
            </div>
            <select
              className="m3-select"
              value={settings.pollIntervalSec}
              onChange={(e) =>
                onSaveSettings({ ...settings, pollIntervalSec: Number(e.target.value) })
              }
            >
              <option value={10}>10 秒</option>
              <option value={15}>15 秒</option>
              <option value={30}>30 秒</option>
              <option value={60}>60 秒</option>
            </select>
          </div>
        </section>
      </div>
    );
  }

  if (view === "diagnostics") {
    return (
      <div className="page-stack">
        <div className="page-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="btn-icon"
              aria-label="返回设置"
              onClick={() => setView("hub")}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="page-title">硬件诊断与安全</h1>
              <p className="page-subtitle">当前 USB / HID 协议状态与写入安全说明。</p>
            </div>
          </div>
        </div>

        <section className="m3-card">
          <div className="setting-row">
            <span className="setting-row-title">Akko 5108B</span>
            <span className="caption">
              {overview.keyboard?.connected
                ? `VID 0x${overview.keyboard.vid.toString(16).toUpperCase()} / PID 0x${overview.keyboard.pid.toString(16).toUpperCase()} · ${overview.keyboard.protocolFamily} · 设备 ID 0x${overview.keyboard.deviceId.toString(16).toUpperCase().padStart(4, "0")}`
                : "未连接"}
            </span>
          </div>

          <div className="setting-row">
            <span className="setting-row-title">HECATE G3M PRO</span>
            <span className="caption">
              {overview.mouse?.connected
                ? `VID 0x${overview.mouse.vid.toString(16).toUpperCase()} / PID 0x${overview.mouse.pid.toString(16).toUpperCase()} · ${overview.mouse.connectionType} · 传感器 ${overview.mouse.settings?.sensorId ?? "—"}`
                : "未连接"}
            </span>
          </div>

          <p className="caption" style={{ margin: "6px 0 0", lineHeight: 1.6 }}>
            Akkate 采用持久化 HID 合并调度器（28ms 防抖合并 + 自动重试退避 + 延迟回读），仅读写设备用户配置区，
            <strong>故意不包含任何固件刷写 / Bootloader 指令</strong>，避免逆向协议升级引发设备损坏。
          </p>
        </section>
      </div>
    );
  }

  const currentPaletteName =
    activePalette === "custom"
      ? `自定义 (${settings.customSeedHex || "#3E6837"})`
      : HINGE_PALETTES.find((p) => p.id === activePalette)?.name ?? "鼠尾草绿";

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-subtitle">个性化外观、系统托盘行为与硬件诊断信息。</p>
        </div>
      </div>

      <div className="settings-group">
        <h2 className="settings-group-title">外观与偏好</h2>
        <section className="m3-card flush">
          <button
            type="button"
            className="settings-nav-row"
            onClick={() => setView("personalization")}
          >
            <span className="settings-nav-icon">
              <Palette size={20} />
            </span>
            <span className="settings-nav-text">
              <span className="settings-nav-title">个性化</span>
              <span className="settings-nav-desc">
                {currentPaletteName} · {settings.theme === "system" ? "跟随系统" : settings.theme === "dark" ? "深色" : "浅色"} · 字号 {fontScale}%
              </span>
            </span>
            <ChevronRight size={18} className="settings-nav-arrow" />
          </button>

          <button
            type="button"
            className="settings-nav-row"
            onClick={() => setView("windows")}
          >
            <span className="settings-nav-icon">
              <MonitorCog size={20} />
            </span>
            <span className="settings-nav-text">
              <span className="settings-nav-title">系统与托盘</span>
              <span className="settings-nav-desc">
                {settings.minimizeToTray ? "关闭时最小化到托盘" : "关闭时直接退出"} · 轮询 {settings.pollIntervalSec} 秒
              </span>
            </span>
            <ChevronRight size={18} className="settings-nav-arrow" />
          </button>
        </section>
      </div>

      <div className="settings-group">
        <h2 className="settings-group-title">关于与诊断</h2>
        <section className="m3-card flush">
          <button
            type="button"
            className="settings-nav-row"
            onClick={() => setView("diagnostics")}
          >
            <span className="settings-nav-icon">
              <ShieldCheck size={20} />
            </span>
            <span className="settings-nav-text">
              <span className="settings-nav-title">硬件诊断与安全</span>
              <span className="settings-nav-desc">
                Akkate 1.1 · MITNC-1.0 · 查看键盘/鼠标 VID/PID 与协议安全说明
              </span>
            </span>
            <ChevronRight size={18} className="settings-nav-arrow" />
          </button>
        </section>
      </div>
    </div>
  );
}

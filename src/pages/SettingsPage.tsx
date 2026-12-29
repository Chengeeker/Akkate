import { enable, disable } from "@tauri-apps/plugin-autostart";
import { ShieldCheck } from "lucide-react";
import { isTauri } from "../api/bridge";
import type { AppSettings, OverviewState } from "../types";

interface SettingsPageProps {
  settings: AppSettings;
  overview: OverviewState;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsPage({
  settings,
  overview,
  onSaveSettings,
  onNotify,
}: SettingsPageProps) {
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

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-subtitle">外观、系统托盘行为与硬件诊断信息。</p>
        </div>
      </div>

      <section className="m3-card">
        <h2 className="section-title">外观与行为</h2>

        <div className="setting-row">
          <div className="setting-row-text">
            <span className="setting-row-title">主题模式</span>
            <span className="caption">沿用 Hinge Material Design 3 语义色板。</span>
          </div>
          <div className="segmented" role="group" aria-label="主题模式">
            {(
              [
                { id: "system", label: "跟随系统" },
                { id: "light", label: "浅色" },
                { id: "dark", label: "深色" },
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
            <span className="caption">定时刷新鼠标电量与设备连接状态。</span>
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

      <section className="m3-card">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={18} color="var(--md-primary)" />
          <h2 className="section-title">硬件诊断与安全说明</h2>
        </div>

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

        <p className="caption" style={{ margin: "4px 0 0" }}>
          Akkate 仅读写设备用户配置区，<strong>故意不包含任何固件刷写 / Bootloader 指令</strong>，避免逆向协议升级引发设备损坏。如需升级固件，请使用厂商官方工具。
        </p>
      </section>
    </div>
  );
}

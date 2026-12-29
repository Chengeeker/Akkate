import { useState } from "react";
import { Download, Upload, Plus, Trash2, Zap } from "lucide-react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, isTauri } from "../api/bridge";
import type { AppSettings, OverviewState, QuickPreset } from "../types";

interface PresetsPageProps {
  settings: AppSettings;
  overview: OverviewState;
  busy: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onApplyPreset: (preset: QuickPreset) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function PresetsPage({
  settings,
  overview,
  busy,
  onSaveSettings,
  onApplyPreset,
  onNotify,
}: PresetsPageProps) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const handleCapture = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onNotify("请输入场景名称", true);
      return;
    }
    const kb = overview.keyboard;
    const ms = overview.mouse?.settings;
    const preset: QuickPreset = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      description: desc.trim() || `快照：配置 ${(kb?.activeProfile ?? 0) + 1} · ${ms?.activeDpi ?? "—"} DPI / ${ms?.pollingRateHz ?? "—"} Hz`,
      builtin: false,
      keyboardProfile: kb?.connected ? kb.activeProfile : null,
      keyboardLed: kb?.connected ? kb.led : null,
      mouseDpiSlot: ms ? ms.activeSlot : null,
      mousePollingRate: ms ? ms.pollingRateHz : null,
      mouseDebounceMs: ms?.debounceMs ?? null,
    };
    await onSaveSettings({ ...settings, presets: [...settings.presets, preset] });
    setName("");
    setDesc("");
    onNotify(`已保存场景「${trimmed}」`);
  };

  const handleExport = async () => {
    const content = JSON.stringify(settings, null, 2);
    if (!isTauri()) {
      onNotify("浏览器预览模式不支持本地文件导出");
      return;
    }
    const filePath = await save({
      defaultPath: "akkate-presets.json",
      filters: [{ name: "JSON 配置", extensions: ["json"] }],
    });
    if (!filePath) return;
    try {
      await api.writeTextFile(filePath, content);
      onNotify("配置备份已导出");
    } catch (e) {
      onNotify(String(e), true);
    }
  };

  const handleImport = async () => {
    if (!isTauri()) {
      onNotify("浏览器预览模式不支持本地文件导入");
      return;
    }
    const filePath = await open({
      multiple: false,
      filters: [{ name: "JSON 配置", extensions: ["json"] }],
    });
    if (!filePath || typeof filePath !== "string") return;
    try {
      const raw = await api.readTextFile(filePath);
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      if (!Array.isArray(parsed.presets)) {
        onNotify("配置文件格式无效（缺少 presets）", true);
        return;
      }
      await onSaveSettings({
        ...settings,
        theme: parsed.theme ?? settings.theme,
        palette: parsed.palette ?? settings.palette,
        customSeedHex: parsed.customSeedHex ?? settings.customSeedHex,
        fontScale: parsed.fontScale ?? settings.fontScale,
        presets: parsed.presets,
      });
      onNotify("配置备份已导入");
    } catch (e) {
      onNotify(`导入失败: ${String(e)}`, true);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">配置方案与备份</h1>
          <p className="page-subtitle">保存当前键鼠状态为一键场景，或导出 JSON 备份迁移到其他电脑。</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-outlined btn-sm" onClick={handleImport}>
            <Upload size={15} /> 导入 JSON
          </button>
          <button type="button" className="btn btn-tonal btn-sm" onClick={handleExport}>
            <Download size={15} /> 导出 JSON
          </button>
        </div>
      </div>

      <section className="m3-card">
        <h2 className="section-title">保存当前硬件状态为新场景</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            className="m3-input"
            placeholder="场景名称（例如：FPS 排位）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ minWidth: 200, flex: 1 }}
          />
          <input
            type="text"
            className="m3-input"
            placeholder="备注（可选）"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            style={{ minWidth: 220, flex: 1.4 }}
          />
          <button type="button" className="btn btn-filled" onClick={handleCapture}>
            <Plus size={16} /> 保存快照
          </button>
        </div>
      </section>

      <section className="m3-card">
        <h2 className="section-title">全部场景（{settings.presets.length}）</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {settings.presets.map((preset) => (
            <div
              key={preset.id}
              className="m3-inset"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
            >
              <div>
                <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                  <Zap size={15} color="var(--md-primary)" />
                  {preset.name}
                  {preset.builtin && <span className="badge badge-primary" style={{ fontSize: 11 }}>内置</span>}
                </div>
                <div className="caption" style={{ marginTop: 3 }}>{preset.description}</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-filled btn-sm"
                  disabled={busy}
                  onClick={() => onApplyPreset(preset)}
                >
                  应用
                </button>
                {!preset.builtin && (
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`删除场景 ${preset.name}`}
                    onClick={async () => {
                      await onSaveSettings({
                        ...settings,
                        presets: settings.presets.filter((p) => p.id !== preset.id),
                      });
                      onNotify(`已删除场景「${preset.name}」`);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

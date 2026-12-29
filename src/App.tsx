import { useCallback, useEffect, useState } from "react";
import { api } from "./api/bridge";
import { NavRail } from "./components/NavRail";
import { TitleBar } from "./components/TitleBar";
import { HomePage } from "./pages/HomePage";
import { KeyboardPage } from "./pages/KeyboardPage";
import { MousePage } from "./pages/MousePage";
import { PresetsPage } from "./pages/PresetsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { applyThemePalette } from "./styles/palettes";
import type {
  AkkoStatus,
  AppSettings,
  G3mProEdit,
  NavPage,
  OverviewState,
  QuickPreset,
} from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  palette: "sage",
  customSeedHex: "#3E6837",
  fontScale: 100,
  minimizeToTray: true,
  pollIntervalSec: 15,
  autostart: false,
  presets: [],
};

export default function App() {
  const [page, setPage] = useState<NavPage>("home");
  const [settingsResetTick, setSettingsResetTick] = useState(0);
  const [compactManual, setCompactManual] = useState<boolean | null>(null);
  const [windowWidth, setWindowWidth] = useState<number>(() => window.innerWidth);
  const [overview, setOverview] = useState<OverviewState>({
    keyboard: null,
    mouse: null,
    updatedAtMs: 0,
  });
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.isError ? 4500 : 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Responsive breakpoint matching Hinge adaptive navigation
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Theme mode, Hinge M3 palette, and font scale sync
  useEffect(() => {
    const apply = () => {
      const resolved: "light" | "dark" =
        settings.theme === "system"
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : settings.theme;
      document.documentElement.setAttribute("data-theme", resolved);
      applyThemePalette(
        settings.palette || "sage",
        settings.customSeedHex || "#3E6837",
        resolved
      );
      const scale = Math.max(85, Math.min(130, Number(settings.fontScale) || 100)) / 100;
      document.documentElement.style.setProperty("--app-font-scale", String(scale));
    };
    apply();
    if (settings.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [settings.theme, settings.palette, settings.customSeedHex, settings.fontScale]);

  // Initial load + background event subscription
  useEffect(() => {
    api
      .getSettings()
      .then((s) =>
        setSettings({
          ...DEFAULT_SETTINGS,
          ...s,
          palette: s.palette || "sage",
          customSeedHex: s.customSeedHex || "#3E6837",
          fontScale: s.fontScale || 100,
        })
      )
      .catch(() => {});
    api.getOverview().then(setOverview).catch((e) => notify(String(e), true));

    let unlistenDevices: (() => void) | undefined;
    let unlistenErrors: (() => void) | undefined;
    api.onDevicesUpdated((next) => setOverview(next)).then((fn) => {
      unlistenDevices = fn;
    });
    api.onDeviceError((payload) => notify(payload.message, true)).then((fn) => {
      unlistenErrors = fn;
    });
    return () => {
      unlistenDevices?.();
      unlistenErrors?.();
    };
  }, [notify]);

  const handleRefresh = useCallback(async () => {
    setBusy(true);
    try {
      const next = await api.getOverview();
      setOverview(next);
      notify("设备状态已刷新");
    } catch (e) {
      notify(String(e), true);
    } finally {
      setBusy(false);
    }
  }, [notify]);

  const handleKeyboardUpdate = useCallback((kb: AkkoStatus) => {
    setOverview((prev) => ({ ...prev, keyboard: kb, updatedAtMs: Date.now() }));
  }, []);

  const handleMouseEdit = useCallback(
    async (edit: G3mProEdit, successMsg: string) => {
      setBusy(true);
      try {
        const nextMouse = await api.hecateEdit(edit);
        setOverview((prev) => ({ ...prev, mouse: nextMouse, updatedAtMs: Date.now() }));
        notify(successMsg);
      } catch (e) {
        notify(String(e), true);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const handleSaveSettings = useCallback(
    async (next: AppSettings) => {
      setSettings(next);
      try {
        const saved = await api.updateSettings(next);
        setSettings({
          ...DEFAULT_SETTINGS,
          ...saved,
        });
      } catch (e) {
        notify(String(e), true);
      }
    },
    [notify]
  );

  const handleApplyPreset = useCallback(
    async (preset: QuickPreset) => {
      setBusy(true);
      try {
        const next = await api.applyPreset(preset);
        setOverview(next);
        notify(`已应用场景「${preset.name}」`);
      } catch (e) {
        notify(String(e), true);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const handleNavigate = useCallback(
    (next: NavPage) => {
      if (next === "settings" && page === "settings") {
        setSettingsResetTick((t) => t + 1);
      }
      setPage(next);
    },
    [page]
  );

  const compact = compactManual ?? windowWidth < 920;

  return (
    <div className="app-shell">
      <NavRail
        active={page}
        compact={compact}
        onSelect={handleNavigate}
        onToggleCompact={() => setCompactManual(!compact)}
        overview={overview}
      />

      <div className="app-right">
        <TitleBar />
        <main className="workspace-surface">
          <div className="workspace-scroll">
            {page === "home" && (
              <HomePage
                overview={overview}
                presets={settings.presets}
                busy={busy}
                onRefresh={handleRefresh}
                onNavigate={setPage}
                onApplyPreset={handleApplyPreset}
              />
            )}
            {page === "keyboard" && (
              <KeyboardPage
                status={overview.keyboard}
                busy={busy}
                onStatusUpdate={handleKeyboardUpdate}
                onNotify={notify}
              />
            )}
            {page === "mouse" && (
              <MousePage
                status={overview.mouse}
                busy={busy}
                onEdit={handleMouseEdit}
                onStatusUpdate={(next) =>
                  setOverview((prev) => ({ ...prev, mouse: next, updatedAtMs: Date.now() }))
                }
                onNotify={notify}
              />
            )}
            {page === "presets" && (
              <PresetsPage
                settings={settings}
                overview={overview}
                busy={busy}
                onSaveSettings={handleSaveSettings}
                onApplyPreset={handleApplyPreset}
                onNotify={notify}
              />
            )}
            {page === "settings" && (
              <SettingsPage
                settings={settings}
                overview={overview}
                resetTick={settingsResetTick}
                onSaveSettings={handleSaveSettings}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      {toast && (
        <div
          className={`snackbar ${toast.isError ? "error" : ""}`}
          role={toast.isError ? "alert" : "status"}
        >
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}

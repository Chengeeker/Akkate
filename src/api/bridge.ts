import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AkkoKbOptions,
  AkkoLedParams,
  AkkoSleepTimes,
  AkkoStatus,
  AkkoSyncPayload,
  AppSettings,
  DeviceErrorPayload,
  G3mButtonSlot,
  G3mButtonsResponse,
  G3mMacro,
  G3mProEdit,
  G3mProStatus,
  KeyBinding,
  MacroDefinition,
  OverviewState,
  QuickPreset,
  RgbColor,
  SystemMouseSettings,
} from "../types";

export const isTauri = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const mockOverview: OverviewState = {
  keyboard: {
    connected: true,
    product: "Akko Multi-modes Keyboard-B",
    vid: 0x3151,
    pid: 0x4003,
    deviceId: 0x047c,
    firmwareVersion: "v3.00",
    protocolFamily: "YiChip v3",
    connectionType: "USB 有线",
    activeProfile: 0,
    debounceMs: 0,
    pollingRateHz: 1000,
    options: {
      winLock: false,
      wasdSwap: false,
      ledOff: false,
      sideLedOff: false,
      rawB2: 0,
      rawB3: 0,
      rawB4: 0,
    },
    led: { mode: 1, speed: 0, brightness: 4, direction: 0, dazzle: false, r: 250, g: 255, b: 250, userpicSlot: 0 },
    sideLed: { mode: 1, speed: 3, brightness: 4, direction: 0, dazzle: true, r: 255, g: 255, b: 255, userpicSlot: 0 },
    sleep: { idle24gSec: 120, idleBtSec: 120, deep24gSec: 900, deepBtSec: 600 },
  },
  mouse: {
    connected: true,
    product: "G3M PRO",
    vid: 0x320f,
    pid: 0x706b,
    wired: true,
    connectionType: "USB-C 有线",
    battery: { percent: 100, state: "Full" },
    settings: {
      sensorId: 13205,
      dpiBase: 50,
      dpiStep: 50,
      activeSlot: 5,
      activeDpi: 1600,
      pollingRateHz: 1000,
      debounceMs: 8,
      liftOffDistance: "Low",
      angleSnapping: false,
      rippleControl: false,
      stages: [
        { slot: 0, enabled: true, dpi: 400, color: "#ff0000" },
        { slot: 1, enabled: true, dpi: 800, color: "#fe6523" },
        { slot: 2, enabled: true, dpi: 1000, color: "#fce514" },
        { slot: 3, enabled: true, dpi: 1200, color: "#00c400" },
        { slot: 4, enabled: true, dpi: 1400, color: "#00ce7f" },
        { slot: 5, enabled: true, dpi: 1600, color: "#090087" },
        { slot: 6, enabled: true, dpi: 2500, color: "#210143" },
      ],
    },
  },
  updatedAtMs: Date.now(),
};

const mockSettings: AppSettings = {
  theme: "system",
  palette: "sage",
  customSeedHex: "#3E6837",
  fontScale: 100,
  minimizeToTray: true,
  pollIntervalSec: 15,
  autostart: false,
  presets: [
    {
      id: "office",
      name: "办公均衡",
      description: "柔和白光背光 + 1600 DPI / 500 Hz",
      builtin: true,
      keyboardProfile: 0,
      keyboardLed: { mode: 1, speed: 1, brightness: 2, direction: 0, dazzle: false, r: 245, g: 248, b: 242, userpicSlot: 0 },
      mouseDpiSlot: 5,
      mousePollingRate: 500,
      mouseDebounceMs: 8,
    },
    {
      id: "gaming",
      name: "电竞高刷",
      description: "彩虹波浪灯效 + 1000 Hz / 4 ms 去抖动",
      builtin: true,
      keyboardProfile: 1,
      keyboardLed: { mode: 4, speed: 3, brightness: 4, direction: 0, dazzle: true, r: 62, g: 104, b: 55, userpicSlot: 0 },
      mouseDpiSlot: 5,
      mousePollingRate: 1000,
      mouseDebounceMs: 4,
    },
    {
      id: "night",
      name: "夜间低光",
      description: "低亮鼠尾草柔光 + 1200 DPI / 500 Hz",
      builtin: true,
      keyboardProfile: 0,
      keyboardLed: { mode: 1, speed: 0, brightness: 1, direction: 0, dazzle: false, r: 110, g: 175, b: 105, userpicSlot: 0 },
      mouseDpiSlot: 3,
      mousePollingRate: 500,
      mouseDebounceMs: 8,
    },
  ],
};

export const api = {
  async getOverview(): Promise<OverviewState> {
    if (!isTauri()) return structuredClone(mockOverview);
    return invoke<OverviewState>("get_overview");
  },

  async akkoSetLed(params: AkkoLedParams): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.led = params;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_led", { params });
  },

  async akkoSetSideLed(params: AkkoLedParams): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.sideLed = params;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_side_led", { params });
  },

  async akkoSetProfile(profile: number): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.activeProfile = profile;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_profile", { profile });
  },

  async akkoSetDebounce(debounceMs: number): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.debounceMs = debounceMs;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_debounce", { debounceMs });
  },

  async akkoSetSleep(sleep: AkkoSleepTimes): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.sleep = sleep;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_sleep", { sleep });
  },

  async akkoSetReportRate(rateHz: number): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.pollingRateHz = rateHz;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_report_rate", { rateHz });
  },

  async akkoSetKbOptions(options: AkkoKbOptions): Promise<AkkoStatus> {
    if (!isTauri()) {
      mockOverview.keyboard!.options = options;
      return structuredClone(mockOverview.keyboard!);
    }
    return invoke<AkkoStatus>("akko_set_kb_options", { options });
  },

  async akkoFactoryReset(): Promise<OverviewState> {
    if (!isTauri()) return structuredClone(mockOverview);
    return invoke<OverviewState>("akko_factory_reset");
  },

  async akkoSetMusicViz(enabled: boolean, mode: number, style: number, brightness: number): Promise<boolean> {
    if (!isTauri()) return enabled;
    return invoke<boolean>("akko_set_music_viz", { enabled, mode, style, brightness });
  },

  async akkoGetMusicViz(): Promise<boolean> {
    if (!isTauri()) return false;
    return invoke<boolean>("akko_get_music_viz");
  },

  async hecateReadButtons(): Promise<G3mButtonsResponse> {
    if (!isTauri()) {
      return {
        importedFromOfficial: false,
        slots: [
          { slot: 0, name: "左键", raw: [0x10, 0x01, 0x00], defaultRaw: [0x10, 0x01, 0x00], isCustom: false, kind: "mouse", label: "鼠标左键" },
          { slot: 1, name: "中键（滚轮）", raw: [0x10, 0x04, 0x00], defaultRaw: [0x10, 0x04, 0x00], isCustom: false, kind: "mouse", label: "鼠标中键" },
          { slot: 2, name: "右键", raw: [0x10, 0x02, 0x00], defaultRaw: [0x10, 0x02, 0x00], isCustom: false, kind: "mouse", label: "鼠标右键" },
          { slot: 3, name: "前进侧键", raw: [0x20, 0x10, 0x06], defaultRaw: [0x10, 0x10, 0x01], isCustom: true, kind: "keyboard", label: "Ctrl+C (复制)" },
          { slot: 4, name: "后退侧键", raw: [0x20, 0x10, 0x19], defaultRaw: [0x10, 0x08, 0x01], isCustom: true, kind: "keyboard", label: "Ctrl+V (粘贴)" },
          { slot: 5, name: "DPI 切换键", raw: [0x13, 0x03, 0x00], defaultRaw: [0x13, 0x03, 0x00], isCustom: false, kind: "dpi_cycle", label: "DPI 循环" },
        ],
      };
    }
    return invoke<G3mButtonsResponse>("hecate_read_buttons");
  },

  async hecateSetButton(slot: number, raw: [number, number, number]): Promise<G3mButtonSlot[]> {
    if (!isTauri()) return (await this.hecateReadButtons()).slots;
    return invoke<G3mButtonSlot[]>("hecate_set_button", { slot, raw });
  },

  async hecateResetButtons(): Promise<G3mButtonSlot[]> {
    if (!isTauri()) return (await this.hecateReadButtons()).slots;
    return invoke<G3mButtonSlot[]>("hecate_reset_buttons");
  },

  async hecateImportOfficialButtons(): Promise<G3mButtonSlot[]> {
    if (!isTauri()) return (await this.hecateReadButtons()).slots;
    return invoke<G3mButtonSlot[]>("hecate_import_official_buttons");
  },

  async hecateGetMacros(): Promise<G3mMacro[]> {
    if (!isTauri()) return [];
    return invoke<G3mMacro[]>("hecate_get_macros");
  },

  async hecateSaveMacros(macros: G3mMacro[], syncToHardware: boolean): Promise<G3mMacro[]> {
    if (!isTauri()) return macros;
    return invoke<G3mMacro[]>("hecate_save_macros", { macros, syncToHardware });
  },

  async hecateFactoryReset(): Promise<G3mProStatus> {
    if (!isTauri()) return structuredClone(mockOverview.mouse!);
    return invoke<G3mProStatus>("hecate_factory_reset");
  },

  async getSystemMouseSettings(): Promise<SystemMouseSettings> {
    if (!isTauri()) {
      return { pointerSpeed: 10, enhancePrecision: false, doubleClickMs: 500, wheelLines: 3 };
    }
    return invoke<SystemMouseSettings>("get_system_mouse_settings");
  },

  async setSystemMouseSettings(settings: SystemMouseSettings): Promise<SystemMouseSettings> {
    if (!isTauri()) return settings;
    return invoke<SystemMouseSettings>("set_system_mouse_settings", { settings });
  },

  async akkoReadKeymap(profile: number): Promise<KeyBinding[]> {
    if (!isTauri()) return [];
    return invoke<KeyBinding[]>("akko_read_keymap", { profile });
  },

  async akkoSetKey(profile: number, keyIndex: number, layer: number, raw: [number, number, number, number]): Promise<void> {
    if (!isTauri()) return;
    return invoke("akko_set_key", { profile, keyIndex, layer, raw });
  },

  async akkoReadFnLayer(fnSys: number, profile: number): Promise<KeyBinding[]> {
    if (!isTauri()) return [];
    return invoke<KeyBinding[]>("akko_read_fn_layer", { fnSys, profile });
  },

  async akkoSetFnKey(fnSys: number, profile: number, keyIndex: number, raw: [number, number, number, number]): Promise<void> {
    if (!isTauri()) return;
    return invoke("akko_set_fn_key", { fnSys, profile, keyIndex, raw });
  },

  async akkoReadUserpic(slot: number): Promise<RgbColor[]> {
    if (!isTauri()) return Array.from({ length: 114 }, () => ({ r: 103, g: 80, b: 164 }));
    return invoke<RgbColor[]>("akko_read_userpic", { slot });
  },

  async akkoSetUserpic(slot: number, colors: RgbColor[]): Promise<void> {
    if (!isTauri()) return;
    return invoke("akko_set_userpic", { slot, colors });
  },

  async akkoReadMacro(index: number): Promise<MacroDefinition> {
    if (!isTauri()) return { index, repeatCount: 1, events: [] };
    return invoke<MacroDefinition>("akko_read_macro", { index });
  },

  async akkoSetMacro(def: MacroDefinition): Promise<void> {
    if (!isTauri()) return;
    return invoke("akko_set_macro", { def });
  },

  async hecateEdit(edit: G3mProEdit): Promise<G3mProStatus> {
    if (!isTauri()) return structuredClone(mockOverview.mouse!);
    return invoke<G3mProStatus>("hecate_edit", { edit });
  },

  async getSettings(): Promise<AppSettings> {
    if (!isTauri()) return structuredClone(mockSettings);
    return invoke<AppSettings>("get_settings");
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (!isTauri()) return settings;
    return invoke<AppSettings>("update_settings", { settings });
  },

  async applyPreset(preset: QuickPreset): Promise<OverviewState> {
    if (!isTauri()) return structuredClone(mockOverview);
    return invoke<OverviewState>("apply_preset", { preset });
  },

  async writeTextFile(path: string, contents: string): Promise<void> {
    if (!isTauri()) return;
    return invoke("write_text_file", { path, contents });
  },

  async readTextFile(path: string): Promise<string> {
    if (!isTauri()) return "{}";
    return invoke<string>("read_text_file", { path });
  },

  async onDevicesUpdated(cb: (state: OverviewState) => void): Promise<UnlistenFn> {
    if (!isTauri()) return () => {};
    return listen<OverviewState>("devices-updated", (e) => cb(e.payload));
  },

  async onDeviceError(cb: (payload: DeviceErrorPayload) => void): Promise<UnlistenFn> {
    if (!isTauri()) return () => {};
    return listen<DeviceErrorPayload>("device-error", (e) => cb(e.payload));
  },

  async onAkkoSync(cb: (payload: AkkoSyncPayload) => void): Promise<UnlistenFn> {
    if (!isTauri()) return () => {};
    return listen<AkkoSyncPayload>("akko-sync", (e) => cb(e.payload));
  },
};

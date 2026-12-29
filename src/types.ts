export type NavPage = "home" | "keyboard" | "mouse" | "presets" | "settings";

export interface AkkoLedParams {
  mode: number;
  speed: number;
  brightness: number;
  direction: number;
  dazzle: boolean;
  r: number;
  g: number;
  b: number;
  userpicSlot: number;
}

export interface AkkoSleepTimes {
  idle24gSec: number;
  idleBtSec: number;
  deep24gSec: number;
  deepBtSec: number;
}

export interface KeyBinding {
  index: number;
  configType: number;
  b1: number;
  b2: number;
  b3: number;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface MacroEvent {
  keycode: number;
  isDown: boolean;
  delayMs: number;
}

export interface MacroDefinition {
  index: number;
  repeatCount: number;
  events: MacroEvent[];
}

export interface AkkoKbOptions {
  winLock: boolean;
  wasdSwap: boolean;
  ledOff: boolean;
  sideLedOff: boolean;
  rawB2: number;
  rawB3: number;
  rawB4: number;
}

export interface AkkoStatus {
  connected: boolean;
  product: string;
  vid: number;
  pid: number;
  deviceId: number;
  firmwareVersion: string;
  protocolFamily: string;
  connectionType: string;
  activeProfile: number;
  debounceMs: number;
  pollingRateHz: number;
  options: AkkoKbOptions;
  led: AkkoLedParams;
  sideLed: AkkoLedParams;
  sleep: AkkoSleepTimes;
  error?: string | null;
}

export interface DpiStage {
  slot: number;
  enabled: boolean;
  dpi: number;
  color: string;
}

export interface G3mProSettings {
  sensorId: number;
  dpiBase: number;
  dpiStep: number;
  activeSlot: number;
  activeDpi: number;
  stages: DpiStage[];
  pollingRateHz: number;
  debounceMs: number | null;
  liftOffDistance: string | null;
  angleSnapping: boolean;
  rippleControl: boolean;
}

export interface G3mProBattery {
  percent: number;
  state: "Charging" | "Full" | "Discharging" | "Unknown" | string;
}

export interface G3mProStatus {
  connected: boolean;
  product: string;
  vid: number;
  pid: number;
  wired: boolean;
  connectionType: string;
  battery: G3mProBattery | null;
  settings: G3mProSettings | null;
  error?: string | null;
}

export type G3mProEdit =
  | { kind: "dpi"; slot: number; dpi: number }
  | { kind: "color"; slot: number; color: string }
  | { kind: "stageEnabled"; slot: number; enabled: boolean }
  | { kind: "activeStage"; slot: number }
  | { kind: "pollingRate"; rate: number }
  | { kind: "debounce"; milliseconds: number }
  | { kind: "liftOff"; level: string }
  | { kind: "angleSnapping"; enabled: boolean }
  | { kind: "rippleControl"; enabled: boolean };

export interface QuickPreset {
  id: string;
  name: string;
  description: string;
  builtin: boolean;
  keyboardProfile: number | null;
  keyboardLed: AkkoLedParams | null;
  mouseDpiSlot: number | null;
  mousePollingRate: number | null;
  mouseDebounceMs: number | null;
}

export interface AppSettings {
  theme: "system" | "light" | "dark";
  palette: string;
  customSeedHex: string;
  fontScale: number;
  minimizeToTray: boolean;
  pollIntervalSec: number;
  autostart: boolean;
  presets: QuickPreset[];
}

export interface DeviceErrorPayload {
  device: string;
  message: string;
}

export interface AkkoSyncPayload {
  status: "syncing" | "synced" | "error";
  message?: string | null;
}

export interface G3mButtonSlot {
  slot: number;
  name: string;
  raw: [number, number, number];
  defaultRaw: [number, number, number];
  isCustom: boolean;
  kind: "empty" | "mouse" | "dpi_cycle" | "dpi" | "fire" | "keyboard" | "macro" | "unknown" | string;
  label: string;
}

export interface G3mButtonsResponse {
  slots: G3mButtonSlot[];
  importedFromOfficial: boolean;
}

export interface G3mMacroEvent {
  kind: "key" | "modifier" | "mouse";
  code: number;
  isDown: boolean;
  delayMs: number;
}

export interface G3mMacro {
  id: string;
  name: string;
  events: G3mMacroEvent[];
}

export interface SystemMouseSettings {
  pointerSpeed: number;
  enhancePrecision: boolean;
  doubleClickMs: number;
  wheelLines: number;
}

export interface OverviewState {
  keyboard: AkkoStatus | null;
  mouse: G3mProStatus | null;
  updatedAtMs: number;
}

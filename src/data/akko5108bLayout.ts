import type { KeyBinding } from "../types";

export interface KeyDef {
  /** Hardware matrix index verified from live Akko 5108B GET_KEYMATRIX (0x89) */
  index: number;
  label: string;
  /** Position in 1U keycap units */
  x: number;
  y: number;
  w?: number;
  h?: number;
}

// Exact ANSI 108-key physical layout mapped to Akko 5108B (0x047C) hardware indices
export const AKKO_5108B_KEYS: KeyDef[] = [
  // Row 0: Function row + Nav top + Media keys
  { index: 0, label: "Esc", x: 0, y: 0 },
  { index: 12, label: "F1", x: 2, y: 0 },
  { index: 18, label: "F2", x: 3, y: 0 },
  { index: 24, label: "F3", x: 4, y: 0 },
  { index: 30, label: "F4", x: 5, y: 0 },
  { index: 36, label: "F5", x: 6.5, y: 0 },
  { index: 42, label: "F6", x: 7.5, y: 0 },
  { index: 48, label: "F7", x: 8.5, y: 0 },
  { index: 54, label: "F8", x: 9.5, y: 0 },
  { index: 60, label: "F9", x: 11, y: 0 },
  { index: 66, label: "F10", x: 12, y: 0 },
  { index: 72, label: "F11", x: 13, y: 0 },
  { index: 78, label: "F12", x: 14, y: 0 },
  { index: 84, label: "Prt", x: 15.3, y: 0 },
  { index: 90, label: "Scr", x: 16.3, y: 0 },
  { index: 96, label: "Pau", x: 17.3, y: 0 },
  { index: 109, label: "静音", x: 18.6, y: 0 },
  { index: 108, label: "音量-", x: 19.6, y: 0 },
  { index: 102, label: "音量+", x: 20.6, y: 0 },
  { index: 103, label: "计算", x: 21.6, y: 0 },

  // Row 1: Number row
  { index: 1, label: "`", x: 0, y: 1.25 },
  { index: 7, label: "1", x: 1, y: 1.25 },
  { index: 13, label: "2", x: 2, y: 1.25 },
  { index: 19, label: "3", x: 3, y: 1.25 },
  { index: 25, label: "4", x: 4, y: 1.25 },
  { index: 31, label: "5", x: 5, y: 1.25 },
  { index: 37, label: "6", x: 6, y: 1.25 },
  { index: 43, label: "7", x: 7, y: 1.25 },
  { index: 49, label: "8", x: 8, y: 1.25 },
  { index: 55, label: "9", x: 9, y: 1.25 },
  { index: 61, label: "0", x: 10, y: 1.25 },
  { index: 67, label: "-", x: 11, y: 1.25 },
  { index: 73, label: "=", x: 12, y: 1.25 },
  { index: 79, label: "Bksp", x: 13, y: 1.25, w: 2 },
  { index: 85, label: "Ins", x: 15.3, y: 1.25 },
  { index: 91, label: "Hom", x: 16.3, y: 1.25 },
  { index: 97, label: "PgU", x: 17.3, y: 1.25 },
  { index: 104, label: "Num", x: 18.6, y: 1.25 },
  { index: 110, label: "/", x: 19.6, y: 1.25 },
  { index: 105, label: "*", x: 20.6, y: 1.25 },
  { index: 111, label: "-", x: 21.6, y: 1.25 },

  // Row 2: QWERTY
  { index: 2, label: "Tab", x: 0, y: 2.25, w: 1.5 },
  { index: 8, label: "Q", x: 1.5, y: 2.25 },
  { index: 14, label: "W", x: 2.5, y: 2.25 },
  { index: 20, label: "E", x: 3.5, y: 2.25 },
  { index: 26, label: "R", x: 4.5, y: 2.25 },
  { index: 32, label: "T", x: 5.5, y: 2.25 },
  { index: 38, label: "Y", x: 6.5, y: 2.25 },
  { index: 44, label: "U", x: 7.5, y: 2.25 },
  { index: 50, label: "I", x: 8.5, y: 2.25 },
  { index: 56, label: "O", x: 9.5, y: 2.25 },
  { index: 62, label: "P", x: 10.5, y: 2.25 },
  { index: 68, label: "[", x: 11.5, y: 2.25 },
  { index: 74, label: "]", x: 12.5, y: 2.25 },
  { index: 80, label: "\\", x: 13.5, y: 2.25, w: 1.5 },
  { index: 86, label: "Del", x: 15.3, y: 2.25 },
  { index: 92, label: "End", x: 16.3, y: 2.25 },
  { index: 98, label: "PgD", x: 17.3, y: 2.25 },
  { index: 87, label: "7", x: 18.6, y: 2.25 },
  { index: 93, label: "8", x: 19.6, y: 2.25 },
  { index: 99, label: "9", x: 20.6, y: 2.25 },
  { index: 112, label: "+", x: 21.6, y: 2.25, h: 2 },

  // Row 3: ASDF
  { index: 3, label: "Caps", x: 0, y: 3.25, w: 1.75 },
  { index: 9, label: "A", x: 1.75, y: 3.25 },
  { index: 15, label: "S", x: 2.75, y: 3.25 },
  { index: 21, label: "D", x: 3.75, y: 3.25 },
  { index: 27, label: "F", x: 4.75, y: 3.25 },
  { index: 33, label: "G", x: 5.75, y: 3.25 },
  { index: 39, label: "H", x: 6.75, y: 3.25 },
  { index: 45, label: "J", x: 7.75, y: 3.25 },
  { index: 51, label: "K", x: 8.75, y: 3.25 },
  { index: 57, label: "L", x: 9.75, y: 3.25 },
  { index: 63, label: ";", x: 10.75, y: 3.25 },
  { index: 69, label: "'", x: 11.75, y: 3.25 },
  { index: 81, label: "Enter", x: 12.75, y: 3.25, w: 2.25 },
  { index: 88, label: "4", x: 18.6, y: 3.25 },
  { index: 94, label: "5", x: 19.6, y: 3.25 },
  { index: 100, label: "6", x: 20.6, y: 3.25 },

  // Row 4: ZXCV
  { index: 4, label: "Shift", x: 0, y: 4.25, w: 2.25 },
  { index: 16, label: "Z", x: 2.25, y: 4.25 },
  { index: 22, label: "X", x: 3.25, y: 4.25 },
  { index: 28, label: "C", x: 4.25, y: 4.25 },
  { index: 34, label: "V", x: 5.25, y: 4.25 },
  { index: 40, label: "B", x: 6.25, y: 4.25 },
  { index: 46, label: "N", x: 7.25, y: 4.25 },
  { index: 52, label: "M", x: 8.25, y: 4.25 },
  { index: 58, label: ",", x: 9.25, y: 4.25 },
  { index: 64, label: ".", x: 10.25, y: 4.25 },
  { index: 70, label: "/", x: 11.25, y: 4.25 },
  { index: 76, label: "Shift", x: 12.25, y: 4.25, w: 2.75 },
  { index: 82, label: "↑", x: 16.3, y: 4.25 },
  { index: 89, label: "1", x: 18.6, y: 4.25 },
  { index: 95, label: "2", x: 19.6, y: 4.25 },
  { index: 101, label: "3", x: 20.6, y: 4.25 },
  { index: 113, label: "Ent", x: 21.6, y: 4.25, h: 2 },

  // Row 5: Bottom row
  { index: 5, label: "Ctrl", x: 0, y: 5.25, w: 1.25 },
  { index: 17, label: "Win", x: 1.25, y: 5.25, w: 1.25 },
  { index: 23, label: "Alt", x: 2.5, y: 5.25, w: 1.25 },
  { index: 41, label: "Space", x: 3.75, y: 5.25, w: 6.25 },
  { index: 47, label: "Alt", x: 10, y: 5.25, w: 1.25 },
  { index: 59, label: "Fn", x: 11.25, y: 5.25, w: 1.25 },
  { index: 53, label: "Menu", x: 12.5, y: 5.25, w: 1.25 },
  { index: 65, label: "Ctrl", x: 13.75, y: 5.25, w: 1.25 },
  { index: 71, label: "←", x: 15.3, y: 5.25 },
  { index: 77, label: "↓", x: 16.3, y: 5.25 },
  { index: 83, label: "→", x: 17.3, y: 5.25 },
  { index: 107, label: "0", x: 18.6, y: 5.25, w: 2 },
  { index: 106, label: ".", x: 20.6, y: 5.25 },
];

export interface LedEffectDef {
  id: number;
  name: string;
  en: string;
}

export const AKKO_LED_EFFECTS: LedEffectDef[] = [
  { id: 0, name: "关闭", en: "Off" },
  { id: 1, name: "常亮", en: "Constant" },
  { id: 2, name: "呼吸", en: "Breathing" },
  { id: 3, name: "霓虹", en: "Neon" },
  { id: 4, name: "波浪", en: "Wave" },
  { id: 5, name: "涟漪", en: "Ripple" },
  { id: 6, name: "雨滴", en: "Raindrop" },
  { id: 7, name: "贪吃蛇", en: "Snake" },
  { id: 8, name: "单点亮", en: "Reactive" },
  { id: 9, name: "聚合", en: "Converge" },
  { id: 10, name: "正弦波", en: "Sine Wave" },
  { id: 11, name: "万花筒", en: "Kaleidoscope" },
  { id: 12, name: "线条波浪", en: "Line Wave" },
  { id: 13, name: "自定义单键", en: "User Pic" },
  { id: 14, name: "激光", en: "Laser" },
  { id: 15, name: "圆环波浪", en: "Circle Wave" },
  { id: 16, name: "彩虹", en: "Rainbow" },
  { id: 17, name: "流星雨", en: "Rain Down" },
  { id: 18, name: "流星", en: "Meteor" },
  { id: 19, name: "单点灭", en: "Reactive Off" },
  { id: 23, name: "火车", en: "Train" },
  { id: 24, name: "烟花", en: "Fireworks" },
  { id: 20, name: "音乐律动·图案", en: "Music Patterns" },
  { id: 22, name: "音乐律动·柱状", en: "Music Bars" },
];

export const HID_KEY_OPTIONS: Array<{ code: number; label: string }> = [
  { code: 0x04, label: "A" }, { code: 0x05, label: "B" }, { code: 0x06, label: "C" }, { code: 0x07, label: "D" },
  { code: 0x08, label: "E" }, { code: 0x09, label: "F" }, { code: 0x0a, label: "G" }, { code: 0x0b, label: "H" },
  { code: 0x0c, label: "I" }, { code: 0x0d, label: "J" }, { code: 0x0e, label: "K" }, { code: 0x0f, label: "L" },
  { code: 0x10, label: "M" }, { code: 0x11, label: "N" }, { code: 0x12, label: "O" }, { code: 0x13, label: "P" },
  { code: 0x14, label: "Q" }, { code: 0x15, label: "R" }, { code: 0x16, label: "S" }, { code: 0x17, label: "T" },
  { code: 0x18, label: "U" }, { code: 0x19, label: "V" }, { code: 0x1a, label: "W" }, { code: 0x1b, label: "X" },
  { code: 0x1c, label: "Y" }, { code: 0x1d, label: "Z" },
  { code: 0x1e, label: "1" }, { code: 0x1f, label: "2" }, { code: 0x20, label: "3" }, { code: 0x21, label: "4" },
  { code: 0x22, label: "5" }, { code: 0x23, label: "6" }, { code: 0x24, label: "7" }, { code: 0x25, label: "8" },
  { code: 0x26, label: "9" }, { code: 0x27, label: "0" },
  { code: 0x28, label: "Enter" }, { code: 0x29, label: "Esc" }, { code: 0x2a, label: "Backspace" },
  { code: 0x2b, label: "Tab" }, { code: 0x2c, label: "Space" }, { code: 0x2d, label: "-" },
  { code: 0x2e, label: "=" }, { code: 0x2f, label: "[" }, { code: 0x30, label: "]" },
  { code: 0x31, label: "\\" }, { code: 0x33, label: ";" }, { code: 0x34, label: "'" },
  { code: 0x35, label: "`" }, { code: 0x36, label: "," }, { code: 0x37, label: "." },
  { code: 0x38, label: "/" }, { code: 0x39, label: "CapsLock" },
  { code: 0x3a, label: "F1" }, { code: 0x3b, label: "F2" }, { code: 0x3c, label: "F3" }, { code: 0x3d, label: "F4" },
  { code: 0x3e, label: "F5" }, { code: 0x3f, label: "F6" }, { code: 0x40, label: "F7" }, { code: 0x41, label: "F8" },
  { code: 0x42, label: "F9" }, { code: 0x43, label: "F10" }, { code: 0x44, label: "F11" }, { code: 0x45, label: "F12" },
  { code: 0x46, label: "PrintScreen" }, { code: 0x47, label: "ScrollLock" }, { code: 0x48, label: "Pause" },
  { code: 0x49, label: "Insert" }, { code: 0x4a, label: "Home" }, { code: 0x4b, label: "PageUp" },
  { code: 0x4c, label: "Delete" }, { code: 0x4d, label: "End" }, { code: 0x4e, label: "PageDown" },
  { code: 0x4f, label: "→" }, { code: 0x50, label: "←" }, { code: 0x51, label: "↓" }, { code: 0x52, label: "↑" },
  { code: 0x53, label: "NumLock" }, { code: 0x54, label: "Num /" }, { code: 0x55, label: "Num *" }, { code: 0x56, label: "Num -" },
  { code: 0x57, label: "Num +" }, { code: 0x58, label: "Num Enter" },
  { code: 0x59, label: "Num 1" }, { code: 0x5a, label: "Num 2" }, { code: 0x5b, label: "Num 3" },
  { code: 0x5c, label: "Num 4" }, { code: 0x5d, label: "Num 5" }, { code: 0x5e, label: "Num 6" },
  { code: 0x5f, label: "Num 7" }, { code: 0x60, label: "Num 8" }, { code: 0x61, label: "Num 9" },
  { code: 0x62, label: "Num 0" }, { code: 0x63, label: "Num ." }, { code: 0x65, label: "Menu" },
  { code: 0xe0, label: "LCtrl" }, { code: 0xe1, label: "LShift" }, { code: 0xe2, label: "LAlt" }, { code: 0xe3, label: "LWin" },
  { code: 0xe4, label: "RCtrl" }, { code: 0xe5, label: "RShift" }, { code: 0xe6, label: "RAlt" }, { code: 0xe7, label: "RWin/Menu" },
];

export const HID_KEY_GROUPS: Array<{ title: string; keys: Array<{ code: number; label: string }> }> = [
  {
    title: "字母 A–Z",
    keys: HID_KEY_OPTIONS.filter((k) => k.code >= 0x04 && k.code <= 0x1d),
  },
  {
    title: "数字与符号",
    keys: HID_KEY_OPTIONS.filter(
      (k) => (k.code >= 0x1e && k.code <= 0x27) || (k.code >= 0x2d && k.code <= 0x38)
    ),
  },
  {
    title: "控制与编辑",
    keys: HID_KEY_OPTIONS.filter(
      (k) =>
        (k.code >= 0x28 && k.code <= 0x2c) ||
        k.code === 0x39 ||
        (k.code >= 0x46 && k.code <= 0x52) ||
        k.code === 0x65
    ),
  },
  {
    title: "小键盘",
    keys: HID_KEY_OPTIONS.filter((k) => k.code >= 0x53 && k.code <= 0x63),
  },
  {
    title: "功能键 F1–F12",
    keys: HID_KEY_OPTIONS.filter((k) => k.code >= 0x3a && k.code <= 0x45),
  },
  {
    title: "修饰键",
    keys: HID_KEY_OPTIONS.filter((k) => k.code >= 0xe0 && k.code <= 0xe7),
  },
];

export function isDefaultBindingLabel(physicalLabel: string, bindingLabel: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");
  const p = norm(physicalLabel);
  const b = norm(bindingLabel);
  if (p === b) return true;
  const aliases: Record<string, string[]> = {
    bksp: ["backspace"],
    del: ["delete"],
    ins: ["insert"],
    hom: ["home"],
    pgu: ["pageup"],
    pgd: ["pagedown"],
    caps: ["capslock"],
    prt: ["printscreen"],
    scr: ["scrolllock"],
    pau: ["pause"],
    ent: ["enter", "numenter"],
    num: ["numlock"],
    "/": ["/", "num/"],
    "*": ["*", "num*"],
    "-": ["-", "num-"],
    "+": ["+", "num+"],
    ".": [".", "num."],
    "0": ["0", "num0"],
    "1": ["1", "num1"],
    "2": ["2", "num2"],
    "3": ["3", "num3"],
    "4": ["4", "num4"],
    "5": ["5", "num5"],
    "6": ["6", "num6"],
    "7": ["7", "num7"],
    "8": ["8", "num8"],
    "9": ["9", "num9"],
    ctrl: ["lctrl", "rctrl"],
    shift: ["lshift", "rshift"],
    alt: ["lalt", "ralt"],
    win: ["lwin", "rwin"],
    menu: ["rwin/menu", "menu"],
    "计算": ["计算器"],
    "音量+": ["音量+"],
    "音量-": ["音量-"],
  };
  return (aliases[p] ?? []).includes(b);
}

export const MEDIA_KEY_OPTIONS: Array<{ lo: number; hi: number; label: string }> = [
  { lo: 0xe9, hi: 0x00, label: "音量 +" },
  { lo: 0xea, hi: 0x00, label: "音量 -" },
  { lo: 0xe2, hi: 0x00, label: "静音" },
  { lo: 0xcd, hi: 0x00, label: "播放 / 暂停" },
  { lo: 0xb5, hi: 0x00, label: "下一曲" },
  { lo: 0xb6, hi: 0x00, label: "上一曲" },
  { lo: 0xb7, hi: 0x00, label: "停止播放" },
  { lo: 0x92, hi: 0x01, label: "计算器" },
  { lo: 0x94, hi: 0x01, label: "我的电脑" },
  { lo: 0x8a, hi: 0x01, label: "邮件" },
  { lo: 0x23, hi: 0x02, label: "浏览器主页" },
];

export const MOUSE_KEY_OPTIONS: Array<{ code: number; label: string }> = [
  { code: 0x01, label: "鼠标左键" },
  { code: 0x02, label: "鼠标右键" },
  { code: 0x04, label: "鼠标中键" },
  { code: 0x08, label: "后退键 (Back)" },
  { code: 0x10, label: "前进键 (Forward)" },
];

export function describeBinding(b?: KeyBinding): string {
  if (!b) return "默认";
  if (b.configType === 0 && b.b1 === 0 && b.b2 === 0 && b.b3 === 0) return "已禁用";
  if (b.configType === 0) {
    const label = HID_KEY_OPTIONS.find((k) => k.code === b.b2)?.label ?? `0x${b.b2.toString(16)}`;
    const mods: string[] = [];
    if (b.b1 & 0x01) mods.push("Ctrl");
    if (b.b1 & 0x02) mods.push("Shift");
    if (b.b1 & 0x04) mods.push("Alt");
    if (b.b1 & 0x08) mods.push("Win");
    return mods.length ? `${mods.join("+")}+${label}` : label;
  }
  if (b.configType === 1) {
    return MOUSE_KEY_OPTIONS.find((m) => m.code === b.b2)?.label ?? "鼠标按键";
  }
  if (b.configType === 3) {
    return MEDIA_KEY_OPTIONS.find((m) => m.lo === b.b2 && m.hi === b.b3)?.label ?? "媒体功能";
  }
  if (b.configType === 9) {
    return `宏 ${b.b2 + 1}`;
  }
  if (b.configType === 10 && b.b1 === 1) {
    return "Fn";
  }
  return `自定义 (${b.configType})`;
}

export function keycodeLabel(code: number): string {
  return HID_KEY_OPTIONS.find((k) => k.code === code)?.label ?? `0x${code.toString(16).toUpperCase()}`;
}

export function domCodeToHid(code: string): number | null {
  if (/^Key[A-Z]$/.test(code)) {
    return 0x04 + (code.charCodeAt(3) - 65);
  }
  if (/^Digit[1-9]$/.test(code)) {
    return 0x1e + (code.charCodeAt(5) - 49);
  }
  if (code === "Digit0") return 0x27;
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return 0x3a + (Number(code.slice(1)) - 1);
  }
  const map: Record<string, number> = {
    Enter: 0x28,
    Escape: 0x29,
    Backspace: 0x2a,
    Tab: 0x2b,
    Space: 0x2c,
    Minus: 0x2d,
    Equal: 0x2e,
    BracketLeft: 0x2f,
    BracketRight: 0x30,
    Backslash: 0x31,
    Semicolon: 0x33,
    Quote: 0x34,
    Backquote: 0x35,
    Comma: 0x36,
    Period: 0x37,
    Slash: 0x38,
    CapsLock: 0x39,
    Insert: 0x49,
    Home: 0x4a,
    PageUp: 0x4b,
    Delete: 0x4c,
    End: 0x4d,
    PageDown: 0x4e,
    ArrowRight: 0x4f,
    ArrowLeft: 0x50,
    ArrowDown: 0x51,
    ArrowUp: 0x52,
    NumLock: 0x53,
    NumpadDivide: 0x54,
    NumpadMultiply: 0x55,
    NumpadSubtract: 0x56,
    NumpadAdd: 0x57,
    NumpadEnter: 0x58,
    Numpad1: 0x59,
    Numpad2: 0x5a,
    Numpad3: 0x5b,
    Numpad4: 0x5c,
    Numpad5: 0x5d,
    Numpad6: 0x5e,
    Numpad7: 0x5f,
    Numpad8: 0x60,
    Numpad9: 0x61,
    Numpad0: 0x62,
    NumpadDecimal: 0x63,
    ContextMenu: 0x65,
    ControlLeft: 0xe0,
    ShiftLeft: 0xe1,
    AltLeft: 0xe2,
    MetaLeft: 0xe3,
    ControlRight: 0xe4,
    ShiftRight: 0xe5,
    AltRight: 0xe6,
    MetaRight: 0xe7,
  };
  return map[code] ?? null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")
  );
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return { r: 255, g: 255, b: 255 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

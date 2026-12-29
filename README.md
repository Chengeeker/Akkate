# Akkate

轻量级 Windows 外设统一驱动工具（**Rust + Tauri v2 + Material Design 3**），用于平替臃肿的官方客户端，统一控制：

- **Akko 5108B / 5108B Plus**（`VID 0x3151 / PID 0x4003`，YiChip v3 协议）
  - 主灯 / 侧灯灯效、亮度、速度、彩虹模式与 RGB 颜色
  - 108 键可视化单键改色（User Picture 槽位 0–3）
  - 按键重映射与 Fn 层（Win / Mac，配置 1–4）
  - 宏编辑（16 槽位，严格边界校验防溢出）
  - WASAPI 实时音乐律动背光、回报率（125–1000 Hz）、Win 锁 / WASD 互换与恢复出厂设置
  - 去抖动与 4 组无线休眠定时器（2.4G / 蓝牙 浅休眠与深休眠）
- **HECATE G3M PRO**（`VID 0x320F / PID 0x706B` 有线 / `PID 0x706E` 2.4G 接收器）
  - 电量与充电状态监控
  - 7 档 DPI 数值、开关与指示灯颜色（写入后自动回读校验）
  - 回报率（125 / 250 / 500 / 1000 Hz）、去抖动（4–12 ms）、静默高度（LOD）
  - 直线修正（Angle Snapping）与波纹控制（Ripple Control）
  - 交互式按键映射图（`0x07`/`0x08` 读取、`0x09` 完整表写入、自动识别并导入 HECATE Connect 配置）
  - 独立鼠标宏管理页（键盘 / 修饰键 / 鼠标录制与步骤编辑，`0x15` 写入板载宏）
  - Windows 系统鼠标参数联动（指针速度、提高精确度、双击速度、滚轮行数）
- **桌面体验**
  - Material Design 3（浅色 / 深色 / 跟随系统），支持窄窗口自动折叠侧边栏
  - 组合场景预设（一键同时切换键鼠配置）与 JSON 导入导出
  - 系统托盘实时显示键鼠状态与电量，快捷切换 DPI 档位和键盘配置
  - 开机自启与关闭最小化到托盘

> **安全说明**：本项目**故意不包含固件刷写（Bootloader / Firmware Update）功能**，避免逆向协议升级引发变砖风险；固件升级请继续使用官方工具。

## 协议参考

- Akko / MonsGeek / RongYuan / YiChip HID 协议参考：`echtzeit-solutions/monsgeek-akko-linux`
- HECATE G3M PRO HID 协议参考：`OpenMouse-Project/mouse-protocol`

## 开发与构建

```bash
npm install
npm run typecheck
npm run build
npx tauri dev   # 需要本地 Rust 工具链与 WebView2
```

Windows 发行包与便携版通过 GitHub Actions (`windows-latest`) 自动编译产出：
- `Akkate-windows-x64-portable.zip`
- NSIS 安装包 (`*.exe`)

## 许可证

MIT + NO CLAUDE License (MITNC-1.0) (`LicenseRef-MITNC-1.0`)，详见 [LICENSE](LICENSE)。

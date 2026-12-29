import {
  Menu,
  Home,
  Keyboard,
  Mouse,
  SlidersHorizontal,
  Settings,
} from "lucide-react";
import type { NavPage, OverviewState } from "../types";

interface NavRailProps {
  active: NavPage;
  compact: boolean;
  onSelect: (page: NavPage) => void;
  onToggleCompact: () => void;
  overview: OverviewState;
}

const PRIMARY_ITEMS: Array<{ id: NavPage; label: string; icon: typeof Home }> = [
  { id: "home", label: "首页", icon: Home },
  { id: "keyboard", label: "键盘 · 5108B", icon: Keyboard },
  { id: "mouse", label: "鼠标 · G3M", icon: Mouse },
];

export function NavRail({
  active,
  compact,
  onSelect,
  onToggleCompact,
  overview,
}: NavRailProps) {
  const kbOk = Boolean(overview.keyboard?.connected);
  const mouseOk = Boolean(overview.mouse?.connected);
  const mouseBat = overview.mouse?.battery?.percent;

  return (
    <aside className={`nav-pane ${compact ? "compact" : ""}`} aria-label="主导航">
      <div className="nav-top-row" data-tauri-drag-region>
        <button
          type="button"
          className="btn-icon"
          onClick={onToggleCompact}
          title={compact ? "展开侧边栏" : "折叠侧边栏"}
          aria-label={compact ? "展开侧边栏" : "折叠侧边栏"}
        >
          <Menu size={19} strokeWidth={1.75} />
        </button>
      </div>

      <nav className="nav-items">
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const isSelected = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isSelected ? "selected" : ""}`}
              onClick={() => onSelect(item.id)}
              title={compact ? item.label : undefined}
              aria-current={isSelected ? "page" : undefined}
              aria-label={item.label}
            >
              <Icon size={19} strokeWidth={1.75} />
              {!compact && <span className="nav-item-label">{item.label}</span>}
            </button>
          );
        })}

        <div className="nav-divider" />

        <button
          type="button"
          className={`nav-item ${active === "presets" ? "selected" : ""}`}
          onClick={() => onSelect("presets")}
          title={compact ? "配置方案" : undefined}
          aria-current={active === "presets" ? "page" : undefined}
          aria-label="配置方案"
        >
          <SlidersHorizontal size={19} strokeWidth={1.75} />
          {!compact && <span className="nav-item-label">配置方案</span>}
        </button>
      </nav>

      <div className="nav-spacer" />

      {!compact ? (
        <div className="nav-device-footer" aria-label="当前外设">
          <span className="nav-device-caption">当前外设</span>
          <div className="nav-device-pill">
            <button
              type="button"
              className="nav-device-row"
              onClick={() => onSelect("keyboard")}
              title="前往键盘设置"
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className={`status-dot ${kbOk ? "online" : "offline"}`} />
                5108B
              </span>
              <span>{kbOk ? `配置 ${(overview.keyboard?.activeProfile ?? 0) + 1}` : "未连接"}</span>
            </button>
            <button
              type="button"
              className="nav-device-row"
              onClick={() => onSelect("mouse")}
              title="前往鼠标设置"
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className={`status-dot ${mouseOk ? "online" : "offline"}`} />
                G3M PRO
              </span>
              <span>
                {mouseOk
                  ? mouseBat !== undefined
                    ? `${mouseBat}%`
                    : "已连接"
                  : "未连接"}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="nav-compact-status"
          onClick={() => onSelect("home")}
          title={`5108B: ${kbOk ? "已连接" : "未连接"} · G3M PRO: ${mouseOk ? (mouseBat !== undefined ? `${mouseBat}%` : "已连接") : "未连接"}`}
          aria-label="查看设备连接状态"
        >
          <span className={`status-dot ${kbOk ? "online" : "offline"}`} />
          <span className={`status-dot ${mouseOk ? "online" : "offline"}`} />
        </button>
      )}

      <button
        type="button"
        className={`nav-item ${active === "settings" ? "selected" : ""}`}
        onClick={() => onSelect("settings")}
        title={compact ? "设置" : undefined}
        aria-current={active === "settings" ? "page" : undefined}
        aria-label="设置"
      >
        <Settings size={19} strokeWidth={1.75} />
        {!compact && <span className="nav-item-label">设置</span>}
      </button>
    </aside>
  );
}

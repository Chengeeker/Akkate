import {
  Home,
  Keyboard,
  Mouse,
  SlidersHorizontal,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { NavPage, OverviewState } from "../types";

interface NavRailProps {
  active: NavPage;
  compact: boolean;
  onSelect: (page: NavPage) => void;
  onToggleCompact: () => void;
  overview: OverviewState;
}

const ITEMS: Array<{ id: NavPage; label: string; icon: typeof Home }> = [
  { id: "home", label: "首页", icon: Home },
  { id: "keyboard", label: "键盘 · 5108B", icon: Keyboard },
  { id: "mouse", label: "鼠标 · G3M", icon: Mouse },
  { id: "presets", label: "配置方案", icon: SlidersHorizontal },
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
      <div className="nav-brand-row">
        {!compact && (
          <div className="nav-brand">
            <div className="nav-brand-icon" aria-hidden="true">A</div>
            <span className="nav-brand-title">Akkate</span>
          </div>
        )}
        <button
          type="button"
          className="btn-icon"
          onClick={onToggleCompact}
          title={compact ? "展开侧边栏" : "折叠侧边栏"}
          aria-label={compact ? "展开侧边栏" : "折叠侧边栏"}
        >
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <nav className="nav-items">
        {ITEMS.map((item) => {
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
              <Icon size={20} />
              {!compact && <span className="nav-item-label">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="nav-spacer" />

      {!compact && (
        <div className="nav-status-card" aria-label="设备连接摘要">
          <div className="nav-status-line">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span className={`status-dot ${kbOk ? "online" : "offline"}`} />
              5108B
            </span>
            <span>{kbOk ? `配置 ${(overview.keyboard?.activeProfile ?? 0) + 1}` : "未连接"}</span>
          </div>
          <div className="nav-status-line">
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
          </div>
        </div>
      )}

      <div className="nav-divider" />

      <button
        type="button"
        className={`nav-item ${active === "settings" ? "selected" : ""}`}
        onClick={() => onSelect("settings")}
        title={compact ? "设置" : undefined}
        aria-current={active === "settings" ? "page" : undefined}
        aria-label="设置"
      >
        <Settings size={20} />
        {!compact && <span className="nav-item-label">设置</span>}
      </button>
    </aside>
  );
}

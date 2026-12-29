import { useEffect, useState } from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "../api/bridge";

export function TitleBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized).catch(() => {});
    let unlisten: (() => void) | undefined;
    win
      .onResized(() => {
        win.isMaximized().then(setMaximized).catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, []);

  if (!isTauri()) {
    return (
      <header className="titlebar-strip">
        <div className="titlebar-drag" />
      </header>
    );
  }

  const win = getCurrentWindow();

  return (
    <header className="titlebar-strip">
      <div
        className="titlebar-drag"
        data-tauri-drag-region
        onDoubleClick={() => {
          void win.toggleMaximize();
        }}
      />
      <div className="titlebar-controls">
        <button
          type="button"
          className="caption-btn"
          aria-label="最小化"
          onClick={() => void win.minimize()}
        >
          <Minus size={14} strokeWidth={1.6} />
        </button>
        <button
          type="button"
          className="caption-btn"
          aria-label={maximized ? "还原窗口" : "最大化"}
          onClick={() => void win.toggleMaximize()}
        >
          {maximized ? <Copy size={12} strokeWidth={1.6} /> : <Square size={12} strokeWidth={1.6} />}
        </button>
        <button
          type="button"
          className="caption-btn close"
          aria-label="关闭"
          onClick={() => void win.close()}
        >
          <X size={15} strokeWidth={1.6} />
        </button>
      </div>
    </header>
  );
}

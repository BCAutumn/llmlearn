import { useEffect, useRef, type ReactNode } from 'react';
import './SidePanel.css';

export interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  /** 面板的无障碍名称，例如“概念卡”。 */
  label: string;
  /** 顶栏左侧的小字，例如“概念卡”或返回按钮。 */
  bar?: ReactNode;
  children: ReactNode;
}

/**
 * 非模态侧栏（窄屏为底部面板）。
 * 打开时把焦点移进面板，关闭时还给打开前的元素；Esc 关闭。
 * 用非模态是因为读者需要一边看卡片一边继续读正文、点下一个术语。
 */
export function SidePanel({ open, onClose, label, bar, children }: SidePanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement ? active : null;
    panelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  return (
    <>
      <div className="ds-panel-backdrop" hidden={!open} onClick={onClose} />
      <aside
        ref={panelRef}
        className="ds-panel"
        role="dialog"
        aria-modal="false"
        aria-label={label}
        hidden={!open}
        tabIndex={-1}
      >
        <div className="ds-panel__bar">
          <div>{bar}</div>
          <button type="button" className="ds-panel__close" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ds-panel__body">{children}</div>
      </aside>
    </>
  );
}

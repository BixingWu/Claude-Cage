import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Compact floating action menu for sidebar rows (Desktop instances, sessions,
// and desktop-app plugins). Reuses .menu.project-action-menu so every sidebar
// overflow menu shares identical spacing, typography, keyboard navigation, and
// viewport clamping.
export function RowActionMenu({
  menu,
  label,
  items,
  onClose,
  menuId,
}) {
  const node = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [position, setPosition] = useState(() => ({
    left: 8,
    top: 8,
    ready: false,
  }));

  useLayoutEffect(() => {
    const element = node.current;
    const anchor = menu.anchor;
    if (!element || !anchor?.isConnected) {
      closeRef.current();
      return;
    }
    const rect = element.getBoundingClientRect();
    const width = rect.width || 176;
    const height = rect.height || 140;
    const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));
    let left;
    let top;
    if (menu.point) {
      left = clamp(menu.point.x, 8, window.innerWidth - width - 8);
      top = clamp(menu.point.y, 8, window.innerHeight - height - 8);
    } else {
      const box = anchor.getBoundingClientRect();
      left = clamp(box.right - width, 8, window.innerWidth - width - 8);
      top = box.bottom + 4 + height <= window.innerHeight - 8
        ? box.bottom + 4
        : Math.max(8, box.top - height - 4);
    }
    setPosition({ left, top, ready: true });
    const dismiss = (restoreFocus = false) => {
      if (restoreFocus && anchor.isConnected) anchor.focus();
      closeRef.current();
    };
    const outside = (event) => {
      if (!element.contains(event.target) && !anchor.contains(event.target)) dismiss();
    };
    const outsideContext = (event) => {
      if (!element.contains(event.target)) dismiss();
    };
    const keydown = (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") event.preventDefault();
        event.stopPropagation();
        dismiss(event.key === "Escape");
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const buttons = [...element.querySelectorAll("button:not(:disabled)")];
        if (!buttons.length) return;
        const index = buttons.indexOf(document.activeElement);
        const next = event.key === "Home" ? 0
          : event.key === "End" ? buttons.length - 1
          : event.key === "ArrowUp" && index < 0 ? buttons.length - 1
          : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }
    };
    const closeCommand = () => dismiss(true);
    const onScroll = (event) => {
      if (!element.contains(event.target)) dismiss();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("contextmenu", outsideContext, true);
    document.addEventListener("click", outside, true);
    document.addEventListener("keydown", keydown);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("cage-close-modal", closeCommand);
    window.addEventListener("resize", closeCommand);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("contextmenu", outsideContext, true);
      document.removeEventListener("click", outside, true);
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("cage-close-modal", closeCommand);
      window.removeEventListener("resize", closeCommand);
    };
  }, [menu]);

  useEffect(() => {
    if (position.ready) node.current?.querySelector("button:not(:disabled)")?.focus();
  }, [position.ready, menu]);

  if (!items.length) return null;

  return createPortal(
    <div
      ref={node}
      id={menuId}
      className="menu project-action-menu"
      role="menu"
      aria-label={label}
      style={{
        left: position.left,
        top: position.top,
        visibility: position.ready ? "visible" : "hidden",
      }}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        const showSeparator = item.separatorBefore && index > 0;
        return (
          <React.Fragment key={item.id || item.label}>
            {showSeparator && <div className="menu-separator" role="separator" />}
            <button
              type="button"
              role="menuitem"
              title={item.title}
              className={item.danger ? "menu-item-danger" : undefined}
              disabled={item.disabled}
              onClick={() => {
                if (menu.anchor?.isConnected) menu.anchor.focus();
                onClose();
                item.onSelect?.(menu.anchor);
              }}
            >
              {Icon && <Icon size={15} aria-hidden="true" />}
              {item.label}
            </button>
          </React.Fragment>
        );
      })}
    </div>,
    document.body,
  );
}

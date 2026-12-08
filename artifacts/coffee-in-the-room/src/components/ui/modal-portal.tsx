import * as React from "react";
import { createPortal } from "react-dom";

let activeScrollLocks = 0;
let previousBodyOverflow = "";

export function useBodyScrollLock(locked: boolean) {
  React.useEffect(() => {
    if (!locked || typeof document === "undefined") return;

    if (activeScrollLocks === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.classList.add("modal-scroll-lock");
    }
    activeScrollLocks += 1;

    return () => {
      activeScrollLocks = Math.max(0, activeScrollLocks - 1);
      if (activeScrollLocks === 0) {
        document.body.style.overflow = previousBodyOverflow;
        document.documentElement.classList.remove("modal-scroll-lock");
      }
    };
  }, [locked]);
}

interface ModalPortalProps {
  open?: boolean;
  onClose?: () => void;
  children: React.ReactNode;
}

export function ModalPortal({ open = true, onClose, children }: ModalPortalProps) {
  useBodyScrollLock(open);

  React.useEffect(() => {
    if (!open || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

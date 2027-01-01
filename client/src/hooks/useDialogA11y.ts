import { useEffect, useRef, type RefObject } from 'react';

const dialogStack: symbol[] = [];
let lockedCount = 0;
let savedOverflow = '';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared accessibility hook for modals & drawers:
 * - Ref-counted body scroll lock (safe with stacked modals)
 * - Escape closes only the topmost open dialog
 * - Tab / Shift+Tab focus trap inside the topmost dialog
 * - Restores focus to the previously focused element when topmost dialog closes
 */
export function useDialogA11y(
  open: boolean,
  onClose: () => void,
  containerRef?: RefObject<HTMLElement | null>
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const token = Symbol('dialog');
    dialogStack.push(token);

    const prevFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (typeof document !== 'undefined') {
      if (lockedCount === 0) {
        savedOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
      }
      lockedCount += 1;
    }

    const focusTimer = window.setTimeout(() => {
      const el = containerRef?.current;
      if (!el || el.contains(document.activeElement)) return;
      const focusable = el.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable) focusable.focus({ preventScroll: true });
      else if (el.tabIndex >= 0) el.focus({ preventScroll: true });
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const el = containerRef?.current;
        if (!el) return;
        const focusables = Array.from(
          el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((node) => node.offsetParent !== null || node === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || !el.contains(active) || active === first) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (!active || !el.contains(active) || active === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      const wasTopmost = dialogStack[dialogStack.length - 1] === token;
      const idx = dialogStack.lastIndexOf(token);
      if (idx !== -1) dialogStack.splice(idx, 1);
      if (typeof document !== 'undefined') {
        lockedCount = Math.max(0, lockedCount - 1);
        if (lockedCount === 0) {
          document.body.style.overflow = savedOverflow;
        }
      }
      if (wasTopmost && prevFocused && prevFocused.isConnected) {
        try {
          prevFocused.focus({ preventScroll: true });
        } catch {
          // ignore focus restore failure
        }
      }
    };
  }, [open, containerRef]);
}

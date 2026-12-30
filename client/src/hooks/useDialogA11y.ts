import { useEffect, useRef, type RefObject } from 'react';

const dialogStack: symbol[] = [];
let lockedCount = 0;
let savedOverflow = '';

/**
 * Shared accessibility hook for modals & drawers:
 * - Ref-counted body scroll lock (safe with stacked modals)
 * - Escape closes only the topmost open dialog
 * - Restores focus to the previously focused element on close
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
      const focusable = el.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) focusable.focus({ preventScroll: true });
      else if (el.tabIndex >= 0) el.focus({ preventScroll: true });
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dialogStack[dialogStack.length - 1] !== token) return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      const idx = dialogStack.lastIndexOf(token);
      if (idx !== -1) dialogStack.splice(idx, 1);
      if (typeof document !== 'undefined') {
        lockedCount = Math.max(0, lockedCount - 1);
        if (lockedCount === 0) {
          document.body.style.overflow = savedOverflow;
        }
      }
      if (prevFocused && prevFocused.isConnected) {
        try {
          prevFocused.focus({ preventScroll: true });
        } catch {
          // ignore focus restore failure
        }
      }
    };
  }, [open, containerRef]);
}

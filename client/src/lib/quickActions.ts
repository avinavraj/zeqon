export type ZeqonQuickAction =
  | { type: 'workout:live' }
  | { type: 'workout:yoga-flow' }
  | { type: 'workout:yoga-trees' }
  | { type: 'workout:skill-trees' }
  | { type: 'workout:library' }
  | { type: 'focus:start'; minutes: number; title?: string };

const EVENT_NAME = 'zeqon:quick-action';
let pendingWorkoutAction: ZeqonQuickAction | null = null;

export function dispatchQuickAction(action: ZeqonQuickAction): void {
  if (typeof window === 'undefined') return;
  if (action.type.startsWith('workout:')) {
    pendingWorkoutAction = action;
  }
  window.dispatchEvent(
    new CustomEvent<ZeqonQuickAction>(EVENT_NAME, { detail: action })
  );
}

export function subscribeQuickAction(
  handler: (action: ZeqonQuickAction) => void,
  opts?: { consumePending?: 'workout' | 'focus' }
): () => void {
  if (typeof window === 'undefined') return () => {};
  let active = true;
  const listener = (e: Event) => {
    const detail = (e as CustomEvent<ZeqonQuickAction>).detail;
    if (!detail) return;
    if (
      opts?.consumePending === 'workout' &&
      pendingWorkoutAction === detail
    ) {
      pendingWorkoutAction = null;
    }
    handler(detail);
  };
  window.addEventListener(EVENT_NAME, listener);
  if (opts?.consumePending === 'workout' && pendingWorkoutAction) {
    const queued = pendingWorkoutAction;
    pendingWorkoutAction = null;
    queueMicrotask(() => {
      if (active) handler(queued);
    });
  }
  return () => {
    active = false;
    window.removeEventListener(EVENT_NAME, listener);
  };
}

/**
 * Returns `⌘K` on Apple platforms and `Ctrl+K` on Windows, Linux, and ChromeOS.
 */
export function getPaletteShortcutLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl+K';
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform =
    nav.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    '';
  return /mac|iphone|ipad|ipod/i.test(platform) ? '⌘K' : 'Ctrl+K';
}

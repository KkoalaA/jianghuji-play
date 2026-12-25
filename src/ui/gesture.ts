export const CARD_DRAG_THRESHOLD_PX = 6;
export const CLICK_SUPPRESS_PX = 9;
export const SWIPE_MIN_DX = 36;
export const SWIPE_RATIO = 1.3;

export interface SwipeResult {
  suppressClick: boolean;
  direction: -1 | 0 | 1;
}

export function evaluateSwipeGesture(
  dx: number,
  dy: number,
  hadMoved: boolean,
): SwipeResult {
  const suppressClick = hadMoved || Math.hypot(dx, dy) > CLICK_SUPPRESS_PX;
  if (Math.abs(dx) > SWIPE_MIN_DX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO) {
    return {
      suppressClick: true,
      direction: dx < 0 ? 1 : -1,
    };
  }
  return {
    suppressClick,
    direction: 0,
  };
}

export interface SwipeControllerOptions {
  root: HTMLElement;
  selector: string;
  isLocked: () => boolean;
  isReducedMotion: () => boolean;
  onDrag?: (dx: number) => void;
  onReset: () => void;
  onSwipe: (direction: -1 | 1) => void;
}

export interface SwipeController {
  shouldIgnoreClick(): boolean;
  destroy(): void;
}

interface ActivePointer {
  id: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export function attachSwipeController(options: SwipeControllerOptions): SwipeController {
  let active: ActivePointer | null = null;
  let suppressUntil = 0;

  const cancelDrag = (): void => {
    active = null;
    options.onReset();
  };

  const onPointerDownCapture = (e: PointerEvent): void => {
    if (e.isPrimary) {
      suppressUntil = 0;
    } else if (active) {
      cancelDrag();
      suppressUntil = Number.POSITIVE_INFINITY;
    }
  };

  const onRootPointerDown = (e: PointerEvent): void => {
    if (options.isLocked() || !e.isPrimary) return;
    const target = e.target as Element | null;
    if (!target || !target.closest(options.selector)) return;
    active = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const onWindowPointerMove = (e: PointerEvent): void => {
    if (!active || active.id !== e.pointerId) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    if (Math.hypot(dx, dy) > CLICK_SUPPRESS_PX) {
      active.moved = true;
    }
    if (!options.isReducedMotion()) {
      options.onDrag?.(dx);
    }
  };

  const onWindowPointerUp = (e: PointerEvent): void => {
    if (!active || active.id !== e.pointerId) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    const result = evaluateSwipeGesture(dx, dy, active.moved);
    if (result.suppressClick) {
      suppressUntil = performance.now() + 450;
    }
    active = null;
    if (result.direction !== 0) {
      options.onSwipe(result.direction);
    } else {
      options.onReset();
    }
  };

  const onWindowPointerCancel = (): void => {
    if (active) cancelDrag();
  };

  document.addEventListener('pointerdown', onPointerDownCapture, true);
  options.root.addEventListener('pointerdown', onRootPointerDown);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerCancel);

  return {
    shouldIgnoreClick: () => performance.now() < suppressUntil,
    destroy: () => {
      document.removeEventListener('pointerdown', onPointerDownCapture, true);
      options.root.removeEventListener('pointerdown', onRootPointerDown);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
    },
  };
}

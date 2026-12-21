import type { Vec2 } from '../model/document';
import type { Viewport } from './viewport';
import { panViewport, zoomViewportAt } from './viewport';

export interface WheelLikeEvent {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  clientX: number;
  clientY: number;
}

export interface BoardOriginRect {
  left: number;
  top: number;
}

/**
 * Handles Mac trackpad pinch (wheel + ctrlKey) and two-finger scroll pan inside the board.
 * Outside the board, callers must not attach this handler so browser defaults remain untouched.
 */
export function viewportFromWheelEvent(
  event: WheelLikeEvent,
  viewport: Viewport,
  rect: BoardOriginRect,
): Viewport {
  if (event.ctrlKey || event.metaKey) {
    const clampedDelta = Math.max(-120, Math.min(120, event.deltaY));
    const factor = Math.exp(-clampedDelta * 0.01);
    const anchorScreen: Vec2 = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
    return zoomViewportAt(viewport, factor, anchorScreen);
  }
  return panViewport(viewport, -event.deltaX, -event.deltaY);
}

export interface MousePanSession {
  startViewport: Viewport;
  startClient: Vec2;
}

export function beginMousePan(viewport: Viewport, client: Vec2): MousePanSession {
  return { startViewport: viewport, startClient: client };
}

export function updateMousePan(session: MousePanSession, client: Vec2): Viewport {
  return panViewport(
    session.startViewport,
    client.x - session.startClient.x,
    client.y - session.startClient.y,
  );
}

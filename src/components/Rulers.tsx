import type { DisplayUnit, Vec2 } from '../model/document';
import type { Viewport } from '../ui/viewport';
import { computeViewBox, docToScreen, generateRulerTicks } from '../ui/viewport';

export const RULER_SIZE_PX = 28;

interface RulersProps {
  viewport: Viewport;
  widthPx: number;
  heightPx: number;
  unit: DisplayUnit;
  pointerDoc: Vec2 | null;
}

export function TopRuler({ viewport, widthPx, unit, pointerDoc }: Omit<RulersProps, 'heightPx'>) {
  const viewBox = computeViewBox(viewport, widthPx, RULER_SIZE_PX);
  const ticks = generateRulerTicks(viewBox.x, viewBox.x + viewBox.width, viewport.pxPerMm, unit);
  const pointerX = pointerDoc ? docToScreen(pointerDoc, viewport).x : null;

  return (
    <svg
      className="ruler ruler-top"
      width={widthPx}
      height={RULER_SIZE_PX}
      aria-label="가로 눈금자"
      role="img"
    >
      <rect x={0} y={0} width={widthPx} height={RULER_SIZE_PX} className="ruler-bg" />
      {ticks.map((tick) => {
        const x = (tick.mm - viewport.originX) * viewport.pxPerMm;
        const tickTop = tick.major ? 10 : 19;
        return (
          <g key={tick.mm}>
            <line
              x1={x}
              y1={tickTop}
              x2={x}
              y2={RULER_SIZE_PX}
              className={tick.major ? 'ruler-tick-major' : 'ruler-tick-minor'}
            />
            {tick.major && (
              <text x={x + 3} y={11} className="ruler-label">
                {tick.label}
              </text>
            )}
          </g>
        );
      })}
      {pointerX !== null && pointerX >= 0 && pointerX <= widthPx && (
        <line x1={pointerX} y1={0} x2={pointerX} y2={RULER_SIZE_PX} className="ruler-pointer" />
      )}
    </svg>
  );
}

export function LeftRuler({ viewport, heightPx, unit, pointerDoc }: Omit<RulersProps, 'widthPx'>) {
  const viewBox = computeViewBox(viewport, RULER_SIZE_PX, heightPx);
  const ticks = generateRulerTicks(viewBox.y, viewBox.y + viewBox.height, viewport.pxPerMm, unit);
  const pointerY = pointerDoc ? docToScreen(pointerDoc, viewport).y : null;

  return (
    <svg
      className="ruler ruler-left"
      width={RULER_SIZE_PX}
      height={heightPx}
      aria-label="세로 눈금자"
      role="img"
    >
      <rect x={0} y={0} width={RULER_SIZE_PX} height={heightPx} className="ruler-bg" />
      {ticks.map((tick) => {
        const y = (tick.mm - viewport.originY) * viewport.pxPerMm;
        const tickLeft = tick.major ? 10 : 19;
        return (
          <g key={tick.mm}>
            <line
              x1={tickLeft}
              y1={y}
              x2={RULER_SIZE_PX}
              y2={y}
              className={tick.major ? 'ruler-tick-major' : 'ruler-tick-minor'}
            />
            {tick.major && (
              <text
                x={10}
                y={y + 3}
                transform={`rotate(-90 10 ${y + 3})`}
                className="ruler-label"
              >
                {tick.label}
              </text>
            )}
          </g>
        );
      })}
      {pointerY !== null && pointerY >= 0 && pointerY <= heightPx && (
        <line x1={0} y1={pointerY} x2={RULER_SIZE_PX} y2={pointerY} className="ruler-pointer" />
      )}
    </svg>
  );
}

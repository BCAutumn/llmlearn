import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { formatNumber } from './format';
import { arrowGeometry, snapPoint, type Point } from './geometry';
import { ROLE_COLOR, type InkRole } from './roles';
import './VectorPlane.css';

export interface PlaneVector {
  readonly id: string;
  readonly point: Point;
  readonly role: InkRole;
  readonly label: string;
  readonly draggable?: boolean | undefined;
}

export interface VectorPlaneProps {
  /** 坐标轴范围：x、y 都从 −range 到 range。 */
  range: number;
  /** 拖动和方向键移动时的吸附步长。 */
  step: number;
  vectors: readonly PlaneVector[];
  onMove?: ((id: string, point: Point) => void) | undefined;
  /** 画在箭头下面的辅助图形（投影、夹角弧等），参数把平面坐标换算成 SVG 坐标。 */
  underlay?: ((toSvg: (p: Point) => Point) => ReactNode) | undefined;
  'aria-label': string;
}

const SIZE = 360;
const PAD = 12;
const KEY_MOVES: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
};

/** 可拖动向量的二维坐标平面。端点可以用鼠标、手指或方向键移动。 */
export function VectorPlane({
  range,
  step,
  vectors,
  onMove,
  underlay,
  'aria-label': label,
}: VectorPlaneProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const unit = (SIZE - 2 * PAD) / (2 * range);
  const origin = SIZE / 2;
  const toSvg = (p: Point): Point => ({ x: origin + p.x * unit, y: origin - p.y * unit });
  const fromSvg = (p: Point): Point => ({ x: (p.x - origin) / unit, y: (origin - p.y) / unit });

  const pointerToPlane = (event: PointerEvent<SVGCircleElement>): Point | undefined => {
    const matrix = svgRef.current?.getScreenCTM()?.inverse();
    if (matrix === undefined) return undefined;
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return snapPoint(fromSvg(local), step, range);
  };

  const onPointerMove = (id: string) => (event: PointerEvent<SVGCircleElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const point = pointerToPlane(event);
    if (point !== undefined) onMove?.(id, point);
  };

  const onKeyDown = (vector: PlaneVector) => (event: KeyboardEvent<SVGCircleElement>) => {
    const move = KEY_MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    onMove?.(
      vector.id,
      snapPoint(
        { x: vector.point.x + move.x * step, y: vector.point.y + move.y * step },
        step,
        range,
      ),
    );
  };

  const ticks = Array.from({ length: 2 * range + 1 }, (_, i) => i - range);
  const o = toSvg({ x: 0, y: 0 });

  return (
    <svg
      ref={svgRef}
      className="ds-plane"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={label}
    >
      <g>
        {ticks.map((t) => {
          const p = toSvg({ x: t, y: t });
          const cls = t === 0 ? 'ds-plane__axis' : 'ds-plane__grid';
          return (
            <g key={t}>
              <line className={cls} x1={p.x} y1={PAD} x2={p.x} y2={SIZE - PAD} />
              <line className={cls} x1={PAD} y1={p.y} x2={SIZE - PAD} y2={p.y} />
            </g>
          );
        })}
      </g>
      {underlay?.(toSvg)}
      {vectors.map((vector) => {
        const tip = toSvg(vector.point);
        const geometry = arrowGeometry(o, tip, 14);
        const color = ROLE_COLOR[vector.role];
        const length = Math.hypot(vector.point.x, vector.point.y) || 1;
        const labelPos = {
          x: tip.x + (vector.point.x / length) * 16 - 4,
          y: tip.y - (vector.point.y / length) * 16 + 5,
        };
        return (
          <g key={vector.id}>
            {geometry !== undefined && (
              <>
                <line
                  x1={o.x}
                  y1={o.y}
                  x2={geometry.lineEnd.x}
                  y2={geometry.lineEnd.y}
                  stroke={color}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
                <polygon
                  points={geometry.head.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={color}
                />
              </>
            )}
            <text className="ds-plane__label" x={labelPos.x} y={labelPos.y} fill={color}>
              {vector.label}
            </text>
            {vector.draggable === true && (
              <circle
                className="ds-plane__handle"
                cx={tip.x}
                cy={tip.y}
                r={22}
                tabIndex={0}
                role="button"
                aria-label={`向量 ${vector.label} 的端点，当前 (${formatNumber(vector.point.x, 1)}, ${formatNumber(vector.point.y, 1)})，可用方向键移动`}
                onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                onPointerMove={onPointerMove(vector.id)}
                onKeyDown={onKeyDown(vector)}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

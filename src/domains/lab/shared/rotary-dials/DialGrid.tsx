import { useId } from 'react';
import { polar, sectorPath } from './dial-geometry';
import './DialGrid.css';

/** 表盘上的一块扇形：从角度 0 逆时针扫到 to。seen：训练时转到过；unseen：要转到、训练时却没见过。 */
export interface DialSector {
  readonly from: number;
  readonly to: number;
  readonly kind: 'seen' | 'unseen';
}

export interface DialSpec {
  /** 表盘底色（CSS 颜色），省略时用面板色。 */
  readonly fill?: string | undefined;
  readonly sectors?: readonly DialSector[] | undefined;
  /** 指针的角度（弧度）。省略时不画指针。 */
  readonly hand?: number | undefined;
}

export interface DialGridProps {
  dials: readonly DialSpec[];
  columns: number;
  selected?: number | undefined;
  /** 点一个表盘选中它。键盘用户靠图旁的滑块选，所以表盘本身不进 Tab 顺序。 */
  onSelect?: ((index: number) => void) | undefined;
  'aria-label': string;
}

const CELL = 40;
const RADIUS = 15;
// 左边留一列写每行第一根指针的编号
const GUTTER = 22;

/**
 * 一组小表盘，一根指针一个，按编号从左到右、从上到下排。
 * 64 根指针画在同一个 SVG 里：比 64 个小 SVG 轻，也方便一起缩放。
 */
export function DialGrid({
  dials,
  columns,
  selected,
  onSelect,
  'aria-label': label,
}: DialGridProps) {
  const hatchId = useId();
  const rows = Math.ceil(dials.length / columns);
  const width = GUTTER + columns * CELL;
  const height = rows * CELL;
  return (
    <svg
      className="lab-dials"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      data-selectable={onSelect === undefined ? undefined : ''}
    >
      <defs>
        <pattern
          id={hatchId}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line className="lab-dials__hatch" x1={0} y1={0} x2={0} y2={4} />
        </pattern>
      </defs>
      {Array.from({ length: rows }, (_, r) => (
        <text
          key={r}
          className="lab-dials__row"
          x={GUTTER - 6}
          y={r * CELL + CELL / 2 + 3.5}
          textAnchor="end"
        >
          {r * columns}
        </text>
      ))}
      {dials.map((dial, i) => {
        const center = {
          x: GUTTER + (i % columns) * CELL + CELL / 2,
          y: Math.floor(i / columns) * CELL + CELL / 2,
        };
        const tip = dial.hand === undefined ? undefined : polar(center, RADIUS - 2, dial.hand);
        const zero = polar(center, RADIUS + 3, 0);
        return (
          <g
            key={i}
            className="lab-dials__dial"
            data-selected={i === selected ? '' : undefined}
            onClick={onSelect === undefined ? undefined : () => onSelect(i)}
          >
            <rect
              className="lab-dials__hit"
              x={center.x - CELL / 2}
              y={center.y - CELL / 2}
              width={CELL}
              height={CELL}
            />
            <circle
              className="lab-dials__face"
              cx={center.x}
              cy={center.y}
              r={RADIUS}
              style={dial.fill === undefined ? undefined : { fill: dial.fill }}
            />
            {dial.sectors?.map((sector, j) => {
              const fill = sector.kind === 'unseen' ? `url(#${hatchId})` : undefined;
              const path = sectorPath(center, RADIUS, sector.from, sector.to);
              return path === undefined ? (
                <circle
                  key={j}
                  className={`lab-dials__sector lab-dials__sector--${sector.kind}`}
                  cx={center.x}
                  cy={center.y}
                  r={RADIUS}
                  fill={fill}
                />
              ) : (
                <path
                  key={j}
                  className={`lab-dials__sector lab-dials__sector--${sector.kind}`}
                  d={path}
                  fill={fill}
                />
              );
            })}
            <circle className="lab-dials__rim" cx={center.x} cy={center.y} r={RADIUS} />
            <line
              className="lab-dials__zero"
              x1={center.x + RADIUS - 1}
              y1={center.y}
              x2={zero.x}
              y2={zero.y}
            />
            {tip !== undefined && (
              <line className="lab-dials__hand" x1={center.x} y1={center.y} x2={tip.x} y2={tip.y} />
            )}
            {i === selected && (
              <circle className="lab-dials__ring" cx={center.x} cy={center.y} r={RADIUS + 3.5} />
            )}
          </g>
        );
      })}
    </svg>
  );
}

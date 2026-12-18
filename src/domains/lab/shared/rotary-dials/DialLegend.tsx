import { useId } from 'react';
import './DialGrid.css';

export interface DialLegendItem {
  readonly kind: 'seen' | 'unseen';
  readonly text: string;
}

/** 表盘图例：小色块和表盘里的扇形用同一套样式，读者对照着看。 */
export function DialLegend({ items }: { items: readonly DialLegendItem[] }) {
  const hatchId = useId();
  return (
    <p className="lab-dials-legend">
      {items.map((item) => (
        <span key={item.kind} className="lab-dials-legend__item">
          <svg className="lab-dials-legend__swatch" viewBox="0 0 14 14" aria-hidden="true">
            <defs>
              <pattern
                id={`${hatchId}-${item.kind}`}
                width={4}
                height={4}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line className="lab-dials__hatch" x1={0} y1={0} x2={0} y2={4} />
              </pattern>
            </defs>
            <rect className="lab-dials__face" x={0.5} y={0.5} width={13} height={13} />
            <rect
              className={`lab-dials__sector lab-dials__sector--${item.kind}`}
              x={0.5}
              y={0.5}
              width={13}
              height={13}
              fill={item.kind === 'unseen' ? `url(#${hatchId}-${item.kind})` : undefined}
            />
            <rect className="lab-dials__rim" x={0.5} y={0.5} width={13} height={13} />
          </svg>
          {item.text}
        </span>
      ))}
    </p>
  );
}

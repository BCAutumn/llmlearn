import { useState } from 'react';
import { formatFactor, formatNumber } from '../../../../design-system/viz/format';
import { arcPath, type Point } from '../../../../design-system/viz/geometry';
import { VectorPlane } from '../../../../design-system/viz/VectorPlane';
import { describeAlignment } from './functions/describe-alignment';
import './DotProductExplorer.css';

const RANGE = 4;
const STEP = 0.5;

/** 拖动两个向量，实时看点积、长度、夹角和投影如何变化。 */
export function DotProductExplorer() {
  const [a, setA] = useState<Point>({ x: 3, y: 1 });
  const [b, setB] = useState<Point>({ x: 1, y: 2.5 });
  const info = describeAlignment(a, b);

  const move = (id: string, point: Point) => (id === 'a' ? setA(point) : setB(point));

  return (
    <div className="lab-dot">
      <VectorPlane
        range={RANGE}
        step={STEP}
        aria-label="可拖动的两个二维向量 a 和 b"
        onMove={move}
        vectors={[
          { id: 'a', point: a, role: 'q', label: 'a', draggable: true },
          { id: 'b', point: b, role: 'k', label: 'b', draggable: true },
        ]}
        underlay={(toSvg) => {
          const o = toSvg({ x: 0, y: 0 });
          const tipB = toSvg(b);
          const proj = info.projection === undefined ? undefined : toSvg(info.projection);
          return (
            <g>
              {proj !== undefined && (
                <>
                  <line
                    x1={o.x}
                    y1={o.y}
                    x2={proj.x}
                    y2={proj.y}
                    stroke="var(--ink-q)"
                    strokeOpacity={0.28}
                    strokeWidth={11}
                    strokeLinecap="round"
                  />
                  <line
                    x1={tipB.x}
                    y1={tipB.y}
                    x2={proj.x}
                    y2={proj.y}
                    stroke="var(--color-ink-3)"
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                  />
                </>
              )}
              {info.angleDegrees !== undefined && (
                <path
                  d={arcPath(o, 26, Math.atan2(a.y, a.x), Math.atan2(b.y, b.x))}
                  fill="none"
                  stroke="var(--color-ink-3)"
                  strokeWidth={1.5}
                />
              )}
            </g>
          );
        }}
      />
      <div className="lab-dot__read" aria-live="polite">
        <div className="lab-dot__vectors">
          <b data-role="q">a</b> = ({formatNumber(a.x, 1)}, {formatNumber(a.y, 1)})　
          <b data-role="k">b</b> = ({formatNumber(b.x, 1)}, {formatNumber(b.y, 1)})
        </div>
        <div className="lab-dot__formula">
          a·b = {formatFactor(a.x)} × {formatFactor(b.x)} + {formatFactor(a.y)} ×{' '}
          {formatFactor(b.y)}
        </div>
        <div className="lab-dot__result">= {formatNumber(info.dot, 2)}</div>
        <div className="lab-dot__meta">
          |a| = {formatNumber(info.normA)}，|b| = {formatNumber(info.normB)}
          <br />
          {info.cosine === undefined || info.angleDegrees === undefined
            ? '夹角无定义'
            : `cos θ = ${formatNumber(info.cosine)}，θ ≈ ${Math.round(info.angleDegrees)}°`}
        </div>
        <div className="lab-dot__verdict">{info.verdict}</div>
      </div>
    </div>
  );
}

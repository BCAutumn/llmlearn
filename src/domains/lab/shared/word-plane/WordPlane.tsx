import type { ReactNode } from 'react';
import type { Point } from '../../../../design-system/viz/geometry';
import { clusterCenter } from './cluster-geometry';
import { CLUSTER_RX, CLUSTER_RY, X_RANGE, Y_RANGE, type WordCluster } from './word-positions';
import './WordPlane.css';

const UNIT = 40;
const PAD = 16;
const WIDTH = 2 * X_RANGE * UNIT + 2 * PAD;
const HEIGHT = 2 * Y_RANGE * UNIT + 2 * PAD;

export type ToSvg = (p: Point) => Point;

const toSvg: ToSvg = (p) => ({ x: PAD + (p.x + X_RANGE) * UNIT, y: PAD + (Y_RANGE - p.y) * UNIT });

export interface WordPlaneProps {
  clusters: readonly WordCluster[];
  /** 画在各团之上的内容（“苹果”、连线等），参数把平面坐标换算成 SVG 坐标。 */
  overlay?: ((toSvg: ToSvg) => ReactNode) | undefined;
  'aria-label': string;
}

/**
 * 画着几团词的平面。本身没有状态：2.3 节在构建期把它渲染成静态 SVG，
 * 2.4 节在交互图里随选项重画上层内容，两处的底图因此完全一致。
 */
export function WordPlane({ clusters, overlay, 'aria-label': label }: WordPlaneProps) {
  const origin = toSvg({ x: 0, y: 0 });
  return (
    <svg className="lab-wp" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
      <line className="lab-wp__axis" x1={PAD} y1={origin.y} x2={WIDTH - PAD} y2={origin.y} />
      <line className="lab-wp__axis" x1={origin.x} y1={PAD} x2={origin.x} y2={HEIGHT - PAD} />
      {clusters.map((cluster) => {
        const c = toSvg(clusterCenter(cluster));
        return (
          <g key={cluster.name}>
            <ellipse
              className="lab-wp__cluster"
              cx={c.x}
              cy={c.y}
              rx={UNIT * CLUSTER_RX}
              ry={UNIT * CLUSTER_RY}
            />
            <text
              className="lab-wp__cluster-name"
              x={c.x}
              y={c.y - UNIT * CLUSTER_RY - 6}
              textAnchor="middle"
            >
              {cluster.name}
            </text>
            {cluster.words.map((w) => {
              const p = toSvg(w);
              return (
                <g key={w.word}>
                  <circle className="lab-wp__dot" cx={p.x} cy={p.y} r={3.5} />
                  <text className="lab-wp__word" x={p.x + 7} y={p.y + 4.5}>
                    {w.word}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      {overlay?.(toSvg)}
    </svg>
  );
}

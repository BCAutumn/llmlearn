import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { arcPath, type Point } from '../../../../design-system/viz/geometry';
import { LinePlot, type PlotSeries } from '../../../../design-system/viz/LinePlot';
import { VectorPlane } from '../../../../design-system/viz/VectorPlane';
import {
  angleBetween,
  describeState,
  direction,
  GAP_MAX,
  isScheme,
  KEY_POS_MAX,
  curveLabels,
  MIN_ARC_DEGREES,
  KEY_WORD,
  QUERY_WORD,
  score,
  scoreCurve,
  withPosition,
  type Scheme,
} from './functions/rope-rotation';
import './RopeRotationExplorer.css';

const SCHEME_OPTIONS = [
  { key: 'rotary', label: '转查询和键（旋转位置编码）' },
  { key: 'additive', label: '加在输入上（2.6 节）' },
] as const;

const toPoint = ([x, y]: readonly [number, number]): Point => ({ x, y });

/** 拖动“狗”的位置和两个词相隔的步数，比较两种放位置信息的办法下，查询、键和分数怎样变。 */
export function RopeRotationExplorer() {
  const [scheme, setScheme] = useState<Scheme>('rotary');
  const [keyPos, setKeyPos] = useState(2);
  const [gap, setGap] = useState(1);
  const queryPos = keyPos + gap;
  const query = withPosition(scheme, QUERY_WORD, queryPos);
  const key = withPosition(scheme, KEY_WORD, keyPos);

  const labels = curveLabels(gap);
  const angle = angleBetween(query, key);
  const series: PlotSeries[] = (['rotary', 'additive'] as const).map((s) => ({
    key: s,
    points: scoreCurve(s, gap),
    variant: s === scheme ? 'main' : 'reference',
    label: labels[s],
  }));

  return (
    <div className="lab-rope">
      <ToggleGroup
        aria-label="位置信息怎么放"
        options={SCHEME_OPTIONS}
        value={scheme}
        onChange={(k) => {
          if (isScheme(k)) setScheme(k);
        }}
      />
      <div className="lab-rope__controls">
        <Slider
          label="“狗”的位置"
          labelWidth="6.5em"
          min={0}
          max={KEY_POS_MAX}
          step={1}
          value={keyPos}
          valueText={`第 ${keyPos} 位`}
          onChange={setKeyPos}
        />
        <Slider
          label="“咬”晚几步"
          labelWidth="6.5em"
          min={0}
          max={GAP_MAX}
          step={1}
          value={gap}
          valueText={`${gap} 步`}
          onChange={setGap}
        />
      </div>

      <div className="lab-rope__body">
        <VectorPlane
          range={4}
          step={0.5}
          aria-label={`平面上的查询和键：${describeState(scheme, keyPos, gap)}`}
          vectors={[
            { id: 'k', point: toPoint(key), role: 'k', label: `k${subscript(keyPos)}` },
            { id: 'q', point: toPoint(query), role: 'q', label: `q${subscript(queryPos)}` },
          ]}
          underlay={(toSvg) => {
            const o = toSvg({ x: 0, y: 0 });
            const words = [
              { id: 'q', word: QUERY_WORD, name: '咬', placed: query },
              { id: 'k', word: KEY_WORD, name: '狗', placed: key },
            ] as const;
            const a0 = direction(key);
            let delta = direction(query) - a0;
            while (delta > Math.PI) delta -= 2 * Math.PI;
            while (delta <= -Math.PI) delta += 2 * Math.PI;
            const mid = a0 + delta / 2;
            const radius = 34;
            return (
              <g>
                {words.map(({ id, word, name, placed }) => {
                  const tip = toSvg(toPoint(word));
                  const end = toSvg(toPoint(placed));
                  return (
                    <g key={id} className="lab-rope__word" data-role={id}>
                      <line
                        className="lab-rope__word-line"
                        x1={o.x}
                        y1={o.y}
                        x2={tip.x}
                        y2={tip.y}
                      />
                      {scheme === 'additive' && (
                        <line
                          className="lab-rope__shift"
                          x1={tip.x}
                          y1={tip.y}
                          x2={end.x}
                          y2={end.y}
                        />
                      )}
                      <circle className="lab-rope__word-dot" cx={tip.x} cy={tip.y} r={3} />
                      <text className="lab-rope__word-name" x={tip.x + 6} y={tip.y - 6}>
                        {name}
                      </text>
                    </g>
                  );
                })}
                {angle >= MIN_ARC_DEGREES && (
                  <>
                    <path className="lab-rope__arc" d={arcPath(o, radius, a0, a0 + delta)} />
                    <text
                      className="lab-rope__angle"
                      x={o.x + (radius + 16) * Math.cos(mid)}
                      y={o.y - (radius + 16) * Math.sin(mid) + 4}
                      textAnchor="middle"
                    >
                      {formatNumber(angle, 0)}°
                    </text>
                  </>
                )}
              </g>
            );
          }}
        />

        <div className="lab-rope__side">
          <LinePlot
            aria-label={`相隔 ${gap} 步时，分数随“狗”的位置变化：转查询和键是一条水平线，加在输入上忽高忽低`}
            x={{ domain: [0, KEY_POS_MAX], ticks: [0, 4, 8, 12, 16], label: '“狗”的位置' }}
            y={{ domain: [-6, 10], ticks: [-5, 0, 5, 10], label: '分数' }}
            height={250}
            series={series}
            markers={(['rotary', 'additive'] as const).map((s) => ({
              key: s,
              point: { x: keyPos, y: score(s, keyPos, gap) },
              emphasis: s === scheme ? 'strong' : 'muted',
            }))}
          />
          <p className="lab-rope__readout" aria-live="polite">
            {describeState(scheme, keyPos, gap)}
          </p>
        </div>
      </div>
    </div>
  );
}

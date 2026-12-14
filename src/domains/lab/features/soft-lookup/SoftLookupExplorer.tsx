import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent, subscript } from '../../../../design-system/viz/format';
import type { Point } from '../../../../design-system/viz/geometry';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { VectorPlane, type PlaneVector } from '../../../../design-system/viz/VectorPlane';
import {
  INITIAL_KEYS,
  INITIAL_QUERY,
  SCALE_MAX,
  SCALE_MIN,
  SCALE_STEP,
  VALUES,
} from './definitions/palette';
import { lookUpColor, rgbToCss } from './functions/soft-lookup';
import './SoftLookupExplorer.css';

const KEY_LABELS = INITIAL_KEYS.map((_, i) => `k${subscript(i + 1)}`);
const VALUE_LABELS = VALUES.map((v, i) => `v${subscript(i + 1)} ${v.name}`);
const ROW_HEIGHT = 36;
const MODE_OPTIONS = [
  { key: 'soft', label: '软查找（softmax）' },
  { key: 'hard', label: '硬查找（只取最高分）' },
];

/**
 * 拖动查询 q 和四个键 k，看权重怎样分配、混合出什么颜色。
 * 值的颜色就是数据本身（三维向量），不是界面配色，所以这里直接写 rgb，而不走设计系统的角色色。
 */
export function SoftLookupExplorer() {
  const [query, setQuery] = useState<Point>(INITIAL_QUERY);
  const [keys, setKeys] = useState<readonly Point[]>(INITIAL_KEYS);
  const [scale, setScale] = useState(1);
  const [mode, setMode] = useState('soft');
  const hard = mode === 'hard';
  const { scores, weights, output } = lookUpColor(query, keys, VALUES, { scale, hard });

  const vectors: PlaneVector[] = [
    ...keys.map((point, i) => ({
      id: `k${i}`,
      point,
      role: 'k' as const,
      label: KEY_LABELS[i] ?? '',
      draggable: true,
    })),
    { id: 'q', point: query, role: 'q', label: 'q', draggable: true },
  ];

  const onMove = (id: string, point: Point) => {
    if (id === 'q') {
      setQuery(point);
      return;
    }
    const index = Number(id.slice(1));
    setKeys((current) => current.map((k, i) => (i === index ? point : k)));
  };

  const reset = () => {
    setQuery(INITIAL_QUERY);
    setKeys(INITIAL_KEYS);
    setScale(1);
    setMode('soft');
  };

  const formula = weights.map((w, i) => `${formatNumber(w, 2)} × v${subscript(i + 1)}`).join(' + ');
  const outputText = output.map((c) => Math.round(c)).join(', ');

  return (
    <div className="lab-soft">
      <div className="lab-soft__body">
        <VectorPlane
          range={3}
          step={0.5}
          vectors={vectors}
          onMove={onMove}
          aria-label="查询 q 与四个键 k 的平面，每个键的末端是它对应的值的颜色"
          // 每个键的末端垫一个色块，表示“凭这个键找到的是这种颜色”
          underlay={(toSvg) =>
            keys.map((k, i) => {
              const p = toSvg(k);
              return (
                <circle
                  key={`swatch-${i}`}
                  className="lab-soft__tip"
                  cx={p.x}
                  cy={p.y}
                  r={13}
                  fill={rgbToCss(VALUES[i]?.rgb ?? [0, 0, 0])}
                />
              );
            })
          }
        />

        <div className="lab-soft__side">
          <MatrixGrid
            name="s"
            subtitle={`分数 q · kᵢ${scale === 1 || hard ? '' : `，再乘 ${formatNumber(scale, 2)}`}`}
            values={[scores]}
            colLabels={KEY_LABELS}
            digits={2}
          />

          <div>
            <p className="lab-soft__colhead">权重 w，以及每个键对应的值 v</p>
            <div className="lab-soft__weights">
              <div className="lab-soft__chips" aria-hidden="true">
                {VALUES.map((v) => (
                  <span
                    key={v.name}
                    className="lab-soft__chip"
                    style={{ background: rgbToCss(v.rgb), height: `${ROW_HEIGHT - 12}px` }}
                  />
                ))}
              </div>
              <ValueBars
                aria-label="每个值分到的权重"
                rowHeight={ROW_HEIGHT}
                bars={VALUES.map((v, i) => ({
                  key: v.name,
                  label: VALUE_LABELS[i] ?? '',
                  ratio: weights[i] ?? 0,
                  valueText: formatPercent(weights[i] ?? 0),
                }))}
              />
            </div>
          </div>

          <div className="lab-soft__output">
            <span
              className="lab-soft__mixed"
              role="img"
              aria-label={`混合出的颜色，RGB ${outputText}`}
              style={{ background: rgbToCss(output) }}
            />
            <p className="lab-soft__readout" aria-live="polite">
              <span>输出 = Σ wᵢ vᵢ</span>
              <span className="lab-soft__formula">= {formula}</span>
              <span className="lab-soft__formula">= ({outputText})</span>
            </p>
          </div>
        </div>
      </div>

      <div className="lab-soft__controls">
        <ToggleGroup aria-label="查找方式" options={MODE_OPTIONS} value={mode} onChange={setMode} />
        <div className="lab-soft__scale">
          <Slider
            label="分数放大"
            min={SCALE_MIN}
            max={SCALE_MAX}
            step={SCALE_STEP}
            value={scale}
            valueText={`× ${formatNumber(scale, 2)}`}
            onChange={setScale}
          />
        </div>
        <Button variant="quiet" onClick={reset}>
          复位
        </Button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { evaluateFolds, fitFolds, maxError, TARGETS, type TargetKey } from './functions/relu-folds';
import './ReluFoldsExplorer.css';

const TARGET_KEYS: readonly TargetKey[] = ['sine', 'bell'];
const TARGET_OPTIONS = TARGET_KEYS.map((key) => ({
  key,
  label: TARGETS[key].label,
}));
const isTarget = (key: string): key is TargetKey => TARGET_KEYS.some((k) => k === key);
const MAX_UNITS = 16;

// 画布坐标
const W = 560;
const H = 240;
const PAD = 16;
const SAMPLES = 240;

/** 拖动单元个数，看 k 个 ReLU 拼出的折线怎样一点点贴近目标曲线。 */
export function ReluFoldsExplorer() {
  const [targetKey, setTargetKey] = useState<TargetKey>('sine');
  const [k, setK] = useState(4);
  const target = TARGETS[targetKey];
  const folds = fitFolds(target, k);
  const error = maxError(target, folds);

  const [a, b] = target.domain;
  const [lo, hi] = target.range;
  const px = (x: number) => PAD + ((x - a) / (b - a)) * (W - 2 * PAD);
  const py = (y: number) => PAD + ((hi - y) / (hi - lo)) * (H - 2 * PAD);
  const xs = Array.from({ length: SAMPLES + 1 }, (_, s) => a + ((b - a) * s) / SAMPLES);
  const path = (f: (x: number) => number) =>
    xs.map((x) => `${px(x).toFixed(1)},${py(f(x)).toFixed(1)}`).join(' ');
  const knots = [...folds.breakpoints, b];

  return (
    <div className="lab-folds">
      <div className="lab-folds__controls">
        <ToggleGroup
          aria-label="目标曲线"
          options={TARGET_OPTIONS}
          value={targetKey}
          onChange={(key) => isTarget(key) && setTargetKey(key)}
        />
        <Slider
          label="ReLU 单元个数 k"
          labelWidth="8em"
          min={1}
          max={MAX_UNITS}
          step={1}
          value={k}
          valueText={`k = ${k}`}
          onChange={setK}
        />
      </div>

      <svg
        className="lab-folds__plot"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${target.label}和 ${k} 个 ReLU 单元拼成的折线，最大相差 ${formatNumber(error, 2)}`}
      >
        <line className="lab-folds__axis" x1={PAD} x2={W - PAD} y1={py(0)} y2={py(0)} />
        <polyline className="lab-folds__target" points={path(target.f)} />
        <polyline className="lab-folds__fit" points={path((x) => evaluateFolds(folds, x))} />
        {knots.map((t, j) => (
          <circle
            key={j}
            className="lab-folds__knot"
            cx={px(t)}
            cy={py(target.f(t))}
            r={j === knots.length - 1 ? 3.5 : 5}
          />
        ))}
      </svg>
      <p className="lab-folds__legend" aria-hidden="true">
        <span className="lab-folds__key lab-folds__key--target" />
        目标：{target.label}
        <span className="lab-folds__key lab-folds__key--fit" />
        {k} 个 ReLU 单元的折线
        <span className="lab-folds__dot" />
        折点
      </p>

      <p className="lab-folds__readout" aria-live="polite">
        {k} 个单元，折线有 {k} 段，和目标曲线最多相差 <b>{formatNumber(error, 3)}</b>。
        {k < MAX_UNITS ? '再加几个单元，折点更密，贴得更紧。' : '单元再多，还能贴得更紧。'}
      </p>
    </div>
  );
}

import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { divergingStyle } from '../../../../design-system/viz/heat';
import { norm } from '../../shared/math/linear-algebra';
import {
  averageStepSimilarity,
  DIM,
  formatMagnitude,
  INPUT,
  MAX_LAYERS,
  runStack,
  type StackMode,
} from './functions/residual-stack';
import './ResidualStackExplorer.css';

const MODE_OPTIONS: readonly { key: StackMode; label: string }[] = [
  { key: 'plain', label: '直接替换' },
  { key: 'residual', label: '残差连接' },
  { key: 'residual-norm', label: '残差 + 层归一化' },
];
const isMode = (key: string): key is StackMode => MODE_OPTIONS.some((o) => o.key === key);
const FORMULAS: Record<StackMode, string> = {
  plain: 'x ← 子层(x)',
  residual: 'x ← x + 子层(x)',
  'residual-norm': 'x ← 层归一化(x + 子层(x))',
};
// 颜色刻度固定为输入的最大绝对值：变小的向量褪成灰色，变大的向量颜色饱和
const HEAT_SCALE = Math.max(...INPUT.map((v) => Math.abs(v)));

function describeStack(mode: StackMode, rows: readonly (readonly number[])[], strength: number) {
  const layers = rows.length - 1;
  const start = formatMagnitude(norm(INPUT));
  const end = formatMagnitude(norm(rows[layers] ?? INPUT));
  const similarity = formatNumber(averageStepSimilarity(rows), 2);
  if (mode === 'plain') {
    return strength === 0
      ? '改动幅度是 0：第 1 层的输出全是 0，输入整个被抹掉了。直接替换时，一层要想“什么都不做”，得把参数学成恰好原样输出才行。'
      : `经过 ${layers} 层，长度从 ${start} 变成 ${end}：每层都把长度乘上一个倍数，层数一多，不是缩到接近 0，就是涨得很大。相邻两层的相似度平均是 ${similarity}，每一层都把向量重写了一遍。`;
  }
  if (mode === 'residual') {
    return strength === 0
      ? '改动幅度是 0：每层原样输出，多叠几层也不会把输入弄坏。'
      : `相邻两层的相似度平均是 ${similarity}：每层都在上一层的基础上修改。经过 ${layers} 层，长度从 ${start} 变成 ${end}；幅度大、层数多时，一层层加上去的改动会让长度越来越大。`;
  }
  return `每层相加之后做层归一化，长度一直是 ${formatNumber(Math.sqrt(DIM), 2)}（8 个数，平均值 0、标准差 1）。相邻两层的相似度平均是 ${similarity}。`;
}

/** 同一个向量穿过一摞层：比较直接替换、残差连接、残差加层归一化三种接法。 */
export function ResidualStackExplorer() {
  const [mode, setMode] = useState<StackMode>('plain');
  const [layers, setLayers] = useState(12);
  const [strength, setStrength] = useState(0.3);
  const rows = runStack(mode, layers, strength);

  return (
    <div className="lab-stack">
      <div className="lab-stack__controls">
        <ToggleGroup
          aria-label="每层怎样接"
          options={MODE_OPTIONS}
          value={mode}
          onChange={(key) => isMode(key) && setMode(key)}
        />
        <Slider
          label="层数"
          labelWidth="7em"
          min={1}
          max={MAX_LAYERS}
          step={1}
          value={layers}
          valueText={`${layers} 层`}
          onChange={setLayers}
        />
        <Slider
          label="每层改动的幅度"
          labelWidth="7em"
          min={0}
          max={1.5}
          step={0.05}
          value={strength}
          valueText={`s = ${formatNumber(strength, 2)}`}
          onChange={setStrength}
        />
      </div>

      <p className="lab-stack__formula">每一层：{FORMULAS[mode]}</p>

      <div
        className="lab-stack__table"
        role="table"
        aria-label={`${layers} 层之后每层输出的向量和长度`}
      >
        <div role="row" className="lab-stack__row lab-stack__row--head">
          <span role="columnheader">层</span>
          <span role="columnheader">向量的 {DIM} 个分量</span>
          <span role="columnheader" className="lab-stack__len">
            长度
          </span>
        </div>
        {rows.map((row, l) => (
          <div role="row" key={l} className="lab-stack__row">
            <span role="rowheader" className="lab-stack__label">
              {l === 0 ? '输入' : `第 ${l} 层`}
            </span>
            <span role="cell" className="lab-stack__strip" aria-hidden="true">
              {row.map((v, i) => (
                <span key={i} className="lab-stack__cell" style={divergingStyle(v / HEAT_SCALE)} />
              ))}
            </span>
            <span role="cell" className="lab-stack__len">
              {formatMagnitude(norm(row))}
            </span>
          </div>
        ))}
      </div>

      <p className="lab-stack__readout" aria-live="polite">
        {describeStack(mode, rows, strength)}
      </p>
    </div>
  );
}

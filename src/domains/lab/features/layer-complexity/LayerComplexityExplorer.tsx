import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatNumber, formatScientific } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  attentionToRecurrentRatio,
  KERNEL_WIDTH,
  LAYER_KINDS,
  LAYER_NAMES,
  layerCost,
  longestPath,
  sequentialSteps,
} from './functions/layer-complexity';
import './LayerComplexityExplorer.css';

// 两个滑块都按 2 的幂走：句子从 8 个词元到 4096 个，维度从 128 到 2048
const N_EXPONENT = { min: 3, max: 12, initial: 6 };
const D_EXPONENT = { min: 7, max: 11, initial: 9 };

const FORMULAS = {
  'self-attention': 'n²·d',
  recurrent: 'n·d²',
  convolutional: `k·n·d²`,
} as const;

function describe(n: number, d: number): string {
  const ratio = attentionToRecurrentRatio(n, d);
  const compare =
    ratio < 1
      ? `n 比 d 小，自注意力这一项只有循环层的 n/d = 1/${formatNumber(1 / ratio, 0)}`
      : ratio === 1
        ? 'n 等于 d，自注意力和循环层这一项一样大'
        : `n 比 d 大，自注意力这一项是循环层的 n/d = ${formatNumber(ratio, 0)} 倍`;
  return `n = ${n}，d = ${d}：${compare}。不管哪种情况，循环层都要一步接一步算 ${n} 步，第 1 个词的信息要传 ${n - 1} 次才到最后一个词；自注意力一步就把所有位置连起来。`;
}

/** 拖动句子长度 n 和向量维度 d，按论文表 1 的式子比较三种层的计算量、顺序步数和最长路径。 */
export function LayerComplexityExplorer() {
  const [nExponent, setNExponent] = useState(N_EXPONENT.initial);
  const [dExponent, setDExponent] = useState(D_EXPONENT.initial);
  const n = 2 ** nExponent;
  const d = 2 ** dExponent;
  const costs = LAYER_KINDS.map((kind) => layerCost(kind, n, d));
  const largest = Math.max(...costs);

  return (
    <div className="lab-cx">
      <div className="lab-cx__controls">
        <Slider
          label="句子长度"
          labelWidth="5em"
          min={N_EXPONENT.min}
          max={N_EXPONENT.max}
          step={1}
          value={nExponent}
          valueText={`n = ${n}`}
          onChange={setNExponent}
        />
        <Slider
          label="向量维度"
          labelWidth="5em"
          min={D_EXPONENT.min}
          max={D_EXPONENT.max}
          step={1}
          value={dExponent}
          valueText={`d = ${d}`}
          onChange={setDExponent}
        />
      </div>

      <div>
        <p className="lab-cx__colhead">每层的计算量（按表 1 的式子代入，只看量级）</p>
        <ValueBars
          aria-label="三种层每层的计算量"
          bars={LAYER_KINDS.map((kind, i) => {
            const cost = costs[i] ?? 0;
            return {
              key: kind,
              label: `${LAYER_NAMES[kind]} ${FORMULAS[kind]}`,
              ratio: cost / largest,
              valueText: formatScientific(cost),
            };
          })}
        />
      </div>

      <table className="lab-cx__table">
        <caption className="lab-cx__colhead">并行和传话</caption>
        <thead>
          <tr>
            <th scope="col">层</th>
            <th scope="col" className="lab-cx__num">
              要依次算几步
            </th>
            <th scope="col" className="lab-cx__num">
              最远两词间传几步
            </th>
          </tr>
        </thead>
        <tbody>
          {LAYER_KINDS.map((kind) => (
            <tr key={kind}>
              <th scope="row">{LAYER_NAMES[kind]}</th>
              <td className="lab-cx__num">{sequentialSteps(kind, n)}</td>
              <td className="lab-cx__num">{longestPath(kind, n)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="lab-cx__readout" aria-live="polite">
        {describe(n, d)}
      </p>
      <p className="lab-cx__note">
        卷积核宽 k = {KERNEL_WIDTH}；卷积层的传话步数按论文说的扩张卷积算，是叠几层才能连通全句。
      </p>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatFactor, formatNumber } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  activationCurves,
  describeGate,
  evaluateGate,
  FFN_BUDGET_ROWS,
  Z_MAX,
  Z_MIN,
} from './functions/swiglu-gate';
import './SwigluGateExplorer.css';

/** SwiGLU 交互实验：对比 Swish 与 ReLU 曲线、体验两路相乘的门控、核对 2/3 宽度对齐参数量。 */
export function SwigluGateExplorer() {
  const [gateInput, setGateInput] = useState(-1.0);
  const [valueInput, setValueInput] = useState(2.0);

  const { swishPoints, reluPoints } = useMemo(() => activationCurves(81), []);
  const sample = evaluateGate(gateInput, valueInput);

  return (
    <div className="lab-swiglu">
      <div className="lab-swiglu__controls">
        <Slider
          label="门控输入 x·w"
          labelWidth="6.5em"
          min={Z_MIN}
          max={Z_MAX}
          step={0.1}
          value={gateInput}
          valueText={formatNumber(gateInput, 1)}
          onChange={setGateInput}
        />
        <Slider
          label="数值支路 x·v"
          labelWidth="6.5em"
          min={-3}
          max={3}
          step={0.1}
          value={valueInput}
          valueText={formatNumber(valueInput, 1)}
          onChange={setValueInput}
        />
      </div>

      <div className="lab-swiglu__grid">
        <div className="lab-swiglu__plot">
          <LinePlot
            aria-label="Swish 与 ReLU 激活函数曲线对照"
            height={220}
            marginLeft={38}
            x={{ domain: [Z_MIN, Z_MAX], ticks: [-4, -2, 0, 2, 4], label: 'x·w' }}
            y={{
              domain: [-0.6, 4.2],
              ticks: [0, 1, 2, 3, 4],
              format: (v) => formatNumber(v, 0),
              label: '门控值',
            }}
            series={[
              {
                key: 'relu',
                points: reluPoints,
                variant: 'reference',
                label: { text: 'ReLU', at: { x: 2.5, y: 2.5 }, placement: 'above' },
              },
              {
                key: 'swish',
                points: swishPoints,
                variant: 'main',
                label: { text: 'Swish', at: { x: -1.3, y: -0.28 }, placement: 'below' },
              },
            ]}
            markers={[
              {
                key: 'current',
                point: { x: sample.gateInput, y: sample.swishVal },
                emphasis: 'strong',
                label: formatNumber(sample.swishVal, 2),
                placement: ['above', 'right', 'left'],
                guides: true,
              },
            ]}
          />
        </div>

        <div className="lab-swiglu__gate">
          <p className="lab-swiglu__heading">单个中间单元的门控乘法</p>
          <div className="lab-swiglu__eq">
            <span>Swish({formatNumber(sample.gateInput, 1)})</span>
            <span>×</span>
            <span>{formatFactor(sample.valueInput, 1)}</span>
            <span>=</span>
            <b>{formatNumber(sample.gatedOutput, 2)}</b>
          </div>
          <p className="lab-swiglu__sub">
            其中 σ({formatNumber(sample.gateInput, 1)}) = {formatNumber(sample.sigmoidVal, 2)}，
            Swish = {formatNumber(sample.swishVal, 2)}（同位置 ReLU ={' '}
            {formatNumber(sample.reluVal, 2)}）
          </p>

          <p className="lab-swiglu__heading lab-swiglu__heading--budget">
            三矩阵为何把宽度缩到 2/3？
          </p>
          <ValueBars
            aria-label="不同前馈层配置的参数量比较"
            rowHeight={30}
            bars={FFN_BUDGET_ROWS.map((row) => ({
              key: row.key,
              label: row.label,
              ratio: row.coeff / 12,
              valueText: row.detail,
            }))}
          />
        </div>
      </div>

      <p className="lab-swiglu__readout" aria-live="polite">
        {describeGate(sample)}
      </p>
    </div>
  );
}

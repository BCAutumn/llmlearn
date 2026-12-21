import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { layerNormSteps } from '../../shared/math/layer-norm';
import { VECTORS, type VectorKey } from './definitions/vectors';
import './LayerNormExplorer.css';

const isVector = (key: string): key is VectorKey => VECTORS.some((v) => v.key === key);
// 读数不随状态变化：它只提示读者该拖哪两个滑块、该盯哪一行
const READOUT =
  '拖动“整体放大”和“整体平移”：输入、μ、σ 都跟着变，(x − μ) ÷ σ 那一行却一动不动，因为正倍数的放大和平移被“减去平均值、除以标准差”抵消了。在这个示意图里，标量 γ 和 β 再把这一行调成需要的标准差和平均值（真实模型中每一维各有自己的 γ 和 β）。';
// 放大 100 倍后数会变成三位数，小数位跟着减少，手机上格子才放得下
const digitsFor = (values: readonly number[]) => {
  const largest = Math.max(...values.map((v) => Math.abs(v)));
  return largest >= 100 ? 0 : largest >= 10 ? 1 : 2;
};
const COL_LABELS = VECTORS[0].values.map((_, i) => `x${subscript(i + 1)}`);

/** 一个向量做层归一化的三步。整体放大、整体平移输入，归一化的结果不变。 */
export function LayerNormExplorer() {
  const [vectorKey, setVectorKey] = useState<VectorKey>('mixed');
  // 放大倍数取 10 的幂，滑块上是指数：从 0.1 倍到 100 倍
  const [scaleExponent, setScaleExponent] = useState(0);
  const [shift, setShift] = useState(0);
  const [gamma, setGamma] = useState(1);
  const [beta, setBeta] = useState(0);

  const base = VECTORS.find((v) => v.key === vectorKey) ?? VECTORS[0];
  const scale = 10 ** scaleExponent;
  const x = base.values.map((v) => v * scale + shift);
  const steps = layerNormSteps(x, gamma, beta);
  const scaleText = `× ${formatNumber(scale, scale < 1 ? 2 : scale < 10 ? 1 : 0)}`;

  return (
    <div className="lab-ln">
      <div className="lab-ln__controls">
        <ToggleGroup
          aria-label="选一个向量"
          options={VECTORS}
          value={vectorKey}
          onChange={(key) => isVector(key) && setVectorKey(key)}
        />
        <Slider
          label="整体放大"
          labelWidth="5em"
          min={-1}
          max={2}
          step={0.1}
          value={scaleExponent}
          valueText={scaleText}
          onChange={setScaleExponent}
        />
        <Slider
          label="整体平移"
          labelWidth="5em"
          min={-10}
          max={10}
          step={0.5}
          value={shift}
          valueText={`${shift >= 0 ? '+' : '−'} ${formatNumber(Math.abs(shift), 1)}`}
          onChange={setShift}
        />
        <Slider
          label="γ"
          labelWidth="5em"
          min={0}
          max={3}
          step={0.1}
          value={gamma}
          valueText={`γ = ${formatNumber(gamma, 1)}`}
          onChange={setGamma}
        />
        <Slider
          label="β"
          labelWidth="5em"
          min={-2}
          max={2}
          step={0.1}
          value={beta}
          valueText={`β = ${formatNumber(beta, 1)}`}
          onChange={setBeta}
        />
      </div>

      <div className="lab-ln__steps">
        <MatrixGrid
          name="x"
          subtitle="输入"
          values={[x]}
          colLabels={COL_LABELS}
          digits={digitsFor(x)}
          heat="diverging"
        />
        <p className="lab-ln__op">
          ↓ 减去平均值 μ = <b>{formatNumber(steps.mean, 2)}</b>
        </p>
        <MatrixGrid
          name="x − μ"
          values={[steps.centered]}
          colLabels={COL_LABELS}
          digits={digitsFor(steps.centered)}
          heat="diverging"
        />
        <p className="lab-ln__op">
          ↓ 除以标准差 σ = <b>{formatNumber(steps.std, 2)}</b>
        </p>
        <MatrixGrid
          name="(x − μ) ÷ σ"
          subtitle="平均值 0，标准差 1"
          values={[steps.normalized]}
          colLabels={COL_LABELS}
          digits={2}
          heat="diverging"
          heatScale={2.5}
        />
        <p className="lab-ln__op">↓ 乘以 γ，加上 β</p>
        <MatrixGrid
          name="输出"
          subtitle={`平均值 ${formatNumber(beta, 1)}，标准差 ${formatNumber(gamma, 1)}`}
          values={[steps.output]}
          colLabels={COL_LABELS}
          digits={2}
          heat="diverging"
          heatScale={2.5}
        />
      </div>

      <p className="lab-ln__readout" aria-live="polite">
        {READOUT}
      </p>
    </div>
  );
}

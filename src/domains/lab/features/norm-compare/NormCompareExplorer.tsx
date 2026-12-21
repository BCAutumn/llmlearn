import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import {
  compareNorms,
  describeNormComparison,
  isNormPreset,
  NORM_PRESETS,
  type NormPresetKey,
} from './functions/norm-compare';
import './NormCompareExplorer.css';

const COL_LABELS = NORM_PRESETS[0].values.map((_, i) => `x${subscript(i + 1)}`);

const digitsFor = (values: readonly number[]) => {
  const largest = Math.max(...values.map((v) => Math.abs(v)));
  return largest >= 100 ? 0 : largest >= 10 ? 1 : 2;
};

/** LayerNorm 与 RMSNorm 同台对照：拖放大和平移，看哪一条不变性被留下、哪一条被舍弃。 */
export function NormCompareExplorer() {
  const [presetKey, setPresetKey] = useState<NormPresetKey>('positive');
  const [scaleExponent, setScaleExponent] = useState(0);
  const [shift, setShift] = useState(0);

  const preset = NORM_PRESETS.find((p) => p.key === presetKey) ?? NORM_PRESETS[0];
  const scale = 10 ** scaleExponent;
  const comparison = compareNorms(preset.values, scale, shift);
  const scaleText = `× ${formatNumber(scale, scale < 1 ? 2 : scale < 10 ? 1 : 0)}`;

  return (
    <div className="lab-normcmp">
      <div className="lab-normcmp__controls">
        <ToggleGroup
          aria-label="选一个输入向量"
          options={NORM_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={presetKey}
          onChange={(key) => {
            if (isNormPreset(key)) setPresetKey(key);
          }}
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
      </div>

      <div className="lab-normcmp__input">
        <MatrixGrid
          name="x"
          subtitle="输入向量"
          values={[comparison.input]}
          colLabels={COL_LABELS}
          digits={digitsFor(comparison.input)}
          heat="diverging"
        />
      </div>

      <div className="lab-normcmp__panels">
        <div className="lab-normcmp__panel">
          <p className="lab-normcmp__head">LayerNorm（2017）</p>
          <p className="lab-normcmp__stats">
            μ = <b>{formatNumber(comparison.ln.mean, 2)}</b>，σ ={' '}
            <b>{formatNumber(comparison.ln.std, 2)}</b>
          </p>
          <MatrixGrid
            name="(x − μ) ÷ σ"
            subtitle="减均值、除标准差"
            values={[comparison.ln.normalized]}
            colLabels={COL_LABELS}
            digits={2}
            heat="diverging"
            heatScale={2.5}
          />
          <p className="lab-normcmp__diff">
            相对原输出最大变化：<b>{formatNumber(comparison.lnMaxDiff, 2)}</b>
          </p>
        </div>

        <div className="lab-normcmp__panel">
          <p className="lab-normcmp__head">RMSNorm（现代）</p>
          <p className="lab-normcmp__stats">
            不算 μ，直接算 RMS = <b>{formatNumber(comparison.rms.rms, 2)}</b>
          </p>
          <MatrixGrid
            name="x ÷ RMS"
            subtitle="只除以均方根"
            values={[comparison.rms.normalized]}
            colLabels={COL_LABELS}
            digits={2}
            heat="diverging"
            heatScale={2.5}
          />
          <p className="lab-normcmp__diff">
            相对原输出最大变化：<b>{formatNumber(comparison.rmsMaxDiff, 2)}</b>
          </p>
        </div>
      </div>

      <p className="lab-normcmp__readout" aria-live="polite">
        {describeNormComparison(scale, shift, comparison)}
      </p>
    </div>
  );
}

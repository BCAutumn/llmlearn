import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { H100_BF16_DENSE_TFLOPS } from '../../shared/math/pretraining';
import {
  COMPUTE_MODEL_PRESETS,
  formatDays,
  formatSciFlops,
  GPU_COUNT_CHOICES,
  presetForCompute,
  runComputeEstimate,
  SEQ_LEN_CHOICES,
} from './functions/compute-budget-calc';
import './ComputeBudgetCalcExplorer.css';

/** 5.3 预训练算力与工期估算器：对比 6ND 与长上下文注意力二次项，以及集群规模和 MFU 的影响。 */
export function ComputeBudgetCalcExplorer() {
  const [presetKey, setPresetKey] = useState<string>('llama3-405b');
  const [seqLen, setSeqLen] = useState<number>(8192);
  const [numGpus, setNumGpus] = useState<number>(16_384);
  const [mfuPct, setMfuPct] = useState<number>(41);

  const preset = presetForCompute(presetKey);
  const res = runComputeEstimate(preset, seqLen, numGpus, mfuPct);
  const effectivePerGpu = (H100_BF16_DENSE_TFLOPS * mfuPct) / 100;

  return (
    <div className="lab-cbc">
      <div className="lab-cbc__controls">
        <ToggleGroup
          aria-label="选择真实模型预设"
          options={COMPUTE_MODEL_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={preset.key}
          onChange={(key) => {
            const next = presetForCompute(key);
            setPresetKey(next.key);
            setSeqLen(next.defaultSeqLen);
            setNumGpus(next.defaultGpus);
            setMfuPct(next.defaultMfuPct);
          }}
        />
        <ToggleGroup
          aria-label="选择训练序列长度 S"
          options={SEQ_LEN_CHOICES.map((s) => ({ key: s.key, label: `序列 ${s.label}` }))}
          value={String(seqLen)}
          onChange={(key) => {
            const found = SEQ_LEN_CHOICES.find((s) => s.key === key);
            if (found !== undefined) setSeqLen(found.value);
          }}
        />
        <ToggleGroup
          aria-label="选择 H100 显卡数量"
          options={GPU_COUNT_CHOICES.map((g) => ({ key: g.key, label: g.label }))}
          value={String(numGpus)}
          onChange={(key) => {
            const found = GPU_COUNT_CHOICES.find((g) => g.key === key);
            if (found !== undefined) setNumGpus(found.value);
          }}
        />
        <Slider
          label="算力利用率 MFU"
          labelWidth="7.5em"
          min={25}
          max={60}
          step={1}
          value={mfuPct}
          valueText={`${mfuPct}%（${formatNumber(effectivePerGpu, 0)} TFLOP/s/卡）`}
          onChange={setMfuPct}
        />
      </div>

      <div className="lab-cbc__kpis" aria-live="polite">
        <div className="lab-cbc__kpi">
          <span className="lab-cbc__kpi-label">总浮点运算量</span>
          <b className="lab-cbc__kpi-val">{formatSciFlops(res.totalFlops)}</b>
        </div>
        <div className="lab-cbc__kpi">
          <span className="lab-cbc__kpi-label">预计连续训练时长</span>
          <b className="lab-cbc__kpi-val">{formatDays(res.wallClockDays)}</b>
        </div>
        <div className="lab-cbc__kpi">
          <span className="lab-cbc__kpi-label">累计 GPU 卡时</span>
          <b className="lab-cbc__kpi-val">{formatNumber(res.gpuHours / 1e6, 2)} 百万卡时</b>
        </div>
        <div className="lab-cbc__kpi">
          <span className="lab-cbc__kpi-label">注意力算力占比</span>
          <b className="lab-cbc__kpi-val">{formatPercent(res.attentionShare, 1)}</b>
        </div>
      </div>

      <div className="lab-cbc__bars">
        <ValueBars
          aria-label="矩阵投影算力 6ND 与长上下文注意力算力占比拆解"
          rowHeight={32}
          bars={[
            {
              key: 'proj',
              label: '矩阵投影 6ND',
              ratio: res.projectionFlops / res.totalFlops,
              valueText: `${formatSciFlops(res.projectionFlops)}（${formatPercent(1 - res.attentionShare, 1)}）`,
            },
            {
              key: 'attn',
              label: '注意力 12LSd·D',
              ratio: res.attentionFlops / res.totalFlops,
              valueText: `${formatSciFlops(res.attentionFlops)}（${formatPercent(res.attentionShare, 1)}）`,
            },
          ]}
        />
      </div>

      <p className="lab-cbc__readout" aria-live="polite">
        {preset.note} 当前按 <b>{numGpus.toLocaleString('en-US')} 张 H100</b>（单卡稠密 BF16 峰值{' '}
        {H100_BF16_DENSE_TFLOPS} TFLOP/s）、<b>{mfuPct}% MFU</b> 估算：在{' '}
        <b>{seqLen.toLocaleString('en-US')}</b> 序列长度下，注意力核占总算力的{' '}
        <b>{formatPercent(res.attentionShare, 1)}</b>
        （试着点“序列 128K”，看注意力如何反超线性层成为算力主角）。
      </p>
    </div>
  );
}

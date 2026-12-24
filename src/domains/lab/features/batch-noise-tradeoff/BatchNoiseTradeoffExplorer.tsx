import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  BATCH_CHOICES_M,
  batchFromIndex,
  buildTradeoffCurves,
  evaluateStageBatch,
  regimeLabel,
  stageByKey,
  TRAINING_STAGES,
} from './functions/batch-noise-tradeoff';
import './BatchNoiseTradeoffExplorer.css';

/** 5.7 临界批次大小（McCandlish 等，2018）时间—算力权衡与批次预热交互实验。 */
export function BatchNoiseTradeoffExplorer() {
  const [stageKey, setStageKey] = useState<string>('early');
  const [batchIdx, setBatchIdx] = useState<number>(2); // 默认 4M 词元

  const stage = stageByKey(stageKey);
  const batchM = batchFromIndex(batchIdx);
  const res = evaluateStageBatch(stage, batchM);
  const { computePts, stepPts } = buildTradeoffCurves(stage.bCritM);

  return (
    <div className="lab-bnt">
      <div className="lab-bnt__controls">
        <ToggleGroup
          aria-label="选择训练阶段（动态临界批次）"
          options={TRAINING_STAGES.map((s) => ({ key: s.key, label: s.label }))}
          value={stage.key}
          onChange={setStageKey}
        />
        <Slider
          label="全局批次 B"
          labelWidth="6.4em"
          min={0}
          max={BATCH_CHOICES_M.length - 1}
          step={1}
          value={batchIdx}
          valueText={`${batchM}M 词元`}
          onChange={setBatchIdx}
        />
      </div>

      <div className="lab-bnt__kpis" aria-live="polite">
        <div className="lab-bnt__kpi">
          <span className="lab-bnt__kpi-label">所需步数倍率 S / S_min</span>
          <b className="lab-bnt__kpi-val">{res.stepRatio.toFixed(2)}×</b>
        </div>
        <div className="lab-bnt__kpi">
          <span className="lab-bnt__kpi-label">总算力消耗 E / E_min</span>
          <b className="lab-bnt__kpi-val">{res.computeRatio.toFixed(2)}×</b>
        </div>
        <div className="lab-bnt__kpi">
          <span className="lab-bnt__kpi-label">数据效率（E_min / E）</span>
          <b className="lab-bnt__kpi-val">{(res.dataEfficiency * 100).toFixed(0)}%</b>
        </div>
        <div className="lab-bnt__kpi">
          <span className="lab-bnt__kpi-label">当前区间诊断</span>
          <b className="lab-bnt__kpi-val">{regimeLabel(res.regime)}</b>
        </div>
      </div>

      <LinePlot
        aria-label="不同全局批次大小下的总算力消耗倍率与所需更新步数倍率"
        height={230}
        marginLeft={48}
        x={{
          domain: [1, 32],
          ticks: [1, 4, 8, 16, 24, 32],
          format: (v) => `${v}M`,
          label: '全局批次大小 B（百万词元）',
        }}
        y={{
          domain: [1, 10],
          ticks: [1, 2, 5, 10],
          format: (v) => `${v}×`,
          label: '相对理论下限倍率',
        }}
        series={[
          {
            key: 'compute',
            variant: 'main',
            points: computePts,
            label: {
              text: '总算力 E/E_min',
              at: computePts[
                Math.min(computePts.length - 1, Math.round((stage.bCritM * 2.5 - 1) * 2))
              ] ?? {
                x: 20,
                y: 4,
              },
              placement: 'above',
            },
          },
          {
            key: 'steps',
            variant: 'reference',
            points: stepPts,
            label: {
              text: '步数 S/S_min',
              at: stepPts[stepPts.length - 8] ?? { x: 28, y: 1.5 },
              placement: 'above',
            },
          },
        ]}
        markers={[
          {
            key: 'current',
            point: { x: batchM, y: Math.min(10, res.computeRatio) },
            emphasis: 'strong',
            guides: true,
            label: `当前 B=${batchM}M（${res.computeRatio.toFixed(1)}× 算力）`,
            placement: ['above-right', 'above-left', 'below-right', 'below-left'],
          },
          {
            key: 'knee',
            point: { x: stage.bCritM, y: 2 },
            emphasis: 'muted',
            label: `拐点 B_crit=${stage.bCritM}M`,
            placement: ['below-right', 'above-right', 'below-left'],
          },
        ]}
      />

      <p className="lab-bnt__readout" aria-live="polite">
        {stage.llamaRef} 当前设为 <b>{batchM}M 词元</b>（临界批次的{' '}
        <b>{(batchM / stage.bCritM).toFixed(1)} 倍</b>）：两条曲线正好在{' '}
        <b>B = {stage.bCritM}M（2× 处）</b>交汇。向右超过拐点后，步数曲线几乎已经贴平
        1×，再扩批次只会把总算力白白推高到 <b>{res.computeRatio.toFixed(2)}×</b>。
      </p>
    </div>
  );
}

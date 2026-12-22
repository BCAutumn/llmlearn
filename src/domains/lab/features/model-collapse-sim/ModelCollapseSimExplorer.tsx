import { useMemo, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  COLLAPSE_BINS,
  isTailBin,
  TRUE_BIN_PROBS,
  TRUE_DIST_STATS,
  type CollapseRegime,
} from '../../shared/math/model-collapse';
import {
  buildCollapseComparison,
  COLLAPSE_REGIMES,
  isCollapseRegime,
  MAX_COLLAPSE_GEN,
} from './functions/model-collapse-sim';
import './ModelCollapseSimExplorer.css';

function DistributionBars({ sampleProbs, gen }: { sampleProbs: readonly number[]; gen: number }) {
  const maxP = Math.max(0.35, ...sampleProbs, ...TRUE_BIN_PROBS);
  const w = 560;
  const h = 186;
  const left = 24;
  const right = 20;
  const top = 32;
  const bottom = 30;
  const plotW = w - left - right;
  const plotH = h - top - bottom;
  const step = plotW / COLLAPSE_BINS.length;
  const barW = step * 0.66;

  return (
    <svg
      className="lab-mcs__hist"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`第 ${gen} 代单次代表轨迹的 11 分箱分布直方图，虚线轮廓为原始真实分布`}
    >
      <line className="lab-mcs__axis" x1={left} x2={w - right} y1={top + plotH} y2={top + plotH} />
      {COLLAPSE_BINS.map((bin, i) => {
        const x = left + i * step + (step - barW) / 2;
        const p = sampleProbs[i] ?? 0;
        const pTrue = TRUE_BIN_PROBS[i] ?? 0;
        const barH = (p / maxP) * plotH;
        const trueH = (pTrue / maxP) * plotH;
        const tail = isTailBin(i);
        return (
          <g key={bin}>
            {/* 真实分布虚线参考框 */}
            <rect
              className="lab-mcs__true-bar"
              x={Number(x.toFixed(2))}
              y={Number((top + plotH - trueH).toFixed(2))}
              width={Number(barW.toFixed(2))}
              height={Number(trueH.toFixed(2))}
              rx={2}
            />
            {/* 当前代实心柱 */}
            {barH > 0.5 && (
              <rect
                className={`lab-mcs__cur-bar${tail ? ' lab-mcs__cur-bar--tail' : ''}`}
                x={Number(x.toFixed(2))}
                y={Number((top + plotH - barH).toFixed(2))}
                width={Number(barW.toFixed(2))}
                height={Number(barH.toFixed(2))}
                rx={2}
              />
            )}
            <text
              className="lab-mcs__bin-label"
              x={Number((x + barW / 2).toFixed(2))}
              y={h - 9}
              textAnchor="middle"
            >
              {i === 0 || i === 5 || i === 10 ? formatNumber(bin, 1) : ''}
            </text>
          </g>
        );
      })}
      <text className="lab-mcs__legend" x={left} y={16}>
        实心：第 {gen} 代代表轨迹（两端高亮为尾部事件） · 虚线框：原始真实分布
      </text>
    </svg>
  );
}

/** 模型坍缩交互仿真：对比纯替代递归与保留真实数据累积下的方差衰减和长尾存活。 */
export function ModelCollapseSimExplorer() {
  const [regime, setRegime] = useState<CollapseRegime>('replace');
  const [gen, setGen] = useState(8);
  const [sampleSize, setSampleSize] = useState(30);

  const comparison = useMemo(() => buildCollapseComparison(sampleSize), [sampleSize]);
  const activeHistory = regime === 'replace' ? comparison.replace : comparison.accumulate;
  const otherHistory = regime === 'replace' ? comparison.accumulate : comparison.replace;
  const curr = activeHistory[gen] ?? activeHistory[0];
  const otherCurr = otherHistory[gen] ?? otherHistory[0];

  const activePoints = activeHistory.map((d) => ({ x: d.gen, y: d.avgVarianceRatio }));
  const otherPoints = otherHistory.map((d) => ({ x: d.gen, y: d.avgVarianceRatio }));

  return (
    <div className="lab-mcs">
      <div className="lab-mcs__controls">
        <ToggleGroup
          aria-label="选择合成数据迭代策略"
          options={COLLAPSE_REGIMES}
          value={regime}
          onChange={(key) => {
            if (isCollapseRegime(key)) setRegime(key);
          }}
        />
        <Slider
          label="迭代代数 g"
          labelWidth="6.8em"
          min={0}
          max={MAX_COLLAPSE_GEN}
          step={1}
          value={gen}
          valueText={`第 ${gen} 代`}
          onChange={setGen}
        />
        <Slider
          label="每代样本量 M"
          labelWidth="6.8em"
          min={20}
          max={80}
          step={10}
          value={sampleSize}
          valueText={`${sampleSize} 个`}
          onChange={setSampleSize}
        />
      </div>

      {curr !== undefined && otherCurr !== undefined && (
        <>
          <LinePlot
            aria-label="纯替代递归与保留真实数据累积下，200 次试验平均残余方差随代数的变化"
            height={215}
            marginLeft={46}
            x={{ domain: [0, MAX_COLLAPSE_GEN], ticks: [0, 3, 6, 9, 12, 15], label: '迭代代数 g' }}
            y={{
              domain: [0, 1.1],
              ticks: [0, 0.5, 1],
              format: (v) => formatPercent(v, 0),
              label: '残余方差占比（200 次均值）',
            }}
            series={[
              {
                key: 'other',
                points: otherPoints,
                variant: 'reference',
                label: {
                  text: regime === 'replace' ? '累积模式' : '纯替代',
                  at: otherPoints[13] ?? otherPoints[otherPoints.length - 1] ?? { x: 13, y: 0.5 },
                  placement: 'left',
                },
              },
              {
                key: 'active',
                points: activePoints,
                variant: 'main',
                label: {
                  text: regime === 'replace' ? '纯替代' : '累积模式',
                  at: activePoints[13] ??
                    activePoints[activePoints.length - 1] ?? { x: 13, y: 0.5 },
                  placement: 'left',
                },
              },
            ]}
            markers={[
              {
                key: 'other-m',
                point: { x: gen, y: otherCurr.avgVarianceRatio },
                emphasis: 'muted',
              },
              {
                key: 'active-m',
                point: { x: gen, y: curr.avgVarianceRatio },
                emphasis: 'strong',
                label: formatPercent(curr.avgVarianceRatio, 0),
                placement: ['above', 'below', 'left'],
                guides: true,
              },
            ]}
          />

          <div className="lab-mcs__hist-wrap">
            <DistributionBars sampleProbs={curr.sampleProbs} gen={gen} />
          </div>

          <p className="lab-mcs__readout" aria-live="polite">
            第 <b>{gen}</b> 代：200 次试验平均还剩原方差的{' '}
            <b>{formatPercent(curr.avgVarianceRatio, 0)}</b>、平均存活分箱{' '}
            <b>{formatNumber(curr.avgAliveBins, 1)} / 11</b>、仍有尾部事件存活的试验比例为{' '}
            <b>{formatPercent(curr.tailSurvivalRate, 0)}</b>（下方代表轨迹当前尾部占比{' '}
            {formatPercent(curr.sampleTailMass, 1)}，原始真实尾部占{' '}
            {formatPercent(TRUE_DIST_STATS.tailMass, 1)}）。
            {regime === 'replace'
              ? ' 纯替代递归下，只要某个小众长尾在某一代碰巧一次没抽中，下一代就再也不可能生成它——这种不可逆的棘轮效应让分布越传越窄、最终塌成少数尖峰。'
              : ' 只要把原始真实数据一直留在训练池里、让合成数据累积而不是覆盖，早期真实样本就起到了锚定作用，方差和尾部都能稳住，不会无止境塌缩。'}
          </p>
        </>
      )}
    </div>
  );
}

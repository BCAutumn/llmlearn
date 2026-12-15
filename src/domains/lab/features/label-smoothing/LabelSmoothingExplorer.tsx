import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { sampleFunction } from '../../../../design-system/viz/plot-scale';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { smoothedTarget } from '../../shared/math/cross-entropy';
import {
  ANSWER_WORD,
  bestConfidence,
  lowestLoss,
  PAPER_EPSILON,
  PAPER_VOCABULARY_SIZE,
  smoothedLoss,
  TOY_VOCABULARY_SIZE,
} from './functions/label-smoothing';
import './LabelSmoothingExplorer.css';

const X_MIN = 0.5;
const SAMPLES = 300;
// 两条曲线的名字都挂在 p = 55% 处，一个在线上方、一个在线下方，两条线贴在一起时也不会叠字
const LABEL_P = 0.55;
const percentTick = (v: number) => `${Math.round(v * 100)}%`;

/** 拖动 ε，看平滑后的答案长什么样，以及损失的最低点怎样从 100% 往回挪。 */
export function LabelSmoothingExplorer() {
  const [epsilon, setEpsilon] = useState(PAPER_EPSILON);
  const target = smoothedTarget(TOY_VOCABULARY_SIZE, 0, epsilon);
  const best = bestConfidence(epsilon);
  const lowest = lowestLoss(epsilon);
  const others = TOY_VOCABULARY_SIZE - 1;

  return (
    <div className="lab-ls">
      <Slider
        label="平滑的程度 ε"
        labelWidth="7em"
        min={0}
        max={0.3}
        step={0.01}
        value={epsilon}
        valueText={`ε = ${formatNumber(epsilon, 2)}`}
        onChange={setEpsilon}
      />

      <div className="lab-ls__body">
        <div className="lab-ls__panel">
          <p className="lab-ls__colhead">训练时用的答案</p>
          <ValueBars
            aria-label="平滑后的答案分布"
            bars={[
              {
                key: 'answer',
                label: `${ANSWER_WORD}（答案）`,
                ratio: target[0] ?? 0,
                valueText: formatPercent(target[0] ?? 0, 0),
              },
              {
                key: 'other',
                label: `其余 ${others} 个词，每个`,
                ratio: target[1] ?? 0,
                valueText: formatPercent(target[1] ?? 0, 0),
              },
            ]}
          />
        </div>
        <div className="lab-ls__panel">
          <LinePlot
            aria-label={`损失随模型给答案的概率变化的两条曲线。ε 为 ${formatNumber(epsilon, 2)} 时，给答案 ${formatPercent(best, 0)} 损失最低，为 ${formatNumber(lowest, 2)}`}
            x={{
              domain: [X_MIN, 1],
              ticks: [0.5, 0.6, 0.7, 0.8, 0.9, 1],
              format: percentTick,
              label: `模型给“${ANSWER_WORD}”的概率`,
            }}
            y={{ domain: [0, 1.5], ticks: [0, 0.5, 1, 1.5], label: '损失' }}
            series={[
              {
                key: 'plain',
                variant: 'reference',
                points: sampleFunction((p) => smoothedLoss(p, 0), X_MIN, 1, SAMPLES),
                label: {
                  text: '不平滑',
                  at: { x: LABEL_P, y: smoothedLoss(LABEL_P, 0) },
                  placement: 'below',
                },
              },
              {
                key: 'smoothed',
                points: sampleFunction((p) => smoothedLoss(p, epsilon), X_MIN, 1, SAMPLES),
                label: {
                  text: `ε = ${formatNumber(epsilon, 2)}`,
                  at: { x: LABEL_P, y: smoothedLoss(LABEL_P, epsilon) },
                  placement: 'above',
                },
              },
            ]}
            markers={[
              {
                key: 'best',
                point: { x: best, y: lowest },
                label: `最低：${formatPercent(best, 0)}`,
                placement: best > 0.85 ? 'above-left' : 'above',
                guides: true,
              },
            ]}
          />
        </div>
      </div>

      <p className="lab-ls__readout" aria-live="polite">
        {epsilon === 0
          ? `ε = 0 就是不平滑：答案是 100% 的“${ANSWER_WORD}”，模型越确定，损失越小，要把概率推到 100% 才是 0。`
          : `答案不再是 100% 的“${ANSWER_WORD}”，而是它 ${formatPercent(target[0] ?? 0, 0)}、其余每个词 ${formatPercent(target[1] ?? 0, 0)}。模型给“${ANSWER_WORD}” ${formatPercent(best, 0)} 时损失最低，为 ${formatNumber(lowest, 2)}；再往 100% 推，损失反而上升。论文的词表约 ${PAPER_VOCABULARY_SIZE} 个词元，ε/K 几乎是 0，最低点约在 ${formatPercent(bestConfidence(epsilon, PAPER_VOCABULARY_SIZE), 0)}。`}
      </p>
    </div>
  );
}

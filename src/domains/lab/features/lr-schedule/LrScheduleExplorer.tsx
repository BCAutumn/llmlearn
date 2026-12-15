import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import type { Point } from '../../../../design-system/viz/geometry';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  BASE_TRAINING_STEPS,
  learningRate,
  learningRateWithoutWarmup,
  PAPER_SCHEDULE,
  peakLearningRate,
} from './functions/lr-schedule';
import './LrScheduleExplorer.css';

type Span = 'early' | 'all';
const SPANS: readonly { key: Span; label: string; max: number }[] = [
  { key: 'early', label: '前 2 万步', max: 20_000 },
  { key: 'all', label: '全部 10 万步', max: BASE_TRAINING_STEPS },
];
const isSpan = (key: string): key is Span => SPANS.some((s) => s.key === key);

// 学习率都很小，图和读数统一以 10⁻⁴ 为单位
const UNIT = 1e-4;
const SAMPLES = 400;
// “不预热”那条虚线的名字挂在纵坐标 12 附近：那里虚线已经和实线分开，又还在画面里
const REFERENCE_LABEL_Y = 12;

/** 1 万以上写成“万”，刻度短一些。 */
const formatSteps = (n: number) =>
  n === 0 ? '0' : `${formatNumber(n / 10_000, n % 10_000 === 0 ? 0 : 1)}万`;

function sample(f: (step: number) => number, max: number, extra: number): Point[] {
  const steps = Array.from({ length: SAMPLES }, (_, i) => 1 + ((max - 1) * i) / (SAMPLES - 1));
  // 预热结束处是折点，单独补一个点，曲线的尖顶才不会被削平
  if (extra < max) steps.push(extra);
  return steps.sort((a, b) => a - b).map((s) => ({ x: s, y: f(s) / UNIT }));
}

/** 拖动预热步数，看论文的学习率怎样先线性升高、再按平方根反比下降。 */
export function LrScheduleExplorer() {
  const [warmup, setWarmup] = useState<number>(PAPER_SCHEDULE.warmup);
  const [span, setSpan] = useState<Span>('early');
  const [step, setStep] = useState<number>(PAPER_SCHEDULE.warmup);
  const max = SPANS.find((s) => s.key === span)?.max ?? BASE_TRAINING_STEPS;
  const shownStep = Math.min(step, max);
  const rate = learningRate(shownStep, PAPER_SCHEDULE.dModel, warmup);
  const peak = peakLearningRate(PAPER_SCHEDULE.dModel, warmup);
  const withoutWarmup = learningRateWithoutWarmup(shownStep);
  const labelStep = (PAPER_SCHEDULE.dModel ** -0.5 / (REFERENCE_LABEL_Y * UNIT)) ** 2;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => r * max);

  return (
    <div className="lab-lr">
      <div className="lab-lr__controls">
        <Slider
          label="预热步数"
          labelWidth="5em"
          min={1000}
          max={16000}
          step={1000}
          value={warmup}
          valueText={`${warmup} 步`}
          onChange={setWarmup}
        />
        <Slider
          label="看第几步"
          labelWidth="5em"
          min={500}
          max={max}
          step={500}
          value={shownStep}
          valueText={`第 ${shownStep} 步`}
          onChange={setStep}
        />
        <ToggleGroup
          aria-label="横轴范围"
          options={SPANS}
          value={span}
          onChange={(key) => isSpan(key) && setSpan(key)}
        />
      </div>

      <LinePlot
        aria-label={`学习率随训练步数变化的曲线。预热 ${warmup} 步，峰值 ${formatNumber(peak / UNIT, 2)} 乘以 10 的负 4 次方；第 ${shownStep} 步的学习率 ${formatNumber(rate / UNIT, 2)} 乘以 10 的负 4 次方`}
        x={{ domain: [0, max], ticks, format: formatSteps, label: '训练步数' }}
        y={{ domain: [0, 15], ticks: [0, 5, 10, 15], label: '学习率（× 10⁻⁴）' }}
        series={[
          {
            key: 'no-warmup',
            variant: 'reference',
            points: sample((s) => learningRateWithoutWarmup(s), max, max),
            label: {
              text: '不预热',
              at: { x: labelStep, y: REFERENCE_LABEL_Y },
              placement: 'right',
            },
          },
          {
            key: 'paper',
            points: sample((s) => learningRate(s, PAPER_SCHEDULE.dModel, warmup), max, warmup),
            label: {
              text: '论文的公式',
              at: {
                x: max * 0.6,
                y: learningRate(max * 0.6, PAPER_SCHEDULE.dModel, warmup) / UNIT,
              },
              placement: 'above',
            },
          },
        ]}
        markers={[
          {
            key: 'now',
            point: { x: shownStep, y: rate / UNIT },
            label: formatNumber(rate / UNIT, 2),
            placement: shownStep > max * 0.8 ? 'above-left' : 'above-right',
            guides: true,
          },
        ]}
      />

      <p className="lab-lr__readout" aria-live="polite">
        第 {shownStep} 步，学习率 <b>{formatNumber(rate / UNIT, 2)} × 10⁻⁴</b>。
        {shownStep < warmup
          ? `还在预热：学习率随步数线性增加，到第 ${warmup} 步升到峰值 ${formatNumber(peak / UNIT, 2)} × 10⁻⁴。不预热的话，这一步是 ${formatNumber(withoutWarmup / UNIT, 1)} × 10⁻⁴。`
          : `预热已经结束，峰值是第 ${warmup} 步的 ${formatNumber(peak / UNIT, 2)} × 10⁻⁴。之后按步数的平方根成反比下降：步数变成 4 倍，学习率减半。`}
      </p>
    </div>
  );
}

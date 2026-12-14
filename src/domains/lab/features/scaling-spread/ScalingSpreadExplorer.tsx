import { useMemo, useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { standardDeviation } from '../../shared/math/random';
import { softmax } from '../../shared/math/softmax';
import {
  BIN_WIDTH,
  DK_OPTIONS,
  HIST_RANGE,
  INITIAL_SEED,
  KEY_COUNT,
  PAPER_DK,
  SAMPLE_COUNT,
  TRIAL_COUNT,
} from './definitions/sampling';
import {
  averageTopWeight,
  histogram,
  sampleDotProducts,
  sampleOneQuery,
} from './functions/sampling';
import './ScalingSpreadExplorer.css';

type Mode = 'raw' | 'scaled';
const MODE_OPTIONS: readonly { key: Mode; label: string }[] = [
  { key: 'raw', label: '不缩放' },
  { key: 'scaled', label: '除以 √dₖ' },
];
const isMode = (key: string): key is Mode => MODE_OPTIONS.some((o) => o.key === key);

// 直方图的画布坐标（viewBox 单位）
const W = 480;
const H = 180;
const PLOT_TOP = 10;
const PLOT_BOTTOM = 150;
const TICKS = [-40, -20, 0, 20, 40];
const toX = (value: number) => ((value + HIST_RANGE) / (2 * HIST_RANGE)) * W;

/** 抽样点积的直方图。横轴固定，纵轴按最高的柱子自动伸缩：要比的是宽窄。 */
function SpreadHistogram({
  counts,
  sigma,
  label,
}: {
  counts: number[];
  sigma: number;
  label: string;
}) {
  const peak = Math.max(1, ...counts);
  const barWidth = (BIN_WIDTH / (2 * HIST_RANGE)) * W;
  const sigmaText = formatNumber(sigma, sigma < 10 ? 2 : 1);
  return (
    <svg className="lab-spread__hist" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {counts.map((count, i) =>
        count === 0 ? null : (
          <rect
            key={i}
            className="lab-spread__bar"
            x={i * barWidth + 0.5}
            width={Math.max(barWidth - 1, 1)}
            y={PLOT_BOTTOM - (count / peak) * (PLOT_BOTTOM - PLOT_TOP)}
            height={(count / peak) * (PLOT_BOTTOM - PLOT_TOP)}
          />
        ),
      )}
      <line className="lab-spread__axis" x1={0} x2={W} y1={PLOT_BOTTOM} y2={PLOT_BOTTOM} />
      {TICKS.map((tick) => (
        <g key={tick}>
          <line
            className="lab-spread__axis"
            x1={toX(tick)}
            x2={toX(tick)}
            y1={PLOT_BOTTOM}
            y2={PLOT_BOTTOM + 5}
          />
          <text className="lab-spread__tick" x={toX(tick)} y={PLOT_BOTTOM + 20}>
            {tick < 0 ? `−${-tick}` : tick}
          </text>
        </g>
      ))}
      {/* 理论标准差的位置。dₖ 较大时分布接近钟形，约三分之二的点积落在两条虚线之间 */}
      {[-sigma, sigma].map((s) =>
        Math.abs(s) > HIST_RANGE ? null : (
          <line
            key={s}
            className="lab-spread__sigma"
            x1={toX(s)}
            x2={toX(s)}
            y1={PLOT_TOP}
            y2={PLOT_BOTTOM}
          />
        ),
      )}
      {sigma <= HIST_RANGE && (
        <text
          className="lab-spread__sigma-label"
          x={Math.min(toX(sigma) + 4, W - 4)}
          y={PLOT_TOP + 12}
        >
          ±{sigmaText}
        </text>
      )}
    </svg>
  );
}

/**
 * 随机抽很多对 q、k 算点积：dₖ 越大，点积散得越开，softmax 越接近只选一个；
 * 除以 √dₖ 之后，散开的程度不再随维度变化。
 */
export function ScalingSpreadExplorer() {
  const [dkIndex, setDkIndex] = useState<number>(DK_OPTIONS.indexOf(PAPER_DK));
  const [mode, setMode] = useState<Mode>('raw');
  const [seed, setSeed] = useState(INITIAL_SEED);
  const dk = DK_OPTIONS[dkIndex] ?? PAPER_DK;
  const scaled = mode === 'scaled';

  // dₖ = 512 时要生成两百多万个随机数，拖动别的控件时不该重算
  const samples = useMemo(
    () => sampleDotProducts(dk, SAMPLE_COUNT, seed, scaled),
    [dk, seed, scaled],
  );
  const average = useMemo(
    () => averageTopWeight(dk, KEY_COUNT, TRIAL_COUNT, seed, scaled),
    [dk, seed, scaled],
  );
  const weights = softmax(sampleOneQuery(dk, KEY_COUNT, seed, scaled));
  const { counts, outside } = histogram(samples, HIST_RANGE, BIN_WIDTH);
  const measured = standardDeviation(samples);
  const theory = scaled ? 1 : Math.sqrt(dk);
  const top = Math.max(...weights);

  const theoryText = scaled ? '1' : `√${dk} ≈ ${formatNumber(theory, theory < 10 ? 2 : 1)}`;

  return (
    <div className="lab-spread">
      <div className="lab-spread__controls">
        <Slider
          label="维度 dₖ"
          labelWidth="4.5em"
          min={0}
          max={DK_OPTIONS.length - 1}
          step={1}
          value={dkIndex}
          valueText={`dₖ = ${dk}`}
          onChange={setDkIndex}
        />
        <div className="lab-spread__row">
          <ToggleGroup
            aria-label="点积要不要缩放"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(key) => isMode(key) && setMode(key)}
          />
          <Button variant="quiet" onClick={() => setSeed((s) => s + 1)}>
            重新抽样
          </Button>
        </div>
      </div>

      <div className="lab-spread__cols">
        <figure className="lab-spread__panel">
          <figcaption className="lab-spread__colhead">
            {SAMPLE_COUNT} 个随机点积 q·k{scaled ? ' ÷ √dₖ' : ''} 的分布
          </figcaption>
          <SpreadHistogram
            counts={counts}
            sigma={theory}
            label={`${SAMPLE_COUNT} 个点积的直方图，实测标准差 ${formatNumber(measured, 2)}`}
          />
          <p className="lab-spread__note">
            实测标准差 {formatNumber(measured, 2)}，理论值 {theoryText}
            {outside > 0 ? `；另有 ${outside} 个超出 ±${HIST_RANGE}，没画出来` : ''}
          </p>
        </figure>
        <figure className="lab-spread__panel">
          <figcaption className="lab-spread__colhead">
            一个随机查询对 {KEY_COUNT} 个随机键的 softmax 权重
          </figcaption>
          <ValueBars
            aria-label={`一个查询分给 ${KEY_COUNT} 个键的权重`}
            rowHeight={24}
            bars={weights.map((w, i) => ({
              key: String(i),
              label: `键 ${i + 1}`,
              ratio: w,
              valueText: formatPercent(w),
            }))}
          />
        </figure>
      </div>

      <p className="lab-spread__readout" aria-live="polite">
        dₖ = {dk}，{scaled ? '除以 √dₖ' : '不缩放'}：这个查询最大的权重是 {formatPercent(top)}。换{' '}
        {TRIAL_COUNT} 个随机查询求平均，最大权重平均占 {formatPercent(average)}（{KEY_COUNT}{' '}
        个键平分的话是 {formatPercent(1 / KEY_COUNT)}）。
      </p>
    </div>
  );
}

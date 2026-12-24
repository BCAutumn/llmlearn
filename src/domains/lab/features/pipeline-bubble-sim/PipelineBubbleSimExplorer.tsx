import { useId, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { type PipelineMode } from '../../shared/math/pretraining';
import { analyzePipeline, isPipelineMode, PIPELINE_MODES } from './functions/pipeline-bubble-sim';
import './PipelineBubbleSimExplorer.css';

const SVG_WIDTH = 660;
const LEFT_PAD = 54;
const RIGHT_PAD = 12;
const TOP_PAD = 14;
const ROW_H = 30;
const ROW_GAP = 8;
const BOTTOM_PAD = 24;

/** 5.5 流水线并行甘特图实验：直观对比朴素串行、GPipe、1F1B 与交错 1F1B 的气泡占比与激活峰值。 */
export function PipelineBubbleSimExplorer() {
  const [mode, setMode] = useState<PipelineMode>('gpipe');
  const [stages, setStages] = useState<number>(4);
  const [microBatches, setMicroBatches] = useState<number>(8);
  const patternId = useId();

  const { schedule, utilizationPct, bubblePct, note } = analyzePipeline(stages, microBatches, mode);
  const plotW = SVG_WIDTH - LEFT_PAD - RIGHT_PAD;
  const svgH = TOP_PAD + schedule.stages * ROW_H + (schedule.stages - 1) * ROW_GAP + BOTTOM_PAD;
  const unitW = plotW / Math.max(1, schedule.makespan);

  const axisTicks = [0, Math.round(schedule.makespan / 2), schedule.makespan];

  return (
    <div className="lab-pipe">
      <div className="lab-pipe__controls">
        <ToggleGroup
          aria-label="选择流水线并行调度策略"
          options={PIPELINE_MODES}
          value={mode}
          onChange={(key) => {
            if (isPipelineMode(key)) setMode(key);
          }}
        />
        <div className="lab-pipe__sliders">
          <Slider
            label="流水线阶段 p"
            labelWidth="6.8em"
            min={2}
            max={6}
            step={1}
            value={stages}
            valueText={`${stages} 张 GPU`}
            onChange={setStages}
          />
          {mode !== 'naive' && (
            <Slider
              label="微批数量 m"
              labelWidth="6.8em"
              min={2}
              max={12}
              step={1}
              value={microBatches}
              valueText={`${microBatches} 个微批`}
              onChange={setMicroBatches}
            />
          )}
        </div>
      </div>

      <div className="lab-pipe__kpis" aria-live="polite">
        <div className="lab-pipe__kpi">
          <span className="lab-pipe__kpi-label">流水线气泡率（空闲）</span>
          <b className="lab-pipe__kpi-val">{bubblePct.toFixed(1)}%</b>
        </div>
        <div className="lab-pipe__kpi">
          <span className="lab-pipe__kpi-label">有效计算时间占比</span>
          <b className="lab-pipe__kpi-val">{utilizationPct.toFixed(1)}%</b>
        </div>
        <div className="lab-pipe__kpi">
          <span className="lab-pipe__kpi-label">GPU 0 峰值暂存激活</span>
          <b className="lab-pipe__kpi-val">
            {Number.isInteger(schedule.peakStoredMicroBatches)
              ? `${schedule.peakStoredMicroBatches} 个微批`
              : `${schedule.peakStoredMicroBatches.toFixed(1)} 个等效微批`}
          </b>
        </div>
        <div className="lab-pipe__kpi">
          <span className="lab-pipe__kpi-label">单步物理总耗时（以单阶段前向 t_f 计）</span>
          <b className="lab-pipe__kpi-val">
            {Number.isInteger(schedule.makespanPhysicalTf)
              ? `${schedule.makespanPhysicalTf} t_f`
              : `${schedule.makespanPhysicalTf.toFixed(1)} t_f`}
          </b>
        </div>
      </div>

      <div className="lab-pipe__chart-wrap">
        <svg
          className="lab-pipe__svg"
          viewBox={`0 0 ${SVG_WIDTH} ${svgH}`}
          role="img"
          aria-label={`${PIPELINE_MODES.find((x) => x.key === mode)?.label ?? mode}：${schedule.stages} 阶段流水线甘特图，气泡率 ${bubblePct.toFixed(1)}%`}
        >
          <defs>
            <pattern
              id={patternId}
              width="7"
              height="7"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-rule)" strokeWidth="1.5" />
            </pattern>
          </defs>

          {Array.from({ length: schedule.stages }, (_, g) => {
            const y = TOP_PAD + g * (ROW_H + ROW_GAP);
            return (
              <g key={`row-${g}`}>
                <text
                  x={LEFT_PAD - 8}
                  y={y + ROW_H / 2 + 4}
                  textAnchor="end"
                  className="lab-pipe__row-label"
                >
                  GPU {g}
                </text>
                <rect
                  x={LEFT_PAD}
                  y={y}
                  width={plotW}
                  height={ROW_H}
                  rx={3}
                  fill={`url(#${patternId})`}
                  stroke="var(--color-rule)"
                  strokeWidth={1}
                />
              </g>
            );
          })}

          {schedule.blocks.map((blk) => {
            const y = TOP_PAD + blk.gpu * (ROW_H + ROW_GAP) + 2;
            const x = LEFT_PAD + blk.start * unitW + 0.6;
            const w = Math.max(1.5, (blk.end - blk.start) * unitW - 1.2);
            const h = ROW_H - 4;
            const isF = blk.type === 'F';
            const colorVar = isF ? 'var(--ink-q)' : 'var(--ink-v)';
            const fillOpacity = blk.chunk === 1 ? 0.3 : 0.16;
            const fullTag = `${blk.type}${blk.microBatch + 1}${blk.chunk === 1 ? '′' : ''}`;
            const label = w >= 22 ? fullTag : w >= 11 ? blk.type : '';

            return (
              <g key={`${blk.gpu}-${blk.type}-${blk.microBatch}-${blk.chunk}`}>
                <title>
                  GPU {blk.gpu} · {isF ? '前向' : '反向'} 微批 {blk.microBatch + 1}
                  {schedule.virtualChunks > 1 ? `（第 ${blk.chunk + 1} 虚拟段）` : ''}：时间{' '}
                  {blk.start}–{blk.end}
                </title>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={2.5}
                  fill={colorVar}
                  fillOpacity={fillOpacity}
                  stroke={colorVar}
                  strokeWidth={blk.chunk === 1 ? 1.5 : 1}
                  strokeDasharray={blk.chunk === 1 ? '3 1.5' : undefined}
                />
                {label && (
                  <text
                    x={x + w / 2}
                    y={y + h / 2 + 3.5}
                    textAnchor="middle"
                    className="lab-pipe__block-text"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}

          {axisTicks.map((tick) => {
            const tx = LEFT_PAD + tick * unitW;
            const physVal = tick / schedule.virtualChunks;
            const physLabel = Number.isInteger(physVal) ? `${physVal}` : physVal.toFixed(1);
            const anchor = tick === 0 ? 'start' : tick === schedule.makespan ? 'end' : 'middle';
            return (
              <text
                key={`tick-${tick}`}
                x={tx}
                y={svgH - 6}
                textAnchor={anchor}
                className="lab-pipe__axis-label"
              >
                {tick === 0
                  ? 't = 0'
                  : tick === schedule.makespan
                    ? `t = ${physLabel} t_f（更新权重）`
                    : `t = ${physLabel} t_f`}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="lab-pipe__legend">
        <span className="lab-pipe__legend-item">
          <span className="lab-pipe__swatch lab-pipe__swatch--f" aria-hidden="true" />F = 前向（
          {schedule.virtualChunks === 1 ? '1 t_f' : '每虚拟段 0.5 t_f'}）
        </span>
        <span className="lab-pipe__legend-item">
          <span className="lab-pipe__swatch lab-pipe__swatch--b" aria-hidden="true" />B = 反向（
          {schedule.virtualChunks === 1 ? '2 t_f' : '每虚拟段 1.0 t_f'}，算力为前向 2 倍）
        </span>
        <span className="lab-pipe__legend-item">
          <span className="lab-pipe__swatch lab-pipe__swatch--bubble" aria-hidden="true" />
          斜线空白 = 流水线气泡（GPU 空转等待）
        </span>
      </div>

      <p className="lab-pipe__readout" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

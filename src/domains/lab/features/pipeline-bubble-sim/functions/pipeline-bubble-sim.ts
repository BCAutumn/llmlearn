import {
  simulatePipelineSchedule,
  type PipelineMode,
  type PipelineScheduleResult,
} from '../../../shared/math/pretraining';

export const PIPELINE_MODES = [
  { key: 'naive', label: '1. 朴素串行（无微批）' },
  { key: 'gpipe', label: '2. GPipe（先全前向）' },
  { key: '1f1b', label: '3. 1F1B（一前一后）' },
  { key: 'interleaved', label: '4. 交错 1F1B（v=2）' },
] as const;

export function isPipelineMode(key: string): key is PipelineMode {
  return key === 'naive' || key === 'gpipe' || key === '1f1b' || key === 'interleaved';
}

export interface PipelineAnalysis {
  readonly schedule: PipelineScheduleResult;
  readonly utilizationPct: number;
  readonly bubblePct: number;
  readonly note: string;
}

export function analyzePipeline(
  stages: number,
  microBatches: number,
  mode: PipelineMode,
): PipelineAnalysis {
  const schedule = simulatePipelineSchedule(stages, microBatches, mode);
  const bubblePct = schedule.bubbleFraction * 100;
  const utilizationPct = (1 - schedule.bubbleFraction) * 100;

  let note: string;
  if (mode === 'naive') {
    note = `不切分微批时，任意时刻只有 1 张 GPU 在干活，其余 ${schedule.stages - 1} 张卡全部干等，气泡率高达 ${bubblePct.toFixed(1)}%。`;
  } else if (mode === 'gpipe') {
    note = `把批次切成 ${schedule.microBatches} 个微批后气泡率降至 ${bubblePct.toFixed(1)}%，但因为要等所有前向跑完才开始反向，GPU 0 峰值必须同时压住全部 ${schedule.peakStoredMicroBatches.toFixed(0)} 个微批的前向激活。`;
  } else if (mode === '1f1b') {
    note = `1F1B 尽早插空执行反向传播：气泡率保持同样低（${bubblePct.toFixed(1)}%），但 GPU 0 峰值暂存微批数从 ${schedule.microBatches} 锐减到 ${schedule.peakStoredMicroBatches.toFixed(0)}（不再随 m 增长）。`;
  } else {
    const multipleNote =
      schedule.microBatches % schedule.stages === 0
        ? `（当前 m=${schedule.microBatches} 是 p=${schedule.stages} 的整数倍，气泡率精确贴合闭式公式 ${(schedule.formulaBubbleFraction * 100).toFixed(1)}%）`
        : `（当 m 为 p 的整数倍时气泡最规整；当前闭式参考约 ${(schedule.formulaBubbleFraction * 100).toFixed(1)}%）`;
    note = `每张卡切分持有 2 段非连续层（虚拟阶段 v=2），单段耗时减半，气泡率进一步压低至 ${bubblePct.toFixed(1)}%${multipleNote}，代价是相邻阶段间的点对点通信频率翻倍。`;
  }

  return { schedule, utilizationPct, bubblePct, note };
}

import {
  evaluateBatchNoiseTradeoff,
  type BatchNoiseTradeoffResult,
} from '../../../shared/math/pretraining';

export interface TrainingStageNoise {
  readonly key: string;
  readonly label: string;
  /** 该阶段示意临界批次大小 B_crit（百万词元 M，用于演示随训练推进而增大的趋势）。 */
  readonly bCritM: number;
  readonly llamaRef: string;
}

export const TRAINING_STAGES = [
  {
    key: 'early',
    label: '1. 训练初期（B_crit = 2M）',
    bCritM: 2,
    llamaRef:
      '初期梯度信号强、B_crit 很小：Llama 3 405B 开局只敢用 4M 小批次，避免开局剧烈浪费与不稳。',
  },
  {
    key: 'mid',
    label: '2. 训练中段（B_crit = 8M）',
    bCritM: 8,
    llamaRef:
      '损失走低后梯度噪声相对上升，B_crit 随之扩大：Llama 3 405B 在中段把批次翻倍到 8M 词元。',
  },
  {
    key: 'late',
    label: '3. 训练后期（B_crit = 16M）',
    bCritM: 16,
    llamaRef:
      '后期平均梯度很小、样本分歧占主导，B_crit 达到高点：Llama 3 405B 在 2.87T 词元后扩到 16M 词元。',
  },
] as const satisfies readonly TrainingStageNoise[];

export const BATCH_CHOICES_M = [1, 2, 4, 8, 12, 16, 24, 32] as const;

export function stageByKey(key: string): TrainingStageNoise {
  return TRAINING_STAGES.find((s) => s.key === key) ?? TRAINING_STAGES[0];
}

export function batchFromIndex(index: number): number {
  const clamped = Math.max(0, Math.min(BATCH_CHOICES_M.length - 1, Math.round(index)));
  return BATCH_CHOICES_M[clamped] ?? 4;
}

export function evaluateStageBatch(
  stage: TrainingStageNoise,
  batchSizeM: number,
): BatchNoiseTradeoffResult {
  return evaluateBatchNoiseTradeoff(batchSizeM, stage.bCritM);
}

export function buildTradeoffCurves(bCritM: number) {
  const computePts: { x: number; y: number }[] = [];
  const stepPts: { x: number; y: number }[] = [];
  for (let b = 1; b <= 32; b += 0.5) {
    const res = evaluateBatchNoiseTradeoff(b, bCritM);
    // 纵轴封顶 10× 以保持拐点区域清晰可读
    computePts.push({ x: b, y: Math.min(10, res.computeRatio) });
    stepPts.push({ x: b, y: Math.min(10, res.stepRatio) });
  }
  return { computePts, stepPts };
}

export function regimeLabel(regime: BatchNoiseTradeoffResult['regime']): string {
  if (regime === 'noise') return '噪声主导区（加大批次高效提速）';
  if (regime === 'knee') return '临界拐点甜点区（时间与算力均衡）';
  return '曲率主导区（批次过大、算力浪费明显）';
}

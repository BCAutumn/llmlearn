import {
  computeMoeModelStats,
  moeModelByKey,
  REAL_MOE_MODELS,
  type MoeModelStats,
} from '../../../shared/math/moe';

export const MOE_ANATOMY_OPTIONS = REAL_MOE_MODELS.map((m) => ({
  key: m.key,
  label: m.shortName,
}));

export function formatParamsB(b: number): string {
  if (b >= 1000) return `${(b / 1000).toFixed(2)}T`;
  if (b >= 100) return `${b.toFixed(1)}B`;
  return `${b.toFixed(2)}B`;
}

export function formatGiBOrTiB(gib: number): string {
  if (gib >= 1024) return `${(gib / 1024).toFixed(2)} TiB`;
  return `${gib.toFixed(1)} GiB`;
}

export interface AnatomyRow {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly formatted: string;
  readonly tone: 'accent' | 'neutral' | 'muted';
}

export interface MoeAnatomyView {
  readonly stats: MoeModelStats;
  readonly breakdownRows: readonly AnatomyRow[];
  readonly comparisonRows: readonly AnatomyRow[];
  readonly computeSavingsFactor: number;
}

/** 构造 6.1 真实 MoE 模型总参数 vs 激活参数与等效稠密模型对照视图。 */
export function buildMoeAnatomyView(modelKey: string): MoeAnatomyView {
  const stats = computeMoeModelStats(moeModelByKey(modelKey));
  const computeSavingsFactor = stats.totalParamsB / stats.activeParamsB;

  const breakdownRows: AnatomyRow[] = stats.isExactConfig
    ? [
        {
          key: 'routed-total',
          label: `全部路由专家（${stats.routedExperts} 个/层）`,
          value: stats.routedFfnTotalB,
          formatted: `${formatParamsB(stats.routedFfnTotalB)}（总）`,
          tone: 'muted',
        },
        {
          key: 'routed-active',
          label: `单步激活路由专家（Top-${stats.activeRouted}）`,
          value: stats.routedFfnActiveB,
          formatted: `${formatParamsB(stats.routedFfnActiveB)}（活）`,
          tone: 'accent',
        },
        {
          key: 'shared-dense',
          label:
            stats.sharedExperts > 0 || stats.denseLayers > 0
              ? `常驻稠密与共享专家（${stats.denseLayers} 稠密层 + ${stats.sharedExperts} 共享）`
              : '常驻稠密 / 共享专家',
          value: stats.denseAndSharedFfnB,
          formatted: `${formatParamsB(stats.denseAndSharedFfnB)}（全活）`,
          tone: 'neutral',
        },
        {
          key: 'attn',
          label: '全部层注意力与归一化',
          value: stats.attnParamsB,
          formatted: `${formatParamsB(stats.attnParamsB)}（全活）`,
          tone: 'neutral',
        },
        {
          key: 'vocab',
          label: '词表嵌入与输出投影',
          value: stats.vocabParamsB,
          formatted: `${formatParamsB(stats.vocabParamsB)}（全活）`,
          tone: 'neutral',
        },
      ]
    : [
        {
          key: 'routed-total',
          label: `全部路由专家（${stats.routedExperts} 个/层）`,
          value: stats.routedFfnTotalB,
          formatted: `${formatParamsB(stats.routedFfnTotalB)}（总）`,
          tone: 'muted',
        },
        {
          key: 'routed-active',
          label: `单步激活路由专家（Top-${stats.activeRouted}）`,
          value: stats.routedFfnActiveB,
          formatted: `${formatParamsB(stats.routedFfnActiveB)}（活）`,
          tone: 'accent',
        },
        {
          key: 'non-routed',
          label: '常驻激活底座（4 稠密层 + 1 共享 + 注意力等，按 66B 激活闭合）',
          value: stats.denseAndSharedFfnB,
          formatted: `${formatParamsB(stats.denseAndSharedFfnB)}（常驻）`,
          tone: 'neutral',
        },
      ];

  const comparisonRows: AnatomyRow[] = [
    {
      key: 'total',
      label: '模型总参数（决定容量与显存）',
      value: stats.totalParamsB,
      formatted: `${formatParamsB(stats.totalParamsB)}（BF16 ${formatGiBOrTiB(stats.bf16TotalGiB)}）`,
      tone: 'muted',
    },
    {
      key: 'active',
      label: '单词元激活参数（决定 6ND 算力）',
      value: stats.activeParamsB,
      formatted: `${formatParamsB(stats.activeParamsB)}（占 ${(stats.activeRatio * 100).toFixed(1)}%）`,
      tone: 'accent',
    },
  ];

  return { stats, breakdownRows, comparisonRows, computeSavingsFactor };
}

/**
 * KV 缓存显存计算（基于 Llama 3 官方表 3 与配置文件参数，BF16 每数占 2 字节）。
 *
 * 每词元的 KV 缓存字节数 = 2（K 和 V）× 层数 × KV 头数 × 单头维度 × 精度字节数。
 * 权重和缓存统一按 1 GiB = 1024³ 字节换算，避免 GB 与 GiB 混用。
 */
import { formatNumber } from '../../../../../design-system/viz/format';

export type LlamaModelKey = 'llama3-8b' | 'llama3-70b' | 'llama3-405b';

export interface KvModelSpec {
  readonly key: LlamaModelKey;
  readonly label: string;
  readonly layers: number;
  readonly dModel: number;
  readonly queryHeads: number;
  readonly kvHeads: number;
  readonly headDim: number;
  /** 模型精确参数总数（含词表、注意力、SwiGLU 前馈、RMSNorm，无偏置、词表不共享） */
  readonly totalParams: number;
}

export const KV_MODELS = [
  {
    key: 'llama3-8b',
    label: 'Llama 3 8B',
    layers: 32,
    dModel: 4096,
    queryHeads: 32,
    kvHeads: 8,
    headDim: 128,
    totalParams: 8_030_261_248,
  },
  {
    key: 'llama3-70b',
    label: 'Llama 3 70B',
    layers: 80,
    dModel: 8192,
    queryHeads: 64,
    kvHeads: 8,
    headDim: 128,
    totalParams: 70_553_706_496,
  },
  {
    key: 'llama3-405b',
    label: 'Llama 3 405B',
    layers: 126,
    dModel: 16384,
    queryHeads: 128,
    kvHeads: 8,
    headDim: 128,
    totalParams: 405_853_388_800,
  },
] as const satisfies readonly KvModelSpec[];

export const isKvModel = (key: string): key is LlamaModelKey =>
  KV_MODELS.some((m) => m.key === key);

/** 上下文长度按 2 的幂取档：2K (2048) 到 128K (131072)。 */
export const CONTEXT_EXPONENTS = [11, 12, 13, 14, 15, 16, 17] as const;
export const MIN_CTX_EXP = 11;
export const MAX_CTX_EXP = 17;
export const MIN_BATCH = 1;
export const MAX_BATCH = 16;

const BYTES_PER_BF16 = 2;
const KIB = 1024;
const GIB = 1024 ** 3;

export function contextTokens(exp: number): number {
  return 2 ** exp;
}

export function formatContextLabel(exp: number): string {
  return `${2 ** (exp - 10)}K`;
}

export interface KvCacheBreakdown {
  /** GQA 下单个词元的 KV 缓存（KiB） */
  readonly gqaKiBPerToken: number;
  /** 若改回 MHA，单个词元的 KV 缓存（KiB） */
  readonly mhaKiBPerToken: number;
  /** 模型权重本身在 BF16 下占的显存（GiB） */
  readonly weightsGiB: number;
  /** 当前上下文与并发数下，GQA 的 KV 缓存总显存（GiB） */
  readonly gqaGiB: number;
  /** 同等条件下，若用 MHA 的 KV 缓存总显存（GiB） */
  readonly mhaGiB: number;
  /** GQA 相对 MHA 的压缩倍数 */
  readonly compressionFactor: number;
}

export function computeKvCache(
  model: KvModelSpec,
  ctxExp: number,
  batchSize: number,
): KvCacheBreakdown {
  const tokens = contextTokens(ctxExp);
  const gqaBytesPerToken = 2 * model.layers * model.kvHeads * model.headDim * BYTES_PER_BF16;
  const mhaBytesPerToken = 2 * model.layers * model.queryHeads * model.headDim * BYTES_PER_BF16;
  return {
    gqaKiBPerToken: gqaBytesPerToken / KIB,
    mhaKiBPerToken: mhaBytesPerToken / KIB,
    weightsGiB: (model.totalParams * BYTES_PER_BF16) / GIB,
    gqaGiB: (gqaBytesPerToken * tokens * batchSize) / GIB,
    mhaGiB: (mhaBytesPerToken * tokens * batchSize) / GIB,
    compressionFactor: model.queryHeads / model.kvHeads,
  };
}

export function formatGiB(gib: number): string {
  if (gib >= 100) return `${formatNumber(gib, 0)} GiB`;
  if (gib >= 10) return `${formatNumber(gib, 1)} GiB`;
  return `${formatNumber(gib, 2)} GiB`;
}

export function describeKvCache(
  model: KvModelSpec,
  ctxExp: number,
  batchSize: number,
  res: KvCacheBreakdown,
): string {
  const ctxLabel = formatContextLabel(ctxExp);
  const batchPart = batchSize === 1 ? '单条对话' : `${batchSize} 条并发对话`;
  const compareWeight =
    res.gqaGiB >= res.weightsGiB * 0.999
      ? '即便用了 GQA-8，缓存也已经追平或超过模型权重本身。'
      : res.mhaGiB > res.weightsGiB
        ? '若用回 MHA，缓存就会反超模型权重本身；GQA-8 把它压回了权重以内。'
        : '此时缓存还小于模型权重；试着拉长上下文或增加并发数，看缓存何时反超权重。';
  return `${model.label}（BF16 权重 ${formatGiB(res.weightsGiB)}）在 ${ctxLabel} 上下文、${batchPart}下：GQA-8 每词元存 ${formatNumber(res.gqaKiBPerToken, 0)} KiB，共占 ${formatGiB(res.gqaGiB)}；若不分组用 MHA（${model.queryHeads} 组 KV），要占 ${formatGiB(res.mhaGiB)}（${res.compressionFactor} 倍）。${compareWeight}`;
}

/**
 * 稠密解码器大模型的精确参数计数与显存估算。
 *
 * 所有真实模型配置均取自原论文表格与官方 Hugging Face config.json，
 * 用于 3.6 节的参数账单与估算器，确保正文表格、交互图与单元测试完全一致。
 */

export interface DenseModelSpec {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly year: number;
  readonly layers: number;
  readonly dModel: number;
  readonly dFf: number;
  readonly queryHeads: number;
  readonly kvHeads: number;
  readonly headDim: number;
  readonly vocabSize: number;
  /** 输入嵌入矩阵与输出 lm_head 是否共享权重 */
  readonly tiedEmbeddings: boolean;
  /** 2 表示传统 ReLU/GELU 前馈层（W₁、W₂），3 表示 SwiGLU 前馈层（W、V、W₂） */
  readonly ffnMatrices: 2 | 3;
  /** RMSNorm 每处只有 γ（1 个向量），LayerNorm 有 γ 和 β（2 个向量） */
  readonly normParamsPerNorm: 1 | 2;
  /** 线性投影是否带偏置项（GPT-3 带，Llama 系列不带） */
  readonly hasLinearBias: boolean;
  /** 可学习绝对位置嵌入的最大长度（用 RoPE 时为 0） */
  readonly learnedPosMaxLen: number;
  readonly note: string;
}

export interface ParamBreakdown {
  readonly embedding: number;
  readonly attention: number;
  readonly ffn: number;
  /** 归一化参数 + 线性层偏置（统归“归一化与偏置”，通常不到 0.1%） */
  readonly normAndBias: number;
  readonly total: number;
  /** Kaplan 等（2020）标准近似公式 12 × L × d²，用于与实际非嵌入参数对照 */
  readonly approx12Ld2: number;
}

export function countDenseParams(spec: DenseModelSpec): ParamBreakdown {
  const qDim = spec.queryHeads * spec.headDim;
  const kvDim = spec.kvHeads * spec.headDim;

  const tokenEmbed = spec.vocabSize * spec.dModel;
  const posEmbed = spec.learnedPosMaxLen * spec.dModel;
  const outputHead = spec.tiedEmbeddings ? 0 : spec.vocabSize * spec.dModel;
  const embedding = tokenEmbed + posEmbed + outputHead;

  // 每层注意力矩阵：W^Q (d × qDim)、W^K (d × kvDim)、W^V (d × kvDim)、W^O (qDim × d)
  const attnWeightsPerLayer = spec.dModel * qDim + 2 * spec.dModel * kvDim + qDim * spec.dModel;
  const attnBiasPerLayer = spec.hasLinearBias ? qDim + 2 * kvDim + spec.dModel : 0;

  // 每层前馈矩阵：传统 2 矩阵为 2 × d × d_ff，SwiGLU 3 矩阵为 3 × d × d_ff
  const ffnWeightsPerLayer = spec.ffnMatrices * spec.dModel * spec.dFf;
  const ffnBiasPerLayer = spec.hasLinearBias
    ? (spec.ffnMatrices === 3 ? 2 * spec.dFf : spec.dFf) + spec.dModel
    : 0;

  // 每层 2 处归一化 + 顶层 1 处最终归一化
  const normParams = (2 * spec.layers + 1) * spec.normParamsPerNorm * spec.dModel;

  const attention = spec.layers * attnWeightsPerLayer;
  const ffn = spec.layers * ffnWeightsPerLayer;
  const normAndBias = normParams + spec.layers * (attnBiasPerLayer + ffnBiasPerLayer);
  const total = embedding + attention + ffn + normAndBias;
  const approx12Ld2 = 12 * spec.layers * spec.dModel * spec.dModel;

  return { embedding, attention, ffn, normAndBias, total, approx12Ld2 };
}

export const REAL_MODELS = [
  {
    key: 'llama32-1b',
    label: 'Llama 3.2 1B',
    shortLabel: '1B',
    year: 2024,
    layers: 16,
    dModel: 2048,
    dFf: 8192,
    queryHeads: 32,
    kvHeads: 8,
    headDim: 64,
    vocabSize: 128_256,
    tiedEmbeddings: true,
    ffnMatrices: 3,
    normParamsPerNorm: 1,
    hasLinearBias: false,
    learnedPosMaxLen: 0,
    note: '小模型开启权重共享，省下 2.63 亿参数；词表仍占 21.3%。',
  },
  {
    key: 'llama3-8b',
    label: 'Llama 3 8B',
    shortLabel: '8B',
    year: 2024,
    layers: 32,
    dModel: 4096,
    dFf: 14_336,
    queryHeads: 32,
    kvHeads: 8,
    headDim: 128,
    vocabSize: 128_256,
    tiedEmbeddings: false,
    ffnMatrices: 3,
    normParamsPerNorm: 1,
    hasLinearBias: false,
    learnedPosMaxLen: 0,
    note: '输入输出词表不共享，合计 10.5 亿（13.1%）；前馈网络占七成。',
  },
  {
    key: 'llama3-70b',
    label: 'Llama 3 70B',
    shortLabel: '70B',
    year: 2024,
    layers: 80,
    dModel: 8192,
    dFf: 28_672,
    queryHeads: 64,
    kvHeads: 8,
    headDim: 128,
    vocabSize: 128_256,
    tiedEmbeddings: false,
    ffnMatrices: 3,
    normParamsPerNorm: 1,
    hasLinearBias: false,
    learnedPosMaxLen: 0,
    note: '词表占比降到 3.0%；GQA 缩减了 K/V，SwiGLU 加宽后前馈占近八成。',
  },
  {
    key: 'llama3-405b',
    label: 'Llama 3 405B',
    shortLabel: '405B',
    year: 2024,
    layers: 126,
    dModel: 16_384,
    dFf: 53_248,
    queryHeads: 128,
    kvHeads: 8,
    headDim: 128,
    vocabSize: 128_256,
    tiedEmbeddings: false,
    ffnMatrices: 3,
    normParamsPerNorm: 1,
    hasLinearBias: false,
    learnedPosMaxLen: 0,
    note: '词表只占 1.0%，超过八成参数全部落在 SwiGLU 前馈网络里。',
  },
  {
    key: 'gpt3-175b',
    label: 'GPT-3 175B',
    shortLabel: 'GPT-3',
    year: 2020,
    layers: 96,
    dModel: 12_288,
    dFf: 49_152,
    queryHeads: 96,
    kvHeads: 96,
    headDim: 128,
    vocabSize: 50_257,
    tiedEmbeddings: true,
    ffnMatrices: 2,
    normParamsPerNorm: 2,
    hasLinearBias: true,
    learnedPosMaxLen: 2048,
    note: '标准 MHA + 4d 两矩阵前馈，正好落在 1 : 2（注意力 33.2%，前馈 66.4%）。',
  },
] as const satisfies readonly DenseModelSpec[];

export const GIB = 1024 ** 3;

export function weightsGiB(totalParams: number, bytesPerParam: number): number {
  return (totalParams * bytesPerParam) / GIB;
}

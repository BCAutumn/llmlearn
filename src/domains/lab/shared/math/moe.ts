/**
 * 第 6 章《混合专家（MoE）》共用纯数学模块。
 * 所有真实模型参数拆解、路由器前向计算、负载均衡损失与动态偏置仿真、
 * 细粒度组合数与专家并行通信估算均在此实现并由单测锁定，保证正文与交互严格一致。
 */

const BYTES_PER_GIB = 1024 ** 3;

export interface ExactMoeModelSpec {
  readonly kind: 'exact';
  readonly key: string;
  readonly name: string;
  readonly shortName: string;
  readonly year: number;
  readonly totalLayers: number;
  readonly denseLayers: number;
  readonly hiddenSize: number;
  readonly denseFfnSize: number;
  readonly moeFfnSize: number;
  readonly routedExperts: number;
  readonly activeRouted: number;
  readonly sharedExperts: number;
  readonly sharedFfnSize: number;
  readonly vocabSize: number;
  readonly tieWordEmbeddings: boolean;
  /** 标准 GQA/MHA 注意力参数；若使用 MLA（如 DeepSeek-V3），由 mlaParamsPerLayer 提供。 */
  readonly attnHeads: number;
  readonly kvHeads: number;
  readonly headDim: number;
  readonly qkNormPerHead: boolean;
  readonly mlaParamsPerLayer?: number;
  readonly routerHasBias?: boolean;
  readonly note: string;
}

export interface ReportedMoeModelSpec {
  readonly kind: 'reported';
  readonly key: string;
  readonly name: string;
  readonly shortName: string;
  readonly year: number;
  readonly totalLayers: number;
  readonly denseLayers: number;
  readonly hiddenSize: number;
  readonly moeFfnSize: number;
  readonly routedExperts: number;
  readonly activeRouted: number;
  readonly sharedExperts: number;
  /** 技术报告公开的总参数量（单位：B）。 */
  readonly reportedTotalB: number;
  /** 技术报告公开的单词元激活参数量（单位：B）。 */
  readonly reportedActiveB: number;
  readonly note: string;
}

export type MoeModelSpec = ExactMoeModelSpec | ReportedMoeModelSpec;

export interface MoeModelStats {
  readonly key: string;
  readonly name: string;
  readonly shortName: string;
  readonly year: number;
  readonly isExactConfig: boolean;
  readonly totalParamsB: number;
  readonly activeParamsB: number;
  readonly activeNoEmbB: number;
  readonly activeRatio: number;
  readonly vocabParamsB: number;
  readonly attnParamsB: number;
  readonly denseAndSharedFfnB: number;
  readonly routedFfnTotalB: number;
  readonly routedFfnActiveB: number;
  readonly routerParamsM: number;
  readonly routerSharePct: number;
  readonly ffnSharePct: number;
  readonly bf16TotalGiB: number;
  readonly bf16ActiveGiB: number;
  readonly trainStaticTotalGiB: number;
  /** 若将路由专家量化为 FP4（0.5 B）、其余保留 FP8（1 B）的理论权重显存（MiniMax-M4 思路）。 */
  readonly mixedFp4Fp8GiB: number;
  readonly routedExperts: number;
  readonly activeRouted: number;
  readonly sharedExperts: number;
  readonly totalLayers: number;
  readonly denseLayers: number;
  readonly note: string;
}

/** DeepSeek-V3 每层 MLA 注意力精确参数量（依据官方 config.json）。 */
const DEEPSEEK_V3_MLA_PER_LAYER =
  7168 * 1536 +
  1536 * 128 * (128 + 64) +
  1536 +
  7168 * (512 + 64) +
  512 * 128 * (128 + 128) +
  512 +
  128 * 128 * 7168;

/**
 * 6 款代表性开源 MoE 模型（前 5 款按官方 config.json 逐矩阵精确复算，
 * 第 6 款 MiniMax-M4 依据 arXiv:2612.11484 公开参数与路由专家维度核算）。
 */
export const REAL_MOE_MODELS: readonly MoeModelSpec[] = [
  {
    kind: 'exact',
    key: 'mixtral-8x7b',
    name: 'Mixtral 8×7B',
    shortName: 'Mixtral 8×7B',
    year: 2024,
    totalLayers: 32,
    denseLayers: 0,
    hiddenSize: 4096,
    denseFfnSize: 0,
    moeFfnSize: 14336,
    routedExperts: 8,
    activeRouted: 2,
    sharedExperts: 0,
    sharedFfnSize: 0,
    vocabSize: 32000,
    tieWordEmbeddings: false,
    attnHeads: 32,
    kvHeads: 8,
    headDim: 128,
    qkNormPerHead: false,
    note: '粗粒度稀疏 MoE 里程碑：沿用 Mistral 7B 骨架，只把 32 层 FFN 各复制成 8 份（总 46.7B 而非 56B），每词元激活 Top-2（约 12.9B）。',
  },
  {
    kind: 'exact',
    key: 'olmoe-1b-7b',
    name: 'OLMoE-1B-7B',
    shortName: 'OLMoE 7B',
    year: 2024,
    totalLayers: 16,
    denseLayers: 0,
    hiddenSize: 2048,
    denseFfnSize: 0,
    moeFfnSize: 1024,
    routedExperts: 64,
    activeRouted: 8,
    sharedExperts: 0,
    sharedFfnSize: 0,
    vocabSize: 50304,
    tieWordEmbeddings: false,
    attnHeads: 16,
    kvHeads: 16,
    headDim: 128,
    // 注：OLMoE 实际采用整层维度 QK-Norm（2×2048×16 = 65,536 参），在 6.92B 尺度下占比 <0.001%，对两位小数无影响
    qkNormPerHead: false,
    note: '全开源细粒度小模型（AI2，ICLR 2025）：64 选 8，总参 6.92B、含词表激活 1.28B（去词表约 1.08B），以完整消融验证了负载均衡与 Router z-loss。',
  },
  {
    kind: 'exact',
    key: 'qwen3-30b-a3b',
    name: 'Qwen3-30B-A3B',
    shortName: 'Qwen3 30B',
    year: 2025,
    totalLayers: 48,
    denseLayers: 0,
    hiddenSize: 2048,
    denseFfnSize: 0,
    moeFfnSize: 768,
    routedExperts: 128,
    activeRouted: 8,
    sharedExperts: 0,
    sharedFfnSize: 0,
    vocabSize: 151936,
    tieWordEmbeddings: false,
    attnHeads: 32,
    kvHeads: 4,
    headDim: 128,
    qkNormPerHead: true,
    note: '消费级/轻量化高稀疏 MoE：128 选 8、无共享专家、采用全局批次负载均衡损失，总参 30.53B，每词元仅激活约 3.35B（去词表 2.73B）。',
  },
  {
    kind: 'exact',
    key: 'qwen3-235b-a22b',
    name: 'Qwen3-235B-A22B',
    shortName: 'Qwen3 235B',
    year: 2025,
    totalLayers: 94,
    denseLayers: 0,
    hiddenSize: 4096,
    denseFfnSize: 0,
    moeFfnSize: 1536,
    routedExperts: 128,
    activeRouted: 8,
    sharedExperts: 0,
    sharedFfnSize: 0,
    vocabSize: 151936,
    tieWordEmbeddings: false,
    attnHeads: 64,
    kvHeads: 4,
    headDim: 128,
    qkNormPerHead: true,
    note: 'Qwen3 旗舰稀疏模型：94 层全部为 128 选 8 的细粒度 MoE，总参 235.09B、激活 22.19B（约 9.4%），无共享专家，配合全局批次负载均衡与 QK-Norm。',
  },
  {
    kind: 'exact',
    key: 'deepseek-v3',
    name: 'DeepSeek-V3',
    shortName: 'DeepSeek-V3',
    year: 2024,
    totalLayers: 61,
    denseLayers: 3,
    hiddenSize: 7168,
    denseFfnSize: 18432,
    moeFfnSize: 2048,
    routedExperts: 256,
    activeRouted: 8,
    sharedExperts: 1,
    sharedFfnSize: 2048,
    vocabSize: 129280,
    tieWordEmbeddings: false,
    attnHeads: 128,
    kvHeads: 128,
    headDim: 128,
    qkNormPerHead: false,
    mlaParamsPerLayer: DEEPSEEK_V3_MLA_PER_LAYER,
    routerHasBias: true,
    note: '61 层主干（前 3 层稠密 + 58 层 MoE），每 MoE 层含 1 个共享专家与 256 选 8 路由专家，总参 671.0B、激活约 37B（5.6%），开创无辅助损失动态偏置平衡与节点受限路由。',
  },
  {
    kind: 'reported',
    key: 'minimax-m4',
    name: 'MiniMax-M4',
    shortName: 'MiniMax-M4',
    year: 2026,
    totalLayers: 68,
    denseLayers: 4,
    hiddenSize: 7168,
    moeFfnSize: 5120,
    routedExperts: 384,
    activeRouted: 4,
    sharedExperts: 1,
    reportedTotalB: 2740,
    reportedActiveB: 66,
    note: '极高稀疏前沿代表（arXiv:2612.11484）：68 层（前 4 层稠密 + 64 层 MoE），384 选 4 + 1 共享专家，总参 2.74T、仅激活 66B（2.4%）；路由专家占总参 >98%，支持 FP4 量化与模态分离负载均衡。',
  },
] as const;

export function moeModelByKey(key: string): MoeModelSpec {
  const found = REAL_MOE_MODELS.find((m) => m.key === key);
  if (found) return found;
  const fallback = REAL_MOE_MODELS[0];
  if (!fallback) throw new Error('REAL_MOE_MODELS cannot be empty');
  return fallback;
}

/** 精确核算单个 MoE 模型的总参数、激活参数、路由器占比与显存需求。 */
export function computeMoeModelStats(spec: MoeModelSpec): MoeModelStats {
  if (spec.kind === 'reported') {
    const moeLayers = spec.totalLayers - spec.denseLayers;
    // 仅由已公布的路由专家 SwiGLU 维度（64 层 × 384 专家 × 3 × 7168 × 5120）直接算得路由专家规模
    const routedFfnTotal = moeLayers * spec.routedExperts * (3 * spec.hiddenSize * spec.moeFfnSize);
    const routedFfnActive = moeLayers * spec.activeRouted * (3 * spec.hiddenSize * spec.moeFfnSize);
    const routerParams = moeLayers * (spec.hiddenSize * spec.routedExperts + spec.routedExperts);
    const totalParams = spec.reportedTotalB * 1e9;
    const activeParams = spec.reportedActiveB * 1e9;
    // 以报告公开的 66B 激活参数反推常驻激活底座，保证 28.19B + 37.64B + 0.18B = 66.00B 精确闭合
    // （2.74T 为三位有效数字报告值，总参减路由专家存在约 ~4B 舍入余量）
    const nonRoutedActive = Math.max(0, activeParams - routedFfnActive - routerParams);
    const routedFfnTotalB = routedFfnTotal / 1e9;
    const routedFfnActiveB = routedFfnActive / 1e9;
    const nonRoutedB = nonRoutedActive / 1e9;
    const bf16TotalGiB = (totalParams * 2) / BYTES_PER_GIB;
    const bf16ActiveGiB = (activeParams * 2) / BYTES_PER_GIB;
    const trainStaticTotalGiB = (totalParams * 16) / BYTES_PER_GIB;
    const mixedFp4Fp8GiB =
      (routedFfnTotal * 0.5 + (totalParams - routedFfnTotal) * 1) / BYTES_PER_GIB;
    return {
      key: spec.key,
      name: spec.name,
      shortName: spec.shortName,
      year: spec.year,
      isExactConfig: false,
      totalParamsB: spec.reportedTotalB,
      activeParamsB: spec.reportedActiveB,
      activeNoEmbB: spec.reportedActiveB,
      activeRatio: activeParams / totalParams,
      vocabParamsB: 0,
      attnParamsB: 0,
      denseAndSharedFfnB: nonRoutedB,
      routedFfnTotalB,
      routedFfnActiveB,
      routerParamsM: routerParams / 1e6,
      routerSharePct: (routerParams / totalParams) * 100,
      // 报告级模型仅报告已确认的路由专家占比下界（约 98.75%），不臆测未公开稠密/共享层比例
      ffnSharePct: (routedFfnTotal / totalParams) * 100,
      bf16TotalGiB,
      bf16ActiveGiB,
      trainStaticTotalGiB,
      mixedFp4Fp8GiB,
      routedExperts: spec.routedExperts,
      activeRouted: spec.activeRouted,
      sharedExperts: spec.sharedExperts,
      totalLayers: spec.totalLayers,
      denseLayers: spec.denseLayers,
      note: spec.note,
    };
  }

  const moeLayers = spec.totalLayers - spec.denseLayers;
  const vocab = (spec.tieWordEmbeddings ? 1 : 2) * spec.vocabSize * spec.hiddenSize;
  const attnPerLayer =
    spec.mlaParamsPerLayer !== undefined
      ? spec.mlaParamsPerLayer
      : spec.hiddenSize * (spec.attnHeads * spec.headDim) +
        spec.hiddenSize * (spec.kvHeads * spec.headDim) * 2 +
        spec.attnHeads * spec.headDim * spec.hiddenSize +
        (spec.qkNormPerHead ? 2 * spec.headDim : 0);
  const attnTotal = spec.totalLayers * attnPerLayer;
  const denseFfnTotal = spec.denseLayers * (3 * spec.hiddenSize * spec.denseFfnSize);
  const sharedFfnTotal =
    moeLayers * spec.sharedExperts * (3 * spec.hiddenSize * spec.sharedFfnSize);
  const singleRoutedExpert = 3 * spec.hiddenSize * spec.moeFfnSize;
  const routedFfnTotal = moeLayers * spec.routedExperts * singleRoutedExpert;
  const routedFfnActive = moeLayers * spec.activeRouted * singleRoutedExpert;
  const routerPerLayer =
    spec.hiddenSize * spec.routedExperts + (spec.routerHasBias ? spec.routedExperts : 0);
  const routerTotal = moeLayers * routerPerLayer;
  const norms = (2 * spec.totalLayers + 1) * spec.hiddenSize;

  const totalParams =
    vocab + attnTotal + denseFfnTotal + sharedFfnTotal + routedFfnTotal + routerTotal + norms;
  const activeParams =
    vocab + attnTotal + denseFfnTotal + sharedFfnTotal + routedFfnActive + routerTotal + norms;
  const activeNoEmb = activeParams - vocab;

  return {
    key: spec.key,
    name: spec.name,
    shortName: spec.shortName,
    year: spec.year,
    isExactConfig: true,
    totalParamsB: totalParams / 1e9,
    activeParamsB: activeParams / 1e9,
    activeNoEmbB: activeNoEmb / 1e9,
    activeRatio: activeParams / totalParams,
    vocabParamsB: vocab / 1e9,
    attnParamsB: (attnTotal + norms) / 1e9,
    denseAndSharedFfnB: (denseFfnTotal + sharedFfnTotal) / 1e9,
    routedFfnTotalB: routedFfnTotal / 1e9,
    routedFfnActiveB: routedFfnActive / 1e9,
    routerParamsM: routerTotal / 1e6,
    routerSharePct: (routerTotal / totalParams) * 100,
    ffnSharePct: ((denseFfnTotal + sharedFfnTotal + routedFfnTotal) / totalParams) * 100,
    bf16TotalGiB: (totalParams * 2) / BYTES_PER_GIB,
    bf16ActiveGiB: (activeParams * 2) / BYTES_PER_GIB,
    trainStaticTotalGiB: (totalParams * 16) / BYTES_PER_GIB,
    mixedFp4Fp8GiB: (routedFfnTotal * 0.5 + (totalParams - routedFfnTotal) * 1) / BYTES_PER_GIB,
    routedExperts: spec.routedExperts,
    activeRouted: spec.activeRouted,
    sharedExperts: spec.sharedExperts,
    totalLayers: spec.totalLayers,
    denseLayers: spec.denseLayers,
    note: spec.note,
  };
}

// ============================================================================
// 6.2 路由器与门控手算（4 专家、2 维隐藏状态微型层）
// ============================================================================

export type RouterGatingMode = 'softmax-all' | 'softmax-topk' | 'sigmoid';

export interface ToyExpertDef {
  readonly id: number;
  readonly label: string;
  /** 路由器矩阵 W_g 的第 i 列（长度 2）。 */
  readonly gateWeight: readonly [number, number];
  /** 专家 E_i(x) 演示用的线性变换矩阵（2×2，方便读者手算核对输出合成）。 */
  readonly transform: readonly [readonly [number, number], readonly [number, number]];
}

/** 贯穿 6.2 的 4 专家微型 MoE 层：W_g 均为 1 位小数，便于手算核对。 */
export const TOY_FOUR_EXPERTS: readonly ToyExpertDef[] = [
  {
    id: 0,
    label: '专家 1',
    gateWeight: [1.5, 0.2],
    transform: [
      [1.2, 0.0],
      [0.0, 0.4],
    ],
  },
  {
    id: 1,
    label: '专家 2',
    gateWeight: [0.2, 1.5],
    transform: [
      [0.4, 0.0],
      [0.0, 1.4],
    ],
  },
  {
    id: 2,
    label: '专家 3',
    gateWeight: [-1.0, 1.0],
    transform: [
      [-0.8, 0.4],
      [0.4, 0.8],
    ],
  },
  {
    id: 3,
    label: '专家 4',
    gateWeight: [0.8, -0.8],
    transform: [
      [0.9, -0.3],
      [-0.3, -0.9],
    ],
  },
] as const;

export interface RouterStepResult {
  readonly input: readonly [number, number];
  readonly logits: readonly number[];
  readonly rawScores: readonly number[];
  readonly selectedIndices: readonly number[];
  readonly gateWeights: readonly number[];
  readonly expertOutputs: readonly (readonly [number, number])[];
  readonly combinedOutput: readonly [number, number];
  /** 路由器权重 W_g 是否能通过最终输出收到非零梯度。 */
  readonly hasRouterGradient: boolean;
  readonly gradientReason: string;
}

function softmaxVec(xs: readonly number[]): number[] {
  const maxV = Math.max(...xs);
  const exps = xs.map((v) => Math.exp(v - maxV));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * 步进执行 4 专家微型路由器：
 * 1) z = x W_g
 * 2) 按 softmax-all（Switch）/ softmax-topk（Mixtral）/ sigmoid（DeepSeek-V3）算门控权重
 * 3) 只执行 Top-K 专家并加权求和（可切换 multiplyGate = false 观察硬路由梯度断裂）
 */
export function computeRouterStep(
  input: readonly [number, number],
  topK: 1 | 2 | 4,
  mode: RouterGatingMode,
  multiplyGate = true,
): RouterStepResult {
  const [x0, x1] = input;
  const logits = TOY_FOUR_EXPERTS.map((e) => x0 * e.gateWeight[0] + x1 * e.gateWeight[1]);

  const rawScores = mode === 'sigmoid' ? logits.map(sigmoid) : softmaxVec(logits);

  // 按打分降序挑出 Top-K 专家索引（稳定次序）
  const ranked = logits
    .map((val, idx) => ({ val, idx }))
    .sort((a, b) => (b.val !== a.val ? b.val - a.val : a.idx - b.idx));
  const selectedIndices = ranked.slice(0, topK).map((r) => r.idx);
  const selectedSet = new Set(selectedIndices);

  const gateWeights = [0, 0, 0, 0];
  if (mode === 'softmax-all') {
    // Switch / OLMoE 方式（norm_topk_prob = false）：先对全体专家做 softmax，直接保留 Top-K 原始概率、不二次归一化
    // 这样无论 Top-1 还是 Top-2 都保留非零路由梯度，且与重归一化版本在数值上清晰可辨
    for (const idx of selectedIndices) {
      gateWeights[idx] = rawScores[idx] ?? 0;
    }
  } else if (mode === 'softmax-topk') {
    // Mixtral 方式：先取 Top-K 原始打分，再在选中的 K 个专家内部做 softmax
    const selLogits = selectedIndices.map((idx) => logits[idx] ?? 0);
    const selProbs = softmaxVec(selLogits);
    selectedIndices.forEach((idx, pos) => {
      gateWeights[idx] = selProbs[pos] ?? 0;
    });
  } else {
    // DeepSeek-V3 方式：各专家独立 sigmoid，选 Top-K 后按和归一化
    let sumSel = 0;
    for (const idx of selectedIndices) sumSel += rawScores[idx] ?? 0;
    for (const idx of selectedIndices) {
      gateWeights[idx] = sumSel > 0 ? (rawScores[idx] ?? 0) / sumSel : 0;
    }
  }

  const expertOutputs = TOY_FOUR_EXPERTS.map((e): readonly [number, number] => [
    e.transform[0][0] * x0 + e.transform[0][1] * x1,
    e.transform[1][0] * x0 + e.transform[1][1] * x1,
  ]);

  let out0 = 0;
  let out1 = 0;
  for (let i = 0; i < TOY_FOUR_EXPERTS.length; i++) {
    if (!selectedSet.has(i)) continue;
    const weight = multiplyGate ? (gateWeights[i] ?? 0) : 1 / topK;
    const vec = expertOutputs[i];
    if (vec) {
      out0 += weight * vec[0];
      out1 += weight * vec[1];
    }
  }

  let hasRouterGradient = true;
  let gradientReason =
    '门控系数 g_i 乘在专家输出上且随打分 z_i 连续变化，反向传播可通过 ∂L/∂g_i · ∂g_i/∂z_i 顺利更新路由器权重 W_g。';
  if (!multiplyGate) {
    hasRouterGradient = false;
    gradientReason =
      '关闭门控加权（只用硬 argmax 挑专家、等权输出）后，最终输出 y 不含连续变量 g_i，反向传播梯度在离散索引处归零，路由器 W_g 无法通过主损失学习。';
  } else if (topK === 1 && mode === 'softmax-topk') {
    hasRouterGradient = false;
    gradientReason =
      '注意数学陷阱：若先截断到 Top-1 再对单个标量做 softmax，结果恒为 1.0，导数恒为 0，路由器同样收不到梯度。这正是 Switch Transformer（Top-1）必须先对全体专家做 softmax 再取 Top-1 的原因。';
  } else if (topK === 1 && mode === 'sigmoid') {
    hasRouterGradient = false;
    gradientReason =
      '单个专家再做“除以自身”的归一化会恒等于 1.0；若在 Top-1 下使用 sigmoid，应直接乘以未归一化的 σ(z_i)（而非归一化后的 1.0）以保留梯度。';
  }

  return {
    input,
    logits,
    rawScores,
    selectedIndices,
    gateWeights,
    expertOutputs,
    combinedOutput: [out0, out1],
    hasRouterGradient,
    gradientReason,
  };
}

// ============================================================================
// 6.3 负载均衡损失、容量因子与动态偏置训练仿真
// ============================================================================

export interface LoadBalanceMetrics {
  readonly numExperts: number;
  readonly totalTokens: number;
  readonly counts: readonly number[];
  readonly fractions: readonly number[];
  readonly meanProbs: readonly number[];
  readonly alpha: number;
  readonly auxLoss: number;
  /** 完全均匀且 f = P 时的参考损失 α（注意：当 f ≠ P 时 E·Σf_iP_i 可小于 1，故此值为均匀参考值而非严格下界）。 */
  readonly uniformRefAuxLoss: number;
  readonly maxAuxLoss: number;
  /** 不含系数 α 的原始归一化指标 E · Σ f_i P_i（理想均匀 = 1.0，完全坍缩 = E）。 */
  readonly imbalanceIndex: number;
  readonly capacityFactor: number;
  readonly expertCapacity: number;
  readonly droppedPerExpert: readonly number[];
  readonly totalDropped: number;
  readonly dropRate: number;
  readonly paddingWasteRate: number;
}

/**
 * 按 Switch Transformer（Fedus 等，2022 §2.1）计算负载均衡损失与静态容量丢词统计：
 * L_aux = α · E · Σ_{i=1}^E f_i · P_i，Capacity = ceil((T / E) · CF)
 */
export function computeLoadBalanceMetrics(
  counts: readonly number[],
  meanProbs: readonly number[],
  alpha: number,
  capacityFactor: number,
): LoadBalanceMetrics {
  const numExperts = counts.length;
  const totalTokens = counts.reduce((a, b) => a + b, 0);
  const probSum = meanProbs.reduce((a, b) => a + b, 0);
  const fractions = counts.map((c) => (totalTokens > 0 ? c / totalTokens : 1 / numExperts));
  const normProbs = meanProbs.map((p) => (probSum > 0 ? p / probSum : 1 / numExperts));

  let dot = 0;
  for (let i = 0; i < numExperts; i++) {
    dot += (fractions[i] ?? 0) * (normProbs[i] ?? 0);
  }
  const imbalanceIndex = numExperts * dot;
  const auxLoss = alpha * imbalanceIndex;
  const expertCapacity = Math.max(1, Math.ceil((totalTokens / numExperts) * capacityFactor));

  const droppedPerExpert = counts.map((c) => Math.max(0, c - expertCapacity));
  const totalDropped = droppedPerExpert.reduce((a, b) => a + b, 0);
  const processedTokens = totalTokens - totalDropped;
  const totalSlots = numExperts * expertCapacity;
  const paddingWasteRate = totalSlots > 0 ? Math.max(0, 1 - processedTokens / totalSlots) : 0;

  return {
    numExperts,
    totalTokens,
    counts,
    fractions,
    meanProbs: normProbs,
    alpha,
    auxLoss,
    uniformRefAuxLoss: alpha,
    maxAuxLoss: alpha * numExperts,
    imbalanceIndex,
    capacityFactor,
    expertCapacity,
    droppedPerExpert,
    totalDropped,
    dropRate: totalTokens > 0 ? totalDropped / totalTokens : 0,
    paddingWasteRate,
  };
}

export type BalanceStrategyKey = 'none' | 'aux-balanced' | 'aux-too-strong' | 'bias-free';

export interface BalanceSimPoint {
  readonly step: number;
  readonly loads: readonly [number, number, number, number];
  readonly maxLoad: number;
  readonly lmLoss: number;
}

/**
 * 教学示意仿真：对比 4 种负载均衡策略在 4 专家 MoE 上 50 步训练的负载分布与语言模型损失演变。
 * 刻意在初始时刻给专家 1 微小先发优势（0.35 负载），以直观再现马太效应正反馈、
 * 强辅助损失对主目标的干扰，以及 DeepSeek-V3 动态偏置 b_i 的无干扰收敛。
 */
export function simulateLoadBalanceTraining(
  strategy: BalanceStrategyKey,
  steps = 50,
): readonly BalanceSimPoint[] {
  const numExperts = 4;
  // 各专家当前“表征熟练度”与路由器静态偏好 logits（初值微偏专家 0）
  const skill = [0.42, 0.26, 0.22, 0.18];
  const baseLogit = [0.48, 0.08, -0.04, -0.16];
  const bias = [0, 0, 0, 0];

  const points: BalanceSimPoint[] = [];

  for (let step = 0; step <= steps; step++) {
    // 路由选择分 = baseLogit + bias（仅 bias-free 策略有非零 bias）
    const routeScores = baseLogit.map((l, i) => l + (bias[i] ?? 0));
    const loadsArr = softmaxVec(routeScores.map((v) => v * 1.6));
    const loads: readonly [number, number, number, number] = [
      loadsArr[0] ?? 0.25,
      loadsArr[1] ?? 0.25,
      loadsArr[2] ?? 0.25,
      loadsArr[3] ?? 0.25,
    ];
    const maxLoad = Math.max(...loads);

    // 有效利用的专家熵越高、各专家熟练度越高，主语言模型损失越低；过强辅助损失会引入额外干扰项
    let entropy = 0;
    for (const p of loads) {
      if (p > 1e-9) entropy -= p * Math.log(p);
    }
    const maxEntropy = Math.log(numExperts);
    const utilization = entropy / maxEntropy; // 0..1
    const avgSkill = skill.reduce((a, b) => a + b, 0) / numExperts;
    const interferencePenalty =
      strategy === 'aux-too-strong' ? 0.22 : strategy === 'aux-balanced' ? 0.045 : 0;
    const lmLoss =
      3.15 -
      0.85 * (1 - Math.exp(-step / 14)) * (0.45 + 0.55 * utilization) -
      0.38 * avgSkill +
      interferencePenalty * (1 - Math.exp(-step / 10));

    points.push({ step, loads, maxLoad, lmLoss });

    if (step === steps) break;

    // 1. 马太效应：分到越多词元的专家学得越快，且路由器更偏爱熟练度高的专家
    for (let i = 0; i < numExperts; i++) {
      const load = loads[i] ?? 0.25;
      skill[i] = Math.min(1, (skill[i] ?? 0) + 0.055 * load);
      baseLogit[i] = (baseLogit[i] ?? 0) + 0.19 * ((skill[i] ?? 0) - avgSkill);
    }

    // 2. 施加策略对应的负载均衡纠偏
    if (strategy === 'aux-balanced') {
      for (let i = 0; i < numExperts; i++) {
        baseLogit[i] = (baseLogit[i] ?? 0) - 0.36 * ((loads[i] ?? 0.25) - 0.25);
      }
    } else if (strategy === 'aux-too-strong') {
      for (let i = 0; i < numExperts; i++) {
        baseLogit[i] = (baseLogit[i] ?? 0) - 1.25 * ((loads[i] ?? 0.25) - 0.25);
      }
    } else if (strategy === 'bias-free') {
      // DeepSeek-V3 无辅助损失策略：不动路由主梯度，只按负载过载/欠载符号步进调节偏置 b_i
      const gamma = 0.045;
      for (let i = 0; i < numExperts; i++) {
        const diff = 0.25 - (loads[i] ?? 0.25);
        if (Math.abs(diff) > 0.005) {
          bias[i] = (bias[i] ?? 0) + (diff > 0 ? gamma : -gamma);
        }
      }
    }
  }

  return points;
}

// ============================================================================
// 6.4 细粒度组合数学与 6.5 推理命中率 / 专家并行通信
// ============================================================================

/** 计算 log10(C(n, k))，避免超大组合数溢出。 */
export function log10Choose(n: number, k: number): number {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  const r = Math.min(k, n - k);
  let sum = 0;
  for (let i = 1; i <= r; i++) {
    sum += Math.log10(n - r + i) - Math.log10(i);
  }
  return sum;
}

/** 精确返回小组合数（≤ 1e15），用于交互显示与验证。 */
export function chooseExactOrApprox(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const r = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= r; i++) {
    res = (res * (n - r + i)) / i;
  }
  return res;
}

/**
 * 独立均匀路由假设下，一个批次中 B 个词元至少唤醒某专家的概率：
 * 1 - (1 - K / E)^B
 */
export function expectedActiveExpertFraction(
  routedExperts: number,
  activeRouted: number,
  batchSize: number,
): number {
  if (routedExperts <= 0 || activeRouted <= 0 || batchSize <= 0) return 0;
  const pMissSingle = Math.max(0, 1 - activeRouted / routedExperts);
  return 1 - Math.pow(pMissSingle, batchSize);
}

// ============================================================================
// 6.4 细粒度切分与共享专家组合计算
// ============================================================================

export interface GranularityConfigResult {
  readonly splitFactor: number;
  readonly totalSubExperts: number;
  readonly activeSubExperts: number;
  readonly sharedCount: number;
  readonly routedTotal: number;
  readonly routedActive: number;
  readonly singleExpertWidthPct: number;
  readonly combinationsLog10: number;
  readonly combinationsExact: number | null;
  readonly gainOverCoarse: number;
  readonly sharedActiveSharePct: number;
}

/**
 * 固定总 FFN 参数量（等效 8 个标准专家）与激活算力（等效 2 个标准专家），
 * 把每个大专家细分为 m 倍小专家、并可划出 sharedCount 个常驻共享专家。
 */
export function computeGranularityConfig(
  splitFactor: 1 | 2 | 4 | 8,
  sharedCount: 0 | 1 | 2,
): GranularityConfigResult {
  const baseTotal = 8;
  const baseActive = 2;
  const totalSubExperts = baseTotal * splitFactor;
  const activeSubExperts = baseActive * splitFactor;
  // 共享专家不能把全部激活名额占完，至少留 1 个路由名额
  const clampedShared = Math.min(sharedCount, activeSubExperts - 1);
  const routedTotal = totalSubExperts - clampedShared;
  const routedActive = activeSubExperts - clampedShared;
  const combinationsLog10 = log10Choose(routedTotal, routedActive);
  const combinationsExact =
    combinationsLog10 < 15 ? Math.round(chooseExactOrApprox(routedTotal, routedActive)) : null;
  const coarseComb = chooseExactOrApprox(baseTotal, baseActive); // C(8, 2) = 28
  const gainOverCoarse = Math.pow(10, combinationsLog10) / coarseComb;

  return {
    splitFactor,
    totalSubExperts,
    activeSubExperts,
    sharedCount: clampedShared,
    routedTotal,
    routedActive,
    singleExpertWidthPct: 100 / splitFactor,
    combinationsLog10,
    combinationsExact,
    gainOverCoarse,
    sharedActiveSharePct: (clampedShared / activeSubExperts) * 100,
  };
}

// ============================================================================
// 6.5 推理批次专家命中率、算术强度与专家并行（EP）节点受限通信
// ============================================================================

export interface InferenceBatchProfile {
  readonly modelKey: string;
  readonly modelName: string;
  readonly batchSize: number;
  readonly expectedRoutedHitRatio: number;
  readonly expectedRoutedHitCount: number;
  readonly totalRoutedExperts: number;
  readonly totalWeightGiB: number;
  readonly bytesReadGiB: number;
  /** 本批次平均每生成一个输出词元分摊到的权重读取量（bytesReadGiB / batchSize）。 */
  readonly avgBytesReadPerTokenGiB: number;
  readonly readWeightRatio: number;
  /** 单次解码步（每条序列吐 1 词元）的总浮点运算量（GFLOPs）。 */
  readonly batchFlopsG: number;
  /** 算术强度（FLOPs / Byte），用于与 H100 BF16 屋顶线拐点 ~295 FLOPs/Byte 对照。 */
  readonly arithmeticIntensity: number;
  /** 同等总参数稠密模型在相同批次 B 下的算术强度（用于对比 MoE 为何更难吃满算力）。 */
  readonly denseEquivIntensity: number;
}

/** 计算给定 MoE 模型在解码并发批次 B 下的权重读取量与算术强度。 */
export function computeInferenceBatchProfile(
  spec: MoeModelSpec,
  batchSize: number,
  useMixedFp4Fp8: boolean,
): InferenceBatchProfile {
  const stats = computeMoeModelStats(spec);
  const hitRatio = expectedActiveExpertFraction(spec.routedExperts, spec.activeRouted, batchSize);
  const bytesPerRoutedParam = useMixedFp4Fp8 ? 0.5 : 2;
  const bytesPerRestParam = useMixedFp4Fp8 ? 1 : 2;

  const routedTotalBytes = stats.routedFfnTotalB * 1e9 * bytesPerRoutedParam;
  // 用 activeParamsB - routedFfnActiveB 核算常驻非路由底座：精确模型与 total - routedTotal 严格相等，
  // 报告级模型（MiniMax-M4）则保持 B = 1 时单步读参严格闭合于 66B，避免算术强度突破物理守恒上限
  const nonRoutedActiveParamsB = Math.max(0, stats.activeParamsB - stats.routedFfnActiveB);
  const restBytes = nonRoutedActiveParamsB * 1e9 * bytesPerRestParam;
  const totalWeightBytes = stats.isExactConfig
    ? routedTotalBytes + restBytes
    : routedTotalBytes +
      Math.max(0, stats.totalParamsB - stats.routedFfnTotalB) * 1e9 * bytesPerRestParam;
  const bytesRead = restBytes + routedTotalBytes * hitRatio;

  const batchFlopsG = 2 * batchSize * stats.activeParamsB;
  const arithmeticIntensity = bytesRead > 0 ? (batchFlopsG * 1e9) / bytesRead : 0;
  // 等效稠密模型每步读 100% 权重（按同精度估算）做 2 * B * N_total FLOPs
  const denseFlopsG = 2 * batchSize * stats.totalParamsB;
  const denseEquivIntensity = totalWeightBytes > 0 ? (denseFlopsG * 1e9) / totalWeightBytes : 0;

  return {
    modelKey: spec.key,
    modelName: spec.name,
    batchSize,
    expectedRoutedHitRatio: hitRatio,
    expectedRoutedHitCount: spec.routedExperts * hitRatio,
    totalRoutedExperts: spec.routedExperts,
    totalWeightGiB: totalWeightBytes / BYTES_PER_GIB,
    bytesReadGiB: bytesRead / BYTES_PER_GIB,
    avgBytesReadPerTokenGiB: batchSize > 0 ? bytesRead / batchSize / BYTES_PER_GIB : 0,
    readWeightRatio: totalWeightBytes > 0 ? Math.min(1, bytesRead / totalWeightBytes) : 0,
    batchFlopsG,
    arithmeticIntensity,
    denseEquivIntensity,
  };
}

export interface EpTrafficResult {
  readonly totalNodes: number;
  readonly maxNodesPerToken: number;
  /** 单词元最多涉及的目标节点上限（8 → 4 降 50%）。 */
  readonly worstCaseTargetNodes: number;
  /** 不强制含出发节点时，最坏跨机拷贝到的远端节点数（8 节点下无限制为 7，M=4 为 4，降 42.9%）。 */
  readonly worstCaseRemoteNodes: number;
  readonly targetNodeReductionPct: number;
  readonly crossNodeReductionPct: number;
  /** 在受限的 M 个节点（M × expertsPerNode 个专家）内均匀无放回选 K 个的精确超几何期望命中节点数。 */
  readonly expectedNodesHit: number;
  readonly expectedRemoteNodes: number;
  readonly stragglerSlowdown: number;
}

/**
 * 估算跨节点专家并行（EP）的 All-to-All 跨机扇出与热点木桶拖慢：
 * 以 DeepSeek-V3（EP=64 跨 8 节点、256 选 8、节点受限 M=4）与 UltraEP 热点复制为参照。
 */
export function computeEpNodeTraffic(
  totalNodes: number,
  routedExperts: number,
  activeRouted: number,
  maxNodesPerToken: number,
  hotSkewRatio: number,
  ultraEpReplica: boolean,
): EpTrafficResult {
  const effectiveCap = Math.max(1, Math.min(totalNodes, maxNodesPerToken));
  const expertsPerNode = Math.max(1, Math.floor(routedExperts / totalNodes));

  // 在先选定的 M 个节点（共 M * expertsPerNode 个专家）内均匀无放回选 K 个，单个候选节点未被命中的精确超几何概率
  const poolExperts = effectiveCap * expertsPerNode;
  let pMissNode = 1;
  for (let i = 0; i < activeRouted; i++) {
    pMissNode *= Math.max(0, poolExperts - expertsPerNode - i) / Math.max(1, poolExperts - i);
  }
  const expectedNodesHit = effectiveCap * (1 - pMissNode);
  const worstCaseTargetUnconstrained = Math.min(totalNodes, activeRouted);
  const worstCaseTargetNodes = Math.min(effectiveCap, activeRouted);
  // 节点受限路由按节点亲和度选 Top-M，不强制包含出发本地节点，故最坏远端节点数为 min(M, totalNodes - 1, K)
  const worstCaseRemoteUnconstrained = Math.min(totalNodes - 1, activeRouted);
  const worstCaseRemoteNodes = Math.min(effectiveCap, totalNodes - 1, activeRouted);
  const targetNodeReductionPct =
    worstCaseTargetUnconstrained > 0
      ? ((worstCaseTargetUnconstrained - worstCaseTargetNodes) / worstCaseTargetUnconstrained) * 100
      : 0;
  const crossNodeReductionPct =
    worstCaseRemoteUnconstrained > 0
      ? ((worstCaseRemoteUnconstrained - worstCaseRemoteNodes) / worstCaseRemoteUnconstrained) * 100
      : 0;
  const expectedRemoteNodes = expectedNodesHit * ((totalNodes - 1) / totalNodes);

  // 若开启 UltraEP 热专家动态复制（2 份副本异步同步），可将热点单卡排队峰值近似折半（保留约 12% 同步开销）
  const effectiveSkew = ultraEpReplica ? Math.max(1, (hotSkewRatio / 2) * 1.12) : hotSkewRatio;

  return {
    totalNodes,
    maxNodesPerToken: effectiveCap,
    worstCaseTargetNodes,
    worstCaseRemoteNodes,
    targetNodeReductionPct,
    crossNodeReductionPct,
    expectedNodesHit,
    expectedRemoteNodes,
    stragglerSlowdown: effectiveSkew,
  };
}

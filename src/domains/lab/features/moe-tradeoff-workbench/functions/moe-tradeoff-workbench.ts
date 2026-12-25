export type HardwareTier = 'single-24g' | 'single-80g' | 'node-8x80g' | 'cluster';
export type ServingLoad = 'local-b1' | 'mid-b16' | 'api-b128';
export type TrainingRegime = 'scratch-large' | 'upcycling' | 'small-finetune';

export const HARDWARE_OPTIONS = [
  { key: 'single-24g', label: '消费级单卡（24 GiB）' },
  { key: 'single-80g', label: '单张 H100（80 GiB）' },
  { key: 'node-8x80g', label: '单机 8 卡（640 GiB）' },
  { key: 'cluster', label: '多机万卡级集群' },
] as const;

export const SERVING_OPTIONS = [
  { key: 'local-b1', label: '单用户本地推理（B = 1）' },
  { key: 'mid-b16', label: '中小并发服务（B = 16）' },
  { key: 'api-b128', label: '高并发云端 API（B = 128+）' },
] as const;

export const REGIME_OPTIONS = [
  { key: 'scratch-large', label: '海量语料从零预训练' },
  { key: 'upcycling', label: '已有稠密底座低成本扩参' },
  { key: 'small-finetune', label: '极小领域集垂直微调' },
] as const;

export function isHardwareTier(key: string): key is HardwareTier {
  return key === 'single-24g' || key === 'single-80g' || key === 'node-8x80g' || key === 'cluster';
}

export function isServingLoad(key: string): key is ServingLoad {
  return key === 'local-b1' || key === 'mid-b16' || key === 'api-b128';
}

export function isTrainingRegime(key: string): key is TrainingRegime {
  return key === 'scratch-large' || key === 'upcycling' || key === 'small-finetune';
}

export interface ArchAssessment {
  readonly key: 'dense' | 'coarse-moe' | 'fine-moe';
  readonly name: string;
  readonly example: string;
  readonly score: number;
  readonly tag: '推荐' | '折中可用' | '谨慎评估';
  readonly pros: string;
  readonly risk: string;
}

export interface TradeoffEvaluation {
  readonly cards: readonly ArchAssessment[];
  readonly winnerKey: 'dense' | 'coarse-moe' | 'fine-moe';
  readonly summary: string;
}

/**
 * 根据显存上限、推理并发与训练阶段，对比稠密、粗粒度 MoE 与细粒度 MoE 的工程取舍。
 * 评分规则保证与底部结论严格同源，且在 36 种组合中尊重物理显存与过拟合硬约束。
 */
export function evaluateMoeTradeoff(
  hardware: HardwareTier,
  serving: ServingLoad,
  regime: TrainingRegime,
): TradeoffEvaluation {
  let denseScore = 68;
  let coarseScore = 66;
  let fineScore = 68;

  // 1. 硬件显存约束：显存极紧时，庞大总参数的 MoE 难以装下全量权重与优化器
  if (hardware === 'single-24g') {
    denseScore += 20;
    coarseScore -= 20;
    fineScore -= 24;
  } else if (hardware === 'single-80g') {
    denseScore += 6;
    coarseScore += 4;
    fineScore += 2;
  } else if (hardware === 'node-8x80g') {
    denseScore -= 2;
    coarseScore += 8;
    fineScore += 12;
  } else {
    denseScore -= 10;
    coarseScore += 4;
    fineScore += 18;
  }

  // 2. 推理并发场景
  if (serving === 'local-b1') {
    denseScore += 4;
    coarseScore += 2;
    fineScore += 4;
  } else if (serving === 'mid-b16') {
    denseScore += 6;
    coarseScore -= 4;
    fineScore -= 2;
  } else {
    // 单卡 24 GiB 物理上无法支撑高并发旗舰 MoE API，不给 MoE 虚高加分
    if (hardware === 'single-24g') {
      denseScore += 2;
      coarseScore -= 8;
      fineScore -= 10;
    } else {
      denseScore -= 4;
      coarseScore += 0;
      fineScore += 10;
    }
  }

  // 3. 训练阶段与数据规模（主导约束）
  if (regime === 'scratch-large') {
    if (hardware === 'single-24g') {
      // 24 GiB 单卡物理上不可从零海量预训练大型 MoE
      denseScore -= 4;
      coarseScore -= 12;
      fineScore -= 14;
    } else {
      denseScore -= 6;
      coarseScore += 4;
      fineScore += 16;
    }
  } else if (regime === 'upcycling') {
    denseScore -= 8;
    coarseScore += 20;
    fineScore += 6;
  } else {
    // 极小领域集微调：总参庞大的 MoE 过拟合风险占主导，压倒大集群硬件红利
    denseScore += 26;
    coarseScore -= 22;
    fineScore -= 30;
  }

  const clamp = (s: number) => Math.max(20, Math.min(98, s));
  const d = clamp(denseScore);
  const c = clamp(coarseScore);
  const f = clamp(fineScore);

  const rawCards: readonly Omit<ArchAssessment, 'tag'>[] = [
    {
      key: 'dense',
      name: '稠密模型（Dense）',
      example: '如 Llama 3 8B / 70B',
      score: d,
      pros: '每字节显存都 100% 参与计算，无路由坍缩与跨卡 All-to-All 通信，小微调集抗过拟合与部署运维最省心。',
      risk: '算力与容量按 6ND 绑死；当追求极高知识容量且训练/推理预算受限时，单次前向成本远高于稀疏模型。',
    },
    {
      key: 'coarse-moe',
      name: '粗粒度 MoE（8 选 2 类）',
      example: '如 Mixtral 8×7B',
      score: c,
      pros: '结构简单，最适合从已有稠密检查点直接复制 FFN 做稀疏升级（Sparse Upcycling），工程改造成本低。',
      risk: '组合灵活性（28 种）远不及细粒度 MoE；且中等批次 B=16 就几乎唤醒全部 8 个专家，算术强度偏低。',
    },
    {
      key: 'fine-moe',
      name: '细粒度高稀疏 MoE',
      example: '如 Qwen3 / DeepSeek-V3 / MiniMax-M4',
      score: f,
      pros: '同等激活算力下组合灵活性呈数量级跃升，大规模从零预训练的单位算力质量最优，配合 EP 与量化可撑起云端旗舰。',
      risk: '总显存巨大，对小卡环境不友好；需要路由器 FP32、Router z-loss、无辅助损失/全局均衡与跨机 EP 通信优化协同兜底。',
    },
  ];

  const sorted = [...rawCards].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const winnerKey: 'dense' | 'coarse-moe' | 'fine-moe' = winner ? winner.key : 'dense';

  const toTag = (key: ArchAssessment['key'], s: number): '推荐' | '折中可用' | '谨慎评估' => {
    if (key === winnerKey && s >= 72) return '推荐';
    if (s >= 60) return '折中可用';
    return '谨慎评估';
  };

  const cards: readonly ArchAssessment[] = rawCards.map((item) => ({
    ...item,
    tag: toTag(item.key, item.score),
  }));

  const hwLabel = HARDWARE_OPTIONS.find((o) => o.key === hardware)?.label ?? '';
  let summary = '';
  if (regime === 'small-finetune') {
    summary =
      '当前处于“极小领域集垂直微调”场景：MoE 庞大的总参数配合稀疏激活在少量样本上极易记忆过拟合，对超参与专家 Dropout 更敏感。因此稠密模型综合得分最高（优先选择稠密模型，或仅对已有 MoE 做参数高效微调）。';
  } else if (hardware === 'single-24g') {
    summary =
      regime === 'scratch-large' || serving === 'api-b128'
        ? '消费级 24 GiB 单卡在物理上无法支撑海量从零预训练或高并发旗舰 API，此处优先选择稠密小模型（或仅在本地单用户场景下运行深度量化后的轻量 MoE 如 OLMoE 7B / Qwen3-30B-A3B）。'
        : '受限于消费级 24 GiB 单卡显存：尽管轻量量化 MoE 在本地单用户下吐字很快，但稠密小模型能把每字节显存 100% 投入计算，综合匹配度最高。';
  } else if (winnerKey === 'coarse-moe') {
    summary = `在“${hwLabel} + 已有稠密底座低成本扩参”场景下，粗粒度 MoE 综合匹配度最高（${c} 分）：直接复制已有稠密 FFN 做稀疏升级（Sparse Upcycling）改造成本低、冷启动快，无需从零重训万亿词元。`;
  } else {
    summary = `综合当前显存（${hwLabel}）、并发与训练目标，${winner?.name ?? ''}综合匹配度最高（${winner?.score ?? 0} 分）。技术选型应同时核对总显存门槛、路由稳定性与业务并发算术强度，而非只看单一激活参数宣传。`;
  }

  return { cards, winnerKey, summary };
}

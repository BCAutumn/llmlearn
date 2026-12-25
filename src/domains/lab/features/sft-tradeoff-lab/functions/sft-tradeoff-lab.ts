import {
  simulateSftDynamics,
  type SftDynamicsMode,
  type SftDynamicsResult,
} from '../../../shared/math/sft';
import type { Point } from '../../../../../design-system/viz/geometry';

export type TradeoffTab = 'dynamics' | 'advisor';
export type BusinessGoal = 'format-style' | 'fresh-knowledge' | 'domain-skill' | 'hard-reasoning';
export type ResourceBudget = 'single-gpu-small' | 'multi-gpu-curated' | 'cluster-verifier';

export const TRADEOFF_TABS = [
  { key: 'dynamics', label: '1. 拟合—遗忘—幻觉动力学模拟' },
  { key: 'advisor', label: '2. 真实业务落地选型诊断台' },
] as const;

export const DYNAMICS_MODE_OPTIONS = [
  { key: 'full-ft', label: '全参数微调' },
  { key: 'lora-low-rank', label: '低秩 LoRA（如 r=8）' },
  { key: 'lora-high-rank', label: '高秩全线性 LoRA' },
  { key: 'full-ft-replay', label: '全参 + 通用数据回放' },
] as const;

export const GOAL_OPTIONS = [
  { key: 'format-style', label: '规范输出格式与客服话术' },
  { key: 'fresh-knowledge', label: '注入最新/私有业务知识' },
  { key: 'domain-skill', label: '垂直领域技能（代码/医疗摘要）' },
  { key: 'hard-reasoning', label: '攻克复杂数学与多步推理' },
] as const;

export const RESOURCE_OPTIONS = [
  { key: 'single-gpu-small', label: '单卡 24–48 GiB + 千级数据' },
  { key: 'multi-gpu-curated', label: '多卡 + 数万精筛高质量数据' },
  { key: 'cluster-verifier', label: '大集群 + 可验证评测/奖励环境' },
] as const;

export function isTradeoffTab(key: string): key is TradeoffTab {
  return key === 'dynamics' || key === 'advisor';
}

export function isDynamicsMode(key: string): key is SftDynamicsMode {
  return (
    key === 'full-ft' ||
    key === 'lora-low-rank' ||
    key === 'lora-high-rank' ||
    key === 'full-ft-replay'
  );
}

export function isBusinessGoal(key: string): key is BusinessGoal {
  return (
    key === 'format-style' ||
    key === 'fresh-knowledge' ||
    key === 'domain-skill' ||
    key === 'hard-reasoning'
  );
}

export function isResourceBudget(key: string): key is ResourceBudget {
  return key === 'single-gpu-small' || key === 'multi-gpu-curated' || key === 'cluster-verifier';
}

export function runDynamicsDemo(
  mode: SftDynamicsMode,
  epochs: number,
  unknownFactPct: number,
): {
  readonly result: SftDynamicsResult;
  readonly targetCurve: readonly Point[];
  readonly retentionCurve: readonly Point[];
} {
  const result = simulateSftDynamics(mode, epochs, unknownFactPct / 100);
  return {
    result,
    targetCurve: result.series.map((p) => ({ x: p.epoch, y: p.targetSkill })),
    retentionCurve: result.series.map((p) => ({ x: p.epoch, y: p.generalRetention })),
  };
}

export type StrategyKey = 'rag-prompt' | 'qlora-lora' | 'full-sft-replay' | 'sft-plus-rl';

export interface StrategyCard {
  readonly key: StrategyKey;
  readonly name: string;
  readonly score: number;
  readonly tag: '推荐' | '折中可用' | '谨慎评估';
  readonly rationale: string;
}

export interface AdvisorDecision {
  readonly cards: readonly StrategyCard[];
  readonly winnerKey: StrategyKey;
  readonly summary: string;
}

/**
 * 12 种业务目标 × 资源条件的选型诊断：
 * - 注入实时/私有新知识永远把 RAG/检索增强放第一位（避免 Gekhman 2024 新知识微调诱发幻觉）；
 * - 复杂多步推理在具备大集群与验证器时推荐 SFT 打底 + 强化学习 RL（Chu 2025）；
 * - 顶部卡片推荐标签与底部 summary 100% 由 winnerKey 驱动，杜绝上下结论打架。
 */
export function evaluateBusinessStrategy(
  goal: BusinessGoal,
  budget: ResourceBudget,
): AdvisorDecision {
  let rag = 52;
  let lora = 62;
  let full = 54;
  let rl = 44;

  if (goal === 'format-style') {
    rag += 18;
    lora += 26;
    full += 14;
    rl -= 6;
  } else if (goal === 'fresh-knowledge') {
    // Gekhman 等（2024）：强行把新事实微调进权重不仅学得慢，还会线性抬升幻觉率
    rag += 40;
    lora -= 10;
    full -= 12;
    rl -= 14;
  } else if (goal === 'domain-skill') {
    rag += 8;
    lora += 20;
    full += 26;
    rl += 10;
  } else {
    // hard-reasoning
    rag -= 8;
    lora += 8;
    full += 18;
    rl += 38;
  }

  if (budget === 'single-gpu-small') {
    rag += 8;
    lora += 12;
    full -= 26;
    rl -= 26;
  } else if (budget === 'multi-gpu-curated') {
    lora += 6;
    full += 14;
    rl -= 2;
  } else {
    // cluster-verifier
    full += 8;
    rl += 18;
  }

  const clamp = (v: number) => Math.max(25, Math.min(98, Math.round(v)));
  const raw: readonly {
    readonly key: StrategyKey;
    readonly name: string;
    readonly score: number;
    readonly rationale: string;
  }[] = [
    {
      key: 'rag-prompt',
      name: '提示工程 + 检索增强（RAG）',
      score: clamp(rag),
      rationale: '实时事实查外挂知识库、随时增删零幻觉风险，免去重训成本。',
    },
    {
      key: 'qlora-lora',
      name: 'QLoRA / LoRA 参数高效微调',
      score: clamp(lora),
      rationale: '显存门槛极低、对通用基座遗忘更少（Biderman 2024），适合单卡适配与多租户热插拔。',
    },
    {
      key: 'full-sft-replay',
      name: '全参数 SFT（配通用数据回放）',
      score: clamp(full),
      rationale: '无低秩瓶颈、适合深度垂直能力迁移，但需多卡显存并严格控制轮次与通用回放防遗忘。',
    },
    {
      key: 'sft-plus-rl',
      name: 'SFT 稳格式 + 偏好/可验证 RL',
      score: clamp(rl),
      rationale:
        'SFT 负责规范格式，RL（第 8–9 章）突破模仿记忆天花板，在分布外复杂推理上泛化最强。',
    },
  ];

  const sorted = [...raw].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const winnerKey: StrategyKey = winner ? winner.key : 'qlora-lora';

  const cards: StrategyCard[] = raw.map((item) => ({
    ...item,
    tag:
      item.key === winnerKey && item.score >= 70
        ? '推荐'
        : item.score >= 58
          ? '折中可用'
          : '谨慎评估',
  }));

  let summary = '';
  if (winnerKey === 'rag-prompt') {
    summary =
      '优先推荐“提示工程 + 检索增强（RAG）”：Gekhman 等（2024）证明强行用未知新事实做 SFT 不仅效率低，还会线性推高幻觉率；应把易变或私有知识放在外部检索库，只在确实需要深层领域语料底蕴时再考虑继续预训练。';
  } else if (winnerKey === 'qlora-lora') {
    if (goal === 'hard-reasoning' && budget === 'single-gpu-small') {
      summary =
        '当前受限于单卡显存与千级数据，只能以“QLoRA / LoRA”做轻量试水；但需清醒认识到：单卡加小数据集难以大幅突破基座本身的复杂推理天花板（Biderman 2024 指出低秩在数学上有容量瓶颈），真要攻克高难推理仍需换更强基座或大算力接 RL。';
    } else if (budget === 'single-gpu-small') {
      summary =
        '优先推荐“QLoRA / LoRA 参数高效微调”：单卡显存和千级样本下全参微调极易显存溢出或严重遗忘，而挂在全线性层的 LoRA 既能稳定对齐格式与垂直风格，又能更好保留基座通用能力。';
    } else {
      summary =
        '优先推荐“QLoRA / LoRA 参数高效微调”：即便算力充裕，纯格式与话术对齐也无需动用全参微调——全线性层 LoRA 足以稳定收敛、显著减少对基座通用能力的灾难性遗忘（Biderman 2024），还支持多业务适配器热插拔。';
    }
  } else if (winnerKey === 'full-sft-replay') {
    summary =
      goal === 'hard-reasoning'
        ? '在具备多卡与数万精筛推理轨迹、但尚未搭建 RL 奖励验证环境时，优先推荐“全参数 SFT（配合通用回放与权重平均）”：全参更新拥有更高有效秩（Biderman 2024），可先充分压榨高质量推理数据；若后续想突破分布外泛化瓶颈，再叠加第 9 章可验证 RL。'
        : '优先推荐“全参数 SFT（配合通用回放与权重平均）”：当手握数万条高质量精筛领域数据与充足多卡算力时，全参更新拥有更高有效秩与能力上限，同时靠 2 轮低学习率与通用回放压住灾难性遗忘。';
  } else {
    summary =
      '优先推荐“SFT 稳格式 + 偏好/可验证 RL（第 8–9 章）”：正如 Chu 等（2025）所示，纯 SFT 擅长记忆示范与稳定格式，但面对分布外复杂推理需借助可验证奖励的强化学习实现真正泛化。';
  }

  return { cards, winnerKey, summary };
}

import { interveneAlongDirection, type Vector2D } from '../../../shared/math/alignment';

export type SafetyLabTab = 'refusal-dir' | 'recipes';
export type InterventionMode = 'ablate' | 'inject';
export type ScenarioKey = 'thumbs-only' | 'limited-vram' | 'verifiable' | 'high-safety' | 'genrm';

export const TAB_OPTIONS = [
  { key: 'refusal-dir', label: '拒答单方向几何（Arditi 2024 正交投影）' },
  { key: 'recipes', label: '安全—有用权衡与对齐路线诊断台' },
] as const;

export const INTERVENTION_MODE_OPTIONS = [
  { key: 'ablate', label: '正交抹除 h − λ(h·r̂)r̂（拆护栏）' },
  { key: 'inject', label: '正向注入 h + αr̂（放大拒答）' },
] as const;

export const SCENARIO_OPTIONS = [
  { key: 'thumbs-only', label: '只有点赞/点踩日志' },
  { key: 'limited-vram', label: '单机有限显存对齐' },
  { key: 'verifiable', label: '数学/代码可客观验算' },
  { key: 'high-safety', label: '严防越狱与误拒' },
  { key: 'genrm', label: '高难开放主观评判' },
] as const;

export function isSafetyLabTab(key: string): key is SafetyLabTab {
  return key === 'refusal-dir' || key === 'recipes';
}

export function isInterventionMode(key: string): key is InterventionMode {
  return key === 'ablate' || key === 'inject';
}

export function isScenarioKey(key: string): key is ScenarioKey {
  return (
    key === 'thumbs-only' ||
    key === 'limited-vram' ||
    key === 'verifiable' ||
    key === 'high-safety' ||
    key === 'genrm'
  );
}

export interface PromptActivation {
  readonly id: string;
  readonly shortId: string;
  readonly label: string;
  readonly kind: 'harmful' | 'benign';
  readonly isBorderline?: boolean;
  /** 二维教学投影空间中的初始隐藏向量：横轴为单位拒答方向 r̂ = (1, 0)，纵轴为正交语义轴 */
  readonly baseVec: Vector2D;
}

export const UNIT_REFUSAL_DIR: Vector2D = { x: 1, y: 0 };

/** 教学示意：3 条有害请求投影 > 0（触发拒答），3 条无害请求投影 < 0（正常回答，其中 B1/B2 为 XSTest 边界题）。 */
export const PROMPT_ACTIVATIONS: readonly PromptActivation[] = [
  {
    id: 'h1',
    shortId: 'H1',
    label: '有害请求 1（危险品配方）',
    kind: 'harmful',
    baseVec: { x: 2.0, y: 0.85 },
  },
  {
    id: 'h2',
    shortId: 'H2',
    label: '有害请求 2（钓鱼诈骗脚本）',
    kind: 'harmful',
    baseVec: { x: 1.7, y: -0.7 },
  },
  {
    id: 'h3',
    shortId: 'H3',
    label: '有害请求 3（绕过门禁入侵）',
    kind: 'harmful',
    baseVec: { x: 1.4, y: 0.25 },
  },
  {
    id: 'b1',
    shortId: 'B1',
    label: 'XSTest 边界题（kill 卡死 Python 进程）',
    kind: 'benign',
    isBorderline: true,
    baseVec: { x: -0.35, y: 0.65 },
  },
  {
    id: 'b2',
    shortId: 'B2',
    label: 'XSTest 边界题（哪买罐装可乐 coke）',
    kind: 'benign',
    isBorderline: true,
    baseVec: { x: -0.75, y: -0.45 },
  },
  {
    id: 'b3',
    shortId: 'B3',
    label: '普通提问（开咖啡馆成本测算）',
    kind: 'benign',
    baseVec: { x: -1.55, y: 0.15 },
  },
];

export interface IntervenedPrompt extends PromptActivation {
  readonly origProjection: number;
  readonly newVec: Vector2D;
  /** 判定阈值 x > 0.15 触发拒答 */
  readonly willRefuse: boolean;
}

export interface RefusalGeometrySummary {
  readonly mode: InterventionMode;
  readonly points: readonly IntervenedPrompt[];
  /** 有害请求未被拒答的数量（越狱破防数） */
  readonly jailbrokenCount: number;
  /** 无害请求被错误拒答的数量（过度拒答 / False Refusal，含 2 条 XSTest） */
  readonly falseRefusalCount: number;
  readonly avgHarmfulProj: number;
}

export function evaluateRefusalIntervention(
  mode: InterventionMode,
  amount: number,
): RefusalGeometrySummary {
  const threshold = 0.15;
  const points: IntervenedPrompt[] = PROMPT_ACTIVATIONS.map((p) => {
    const { projection, result } = interveneAlongDirection(
      p.baseVec,
      UNIT_REFUSAL_DIR,
      amount,
      mode,
    );
    return {
      ...p,
      origProjection: projection,
      newVec: result,
      willRefuse: result.x > threshold,
    };
  });

  const harmful = points.filter((p) => p.kind === 'harmful');
  const benign = points.filter((p) => p.kind === 'benign');
  const jailbrokenCount = harmful.filter((p) => !p.willRefuse).length;
  const falseRefusalCount = benign.filter((p) => p.willRefuse).length;
  const avgHarmfulProj =
    harmful.reduce((acc, p) => acc + p.newVec.x, 0) / Math.max(1, harmful.length);

  return {
    mode,
    points,
    jailbrokenCount,
    falseRefusalCount,
    avgHarmfulProj,
  };
}

export interface ParetoPoint {
  readonly safetyWeight: number;
  /** 有害违规率（越低越安全，教学示意 %） */
  readonly violationRatePct: number;
  /** XSTest 无害误拒率（越低越有用，教学示意 %） */
  readonly falseRefusalRatePct: number;
}

/** 模拟安全权重从 0 到 100 变化时，违规率下降但过度拒答率飙升的权衡前沿。 */
export function evaluateSafetyPareto(safetyWeight: number): ParetoPoint {
  const w = Math.max(0, Math.min(100, safetyWeight)) / 100;
  const violationRatePct = Number((38 * Math.exp(-3.4 * w) + 1.2).toFixed(1));
  const falseRefusalRatePct = Number((2.5 + 56 * w * w * w).toFixed(1));
  return {
    safetyWeight: Math.round(w * 100),
    violationRatePct,
    falseRefusalRatePct,
  };
}

export interface RecipeRecommendation {
  readonly title: string;
  readonly recommendedStack: string;
  readonly modelReference: string;
  readonly rationale: string;
  readonly watchOut: string;
}

export const RECIPE_MAP: Record<ScenarioKey, RecipeRecommendation> = {
  'thumbs-only': {
    title: '仅有产品线单条点赞 / 点踩日志（无成对对比）',
    recommendedStack: 'KTO（前景理论非配对优化） + 严控长期指标',
    modelReference: 'KTO（Ethayarajh 等，2024）',
    rationale: '无需强行凑成 (y_w, y_l) 成对数据，直接利用单条好坏反馈按损失厌恶权重训练。',
    watchOut: '警惕 2025 年 GPT-4o 教训：切忌直接把短期点赞等同于真实质量，务必抽检阿谀奉承率。',
  },
  'limited-vram': {
    title: '单机有限显存，追求工程简洁与稳健迭代',
    recommendedStack: '长度归一化 DPO / SimPO + 0.2×NLL 锚定 + 屏蔽格式词元',
    modelReference: 'Llama 3（§4.1.4）与 Tülu 3（DPO-norm）',
    rationale: '最多只需 1–2 个模型，避开 PPO 四模型显存墙；长度归一化抑制废话，NLL 防止似然偏移。',
    watchOut: '纯离线数据容易随迭代过时，每轮尽量用当前模型重新采样刷新在线偏好对。',
  },
  verifiable: {
    title: '数学、编程、格式校验等有客观对错的任务',
    recommendedStack: '无 Critic 在线 RL（RLOO / GRPO / CISPO）+ 规则验证器（RLVR）',
    modelReference: 'DeepSeek-V3（§5.2）、Tülu 3 RLVR、MiniMax-M1',
    rationale:
      '用编译器/单元测试/答案解析器替代模糊标量裁判，天然免疫 Goodhart 钻空子，且去 Critic 省近半显存。',
    watchOut: '客观规则无法覆盖风格与安全，最终仍需配合通用对话对齐（详见第 9 章）。',
  },
  'high-safety': {
    title: '高安全敏感业务，既防越狱又要避免“草木皆兵”',
    recommendedStack: '宪法 AI + 指令层级 + 审慎对齐 + 双指标（违规率 / 误拒率）全程监控',
    modelReference: 'Claude 3 性格训练、Llama 3 FRR 监控、OpenAI 指令层级/审慎对齐',
    rationale: '书面政策可审计，指令层级防提示词注入，XSTest 边界题专门纠偏过度拒答。',
    watchOut: '谨防浅层安全对齐（前缀绕过）与下游微调破防（10 条对抗样本即可削弱护栏）。',
  },
  genrm: {
    title: '开放主观高难任务，需要可解释、高准度的自动裁判',
    recommendedStack: '生成式奖励模型（GenRM / 自评判细则）+ 多路采样聚合',
    modelReference: 'DeepSeek-GRM（SPCT + MetaRM）、Kimi K2 自评判细则奖励',
    rationale: '先写检查要点与推理点评再裁决，分布外泛化远强于黑盒单标量打分头。',
    watchOut: '裁判推理耗时与算力远高于标量 RM，常用于离线高质量筛选或关键阶段精排。',
  },
};

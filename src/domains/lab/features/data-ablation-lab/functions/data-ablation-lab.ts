export type TargetGoal = 'balanced' | 'math' | 'chat';

export const TARGET_GOALS = [
  { key: 'balanced', label: '通用均衡模型' },
  { key: 'math', label: '偏重数学与学科推理' },
  { key: 'chat', label: '中文日常与客服对话' },
] as const;

export const BUDGET_MODES = [
  { key: 'fair', label: '严格控制相同预算（均 100 亿词元）' },
  { key: 'confounded', label: '混入双倍预算对照 E（200 亿词元）' },
] as const;

export type BudgetMode = 'fair' | 'confounded';

export interface AblationRun {
  readonly key: string;
  readonly name: string;
  readonly pipeline: string;
  readonly tokensB: number;
  readonly valLoss: number;
  readonly mathAcc: number;
  readonly zhReadAcc: number;
  readonly chatScore: number;
  readonly confounded: boolean;
}

/**
 * 教学示意对照实验数据（全部为教学示意数值）：
 * 演示固定模型结构与预算下如何比较清洗、去重、教育过滤与均衡配比，
 * 以及如果不控制预算（方案 E）会如何误导数据决策。
 */
export const ABLATION_RUNS = [
  {
    key: 'A',
    name: '实验 A',
    pipeline: '基础清洗',
    tokensB: 10,
    valLoss: 2.85,
    mathAcc: 32,
    zhReadAcc: 61,
    chatScore: 62,
    confounded: false,
  },
  {
    key: 'B',
    name: '实验 B',
    pipeline: '清洗 + 去重',
    tokensB: 10,
    valLoss: 2.71,
    mathAcc: 35,
    zhReadAcc: 65,
    chatScore: 66,
    confounded: false,
  },
  {
    key: 'C',
    name: '实验 C',
    pipeline: '清洗 + 去重 + 严苛教育过滤',
    tokensB: 10,
    valLoss: 2.68,
    mathAcc: 41,
    zhReadAcc: 59,
    chatScore: 54,
    confounded: false,
  },
  {
    key: 'D',
    name: '实验 D',
    pipeline: '清洗 + 去重 + 教育与对话均衡',
    tokensB: 10,
    valLoss: 2.66,
    mathAcc: 39,
    zhReadAcc: 67,
    chatScore: 69,
    confounded: false,
  },
  {
    key: 'E',
    name: '实验 E（不公平）',
    pipeline: '仅基础清洗，但训练预算翻倍',
    tokensB: 20,
    valLoss: 2.69,
    mathAcc: 38,
    zhReadAcc: 64,
    chatScore: 65,
    confounded: true,
  },
] as const satisfies readonly AblationRun[];

export function isTargetGoal(key: string): key is TargetGoal {
  return key === 'balanced' || key === 'math' || key === 'chat';
}

export function isBudgetMode(key: string): key is BudgetMode {
  return key === 'fair' || key === 'confounded';
}

export function visibleRuns(mode: BudgetMode): readonly AblationRun[] {
  return mode === 'fair' ? ABLATION_RUNS.filter((r) => !r.confounded) : ABLATION_RUNS;
}

/** 仅在严格同预算方案（A–D）中，按所选产品/评测目标挑出综合最匹配方案。 */
export function recommendedRunForGoal(goal: TargetGoal): AblationRun {
  if (goal === 'math') return ABLATION_RUNS[2]; // C: 数学 41% 最高
  if (goal === 'chat') return ABLATION_RUNS[3]; // D: 中文阅读 67%、对话 69% 最高
  return ABLATION_RUNS[3]; // D: 通用均衡（损失最低、三项无短板）
}

export function describeAblationChoice(goal: TargetGoal, mode: BudgetMode): string {
  const confoundNote =
    mode === 'confounded'
      ? ' 注意方案 E 只做了基础清洗，却因为多喂了一倍词元（200 亿 vs. 100 亿），验证损失和数学分都反超了方案 B——如果不固定训练预算，就会把“算力堆出来的分数”误归功于数据方案。'
      : ' 四组实验固定了完全相同的模型结构与 100 亿词元预算，因此分数差异可以归因到数据处理本身。';

  if (goal === 'math') {
    return `若目标偏重数学与学科推理，方案 C 的数学准确率最高（41%），代价是中文阅读降到 59%、对话流畅度跌到 54%；若不愿牺牲太多中文对话，方案 D（数学 39%、对话 69%）是更稳健的折中。${confoundNote}`;
  }
  if (goal === 'chat') {
    return `若目标是中文日常与客服对话，不能只看验证损失就选方案 C：严苛教育过滤把对话流畅度从 66% 拉低到 54%。方案 B（清洗加去重）和方案 D（教育与对话均衡，69%）明显更适合这一目标。${confoundNote}`;
  }
  return `对通用均衡模型，方案 B 相比方案 A 全面占优（去重几乎没有副作用）；方案 C 虽然把验证损失压到 2.68、数学拉到 41%，却损伤了中文阅读与对话；方案 D 通过均衡配比在各项指标间取得最佳平衡。${confoundNote}`;
}

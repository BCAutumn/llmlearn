import { compareTextJaccard } from '../../../shared/math/minhash-lsh';

export type ContaminationTab = 'ngram' | 'permutation';
export type PermScenario = 'clean' | 'contaminated' | 'non-exchangeable' | 'shuffled-leak';

export const CONTAMINATION_TABS = [
  { key: 'ngram', label: 'n-gram 去污盲区' },
  { key: 'permutation', label: '黑盒基础置换检验（Oren 2024）' },
] as const;

export const PERM_SCENARIOS = [
  { key: 'clean', label: '未污染（可交换成立）' },
  { key: 'contaminated', label: '原序污染（命中）' },
  { key: 'non-exchangeable', label: '假阳性：按题型排序' },
  { key: 'shuffled-leak', label: '漏检：打散改写泄露' },
] as const;

export function isContaminationTab(key: string): key is ContaminationTab {
  return key === 'ngram' || key === 'permutation';
}

export function isPermScenario(key: string): key is PermScenario {
  return (
    key === 'clean' ||
    key === 'contaminated' ||
    key === 'non-exchangeable' ||
    key === 'shuffled-leak'
  );
}

/** 一道经典小学数学风格英文测试题（教学示意题干，20 词）。 */
export const BENCHMARK_QUESTION =
  'Every day the farm ducks lay 16 eggs. Janet eats three for breakfast each morning and bakes muffins for friends.';

export interface LeakageVariant {
  readonly key: string;
  readonly label: string;
  readonly text: string;
  readonly note: string;
}

export const LEAKAGE_VARIANTS = [
  {
    key: 'verbatim',
    label: '原题照抄',
    text: 'Every day the farm ducks lay 16 eggs. Janet eats three for breakfast each morning and bakes muffins for friends.',
    note: '逐字照抄：即使采用 13-gram 的较长窗口，也能检测到连续重合片段并予以剔除。',
  },
  {
    key: 'tweaked',
    label: '改人名与数字',
    text: 'Every day the farm hens lay 18 eggs. Maria eats four for breakfast each morning and bakes muffins for friends.',
    note: '替换人名、动物和两个数字后：5-gram 仍能命中后半句，但窗口放宽到 13-gram 时连续重合归零、未能拦下。',
  },
  {
    key: 'rephrased',
    label: '换种说法改写',
    text: 'Every morning Janet gathers sixteen fresh eggs from her ducks, uses three for breakfast, and turns some into muffins.',
    note: 'Yang 等（2023）研究的典型改写情形：语义和答案不变，仅换了表达方式，即使缩到 5-gram 字面重叠也降为 0。',
  },
  {
    key: 'translated',
    label: '翻译成中文混入',
    text: '珍妮特的鸭子每天下十六个蛋，她每天早上吃掉三个，再拿一些给朋友烤松饼。',
    note: '跨语言翻译混入：英文测试集与中文训练集之间没有任何字面重合，但多语言模型仍可能跨语种迁移解题记忆。',
  },
] as const satisfies readonly LeakageVariant[];

export function checkNgramOverlap(variantKey: string, n: number) {
  const variant = LEAKAGE_VARIANTS.find((v) => v.key === variantKey) ?? LEAKAGE_VARIANTS[0];
  const res = compareTextJaccard(BENCHMARK_QUESTION, variant.text, n);
  return {
    variant,
    sharedCount: res.intersectionSize,
    totalTestNgrams: res.shinglesA.length,
    caught: res.intersectionSize > 0,
    sharedList: res.shared,
  };
}

/** 20 次随机打乱顺序的示意对数概率分布（均值约 -2.40），用于演示基础排名置换检验。 */
export const SHUFFLED_SCORES = [
  -2.55, -2.51, -2.49, -2.47, -2.45, -2.44, -2.43, -2.42, -2.41, -2.4, -2.39, -2.38, -2.37, -2.36,
  -2.35, -2.33, -2.31, -2.29, -2.27, -2.24,
] as const;

export function permutationSummary(scenario: PermScenario): {
  readonly canonicalScore: number;
  readonly rank: number;
  readonly total: number;
  readonly pValue: number;
  readonly explanation: string;
} {
  const configs: Record<PermScenario, { score: number; explanation: string }> = {
    clean: {
      score: -2.395,
      explanation:
        '题目彼此独立且模型从未见过该文件：原始顺序落在随机点群中间（p 远大于 0.05），没有发现原序污染证据。',
    },
    contaminated: {
      score: -2.14,
      explanation:
        '模型在预训练时连同文件原始顺序一起读过：原始顺序得分显著高于 20 次随机打乱（p < 0.05），在可交换性成立前提下提供严格有限样本统计证据。',
    },
    'non-exchangeable': {
      score: -2.19,
      explanation:
        '假阳性警示！这份试卷按“十道加法 → 十道乘法 → 十道几何”分组排列。即便模型从未见过试卷，相邻题目主题连贯也会让原始顺序显得更顺口，破坏了可交换性前提，导致 p < 0.05 的误报。',
    },
    'shuffled-leak': {
      score: -2.375,
      explanation:
        '漏检警示！模型确实背过这些题，但它们是被打散、改写后分批混进训练集的。因为没有保留文件原顺序，原始顺序并不比随机打乱更眼熟（p > 0.05），顺序置换检验无法检出此类污染。',
    },
  };

  const picked = configs[scenario];
  const geCount = SHUFFLED_SCORES.filter((s) => s >= picked.score).length + 1;
  const total = SHUFFLED_SCORES.length + 1;
  return {
    canonicalScore: picked.score,
    rank: geCount,
    total,
    pValue: geCount / total,
    explanation: picked.explanation,
  };
}

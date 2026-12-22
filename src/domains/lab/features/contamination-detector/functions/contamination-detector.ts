import { compareTextJaccard } from '../../../shared/math/minhash-lsh';

export type ContaminationTab = 'ngram' | 'permutation';
export type PermScenario = 'clean' | 'contaminated';

export const CONTAMINATION_TABS = [
  { key: 'ngram', label: 'n-gram 去污盲区' },
  { key: 'permutation', label: '黑盒置换检验（Oren 2024）' },
] as const;

export const PERM_SCENARIOS = [
  { key: 'clean', label: '未污染模型（顺序无关）' },
  { key: 'contaminated', label: '已污染模型（记住原序）' },
] as const;

export function isContaminationTab(key: string): key is ContaminationTab {
  return key === 'ngram' || key === 'permutation';
}

export function isPermScenario(key: string): key is PermScenario {
  return key === 'clean' || key === 'contaminated';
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
    note: '逐字照抄：哪怕用 GPT-3 §4 那样的 13-gram 严格窗口，也能精准抓到连续重合片段并拦下。',
  },
  {
    key: 'tweaked',
    label: '改人名与数字',
    text: 'Every day the farm hens lay 18 eggs. Maria eats four for breakfast each morning and bakes muffins for friends.',
    note: '只改了动物、人名和两个数字：用 5-gram 还能抓到后半句，可窗口一拉到 13-gram，连续重合直接归零、瞬间漏网！',
  },
  {
    key: 'rephrased',
    label: '换种说法改写',
    text: 'Every morning Janet gathers sixteen fresh eggs from her ducks, uses three for breakfast, and turns some into muffins.',
    note: 'Yang 等（2023）展示的典型绕过手段：语义和答案丝毫未变，只是同义改写，哪怕缩到 5-gram 重叠也为 0，传统字符串去污彻底失明。',
  },
  {
    key: 'translated',
    label: '翻译成中文混入',
    text: '珍妮特的鸭子每天下十六个蛋，她每天早上吃掉三个，再拿一些给朋友烤松饼。',
    note: '跨语言翻译泄题：英文测试集与中文训练集零字面重叠，但多语言大模型仍能直接把背下来的解题路径迁移到英文考场。',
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

/** 20 次随机打乱顺序的示意对数概率分布（均值约 -2.40），用于直观呈现 Oren 等（2024）置换检验。 */
export const SHUFFLED_SCORES = [
  -2.55, -2.51, -2.49, -2.47, -2.45, -2.44, -2.43, -2.42, -2.41, -2.4, -2.39, -2.38, -2.37, -2.36,
  -2.35, -2.33, -2.31, -2.29, -2.27, -2.24,
] as const;

export function permutationSummary(scenario: PermScenario): {
  readonly canonicalScore: number;
  readonly rank: number;
  readonly total: number;
  readonly pValue: number;
} {
  const canonicalScore = scenario === 'clean' ? -2.395 : -2.14;
  const geCount = SHUFFLED_SCORES.filter((s) => s >= canonicalScore).length + 1;
  const total = SHUFFLED_SCORES.length + 1;
  return {
    canonicalScore,
    rank: geCount,
    total,
    pValue: geCount / total,
  };
}

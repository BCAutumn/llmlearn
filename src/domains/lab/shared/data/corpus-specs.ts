/**
 * 真实预训练语料的规模演变、领域构成与清洗漏斗数字。
 * 每条数字均来自对应论文或技术报告，供第 4 章多个交互实验与单元测试共享。
 */

export interface PretrainingScaleEntry {
  readonly key: string;
  readonly label: string;
  readonly year: number;
  /** 预训练词元总量，单位：万亿（T）。 */
  readonly tokensT: number;
  readonly note: string;
}

/** 2020–2024 年代表性模型与公开语料的词元规模演变。 */
export const PRETRAINING_SCALE_HISTORY = [
  {
    key: 'gpt3',
    label: 'GPT-3',
    year: 2020,
    tokensT: 0.3,
    note: 'Brown 等（2020）表 2.2：3000 亿词元',
  },
  {
    key: 'chinchilla',
    label: 'Chinchilla',
    year: 2022,
    tokensT: 1.4,
    note: 'Hoffmann 等（2022）：1.4 万亿词元',
  },
  {
    key: 'llama1',
    label: 'LLaMA 1（65B）',
    year: 2023,
    tokensT: 1.4,
    note: 'Touvron 等（2023a）：7B/13B 用 1.0T，33B/65B 用 1.4T',
  },
  {
    key: 'llama2',
    label: 'Llama 2',
    year: 2023,
    tokensT: 2.0,
    note: 'Touvron 等（2023b）：2.0 万亿词元',
  },
  {
    key: 'dolma',
    label: 'Dolma v1.6',
    year: 2024,
    tokensT: 3.059,
    note: 'Soldaini 等（2024）表 1：约 3.06 万亿 LLaMA 词元（开源语料）',
  },
  {
    key: 'deepseek-v3',
    label: 'DeepSeek-V3',
    year: 2024,
    tokensT: 14.8,
    note: 'DeepSeek-AI（2024）：14.8 万亿词元',
  },
  {
    key: 'fineweb',
    label: 'FineWeb',
    year: 2024,
    tokensT: 15.0,
    note: 'Penedo 等（2024）：96 个 Common Crawl 快照清洗出 15 万亿词元',
  },
  {
    key: 'llama3',
    label: 'Llama 3',
    year: 2024,
    tokensT: 15.6,
    note: 'Llama Team（2024）§3.1：超 15 万亿（约 15.6T）多语言词元',
  },
  {
    key: 'qwen25',
    label: 'Qwen2.5',
    year: 2024,
    tokensT: 18.0,
    note: 'Qwen Team（2024）：18 万亿词元',
  },
] as const satisfies readonly PretrainingScaleEntry[];

/** Epoch AI（Villalobos 等，2024 更新）估计的公开人类生成文本有效存量（单位：万亿词元）。 */
export const EPOCH_AI_HUMAN_TEXT_STOCK_T = {
  low90: 100,
  median: 300,
  high90: 1000,
  exhaustionWindow: '2026–2032',
} as const;

export interface CorpusSourceSlice {
  readonly key: string;
  readonly label: string;
  /** 占总语料或采样权重的比例（0 到 1）。 */
  readonly share: number;
  /** 简短数值说明，放在条形图右侧。 */
  readonly detail: string;
}

export interface CorpusCompositionSpec {
  readonly key: 'dolma' | 'llama1' | 'llama3';
  readonly label: string;
  readonly totalText: string;
  readonly basis: string;
  readonly sourceNote: string;
  readonly slices: readonly CorpusSourceSlice[];
}

/** 三份公开了构成的代表性语料：从“原始体积”到“按能力领域重配”。 */
export const CORPUS_COMPOSITIONS = [
  {
    key: 'dolma',
    label: 'Dolma v1.6（按体积）',
    totalText: '3.06T 词元',
    basis: '表 1 各数据源实际词元占比（LLaMA 分词）',
    sourceNote:
      'Soldaini 等（2024）ACL 终版表 1：网页一栏就占超过八成，书籍与维基百科合起来不到 0.4%。',
    slices: [
      { key: 'cc', label: '网页（Common Crawl）', share: 2479 / 3059, detail: '2,479B · 81.0%' },
      { key: 'code', label: '代码（The Stack）', share: 411 / 3059, detail: '411B · 13.4%' },
      { key: 'reddit', label: '社交讨论（Reddit）', share: 89 / 3059, detail: '89B · 2.9%' },
      { key: 'papers', label: '论文（peS2o）', share: 70 / 3059, detail: '70B · 2.3%' },
      { key: 'books', label: '公版书（Gutenberg）', share: 6.0 / 3059, detail: '6.0B · 0.2%' },
      { key: 'wiki', label: '维基百科', share: 4.3 / 3059, detail: '4.3B · 0.1%' },
    ],
  },
  {
    key: 'llama1',
    label: 'LLaMA 1（采样占比）',
    totalText: '1.4T 词元',
    basis: '表 1 训练采样比例（按来源划分）',
    sourceNote:
      'Touvron 等（2023a）表 1：两份网页来源（CommonCrawl + C4）合计 82%，书籍/维基/论文等小体量高质源被人为抬高了采样比重。',
    slices: [
      { key: 'cc', label: 'CommonCrawl', share: 0.67, detail: '67.0%' },
      { key: 'c4', label: 'C4 网页', share: 0.15, detail: '15.0%' },
      { key: 'github', label: 'GitHub 代码', share: 0.045, detail: '4.5%' },
      { key: 'wiki', label: '维基百科（20 语）', share: 0.045, detail: '4.5%' },
      { key: 'books', label: '书籍', share: 0.045, detail: '4.5%' },
      { key: 'arxiv', label: 'arXiv 论文', share: 0.025, detail: '2.5%' },
      { key: 'se', label: 'StackExchange', share: 0.02, detail: '2.0%' },
    ],
  },
  {
    key: 'llama3',
    label: 'Llama 3（按能力域）',
    totalText: '15T+ 词元',
    basis: '§3.1.2 最终配比（按知识与能力类别划分）',
    sourceNote:
      'Llama Team（2024）§3.1.2：到 2024 年，数据不再简单按网站归类，而是用分类器重标后再按能力配比——数学推理与代码合计已占 42%。',
    slices: [
      { key: 'general', label: '通用知识', share: 0.5, detail: '50%' },
      { key: 'math', label: '数学与推理', share: 0.25, detail: '25%' },
      { key: 'code', label: '代码', share: 0.17, detail: '17%' },
      { key: 'multi', label: '多语言', share: 0.08, detail: '8%' },
    ],
  },
] as const satisfies readonly CorpusCompositionSpec[];

export type CorpusCompositionKey = (typeof CORPUS_COMPOSITIONS)[number]['key'];

export interface FunnelStage {
  readonly key: string;
  readonly label: string;
  readonly tokensT: number;
  readonly note: string;
}

/** FineWeb 清洗与筛选漏斗的主要阶段量级（Penedo 等，2024）。 */
export const FINEWEB_FUNNEL_STAGES = [
  {
    key: 'base',
    label: '正文抽取 + 语言与基础过滤后',
    tokensT: 36,
    note: '从 96 个快照的原始 WARC 网页经 Trafilatura 抽取、URL 黑名单、fastText 英文识别（≥0.65）与 Gopher 基础规则后剩约 36T 词元。',
  },
  {
    key: 'dedup',
    label: '单快照 MinHash 去重后',
    tokensT: 20,
    note: '在每个快照内部做 5-gram MinHash 近似去重，删掉约 44% 重复网页，剩约 20T 词元。',
  },
  {
    key: 'fineweb',
    label: 'C4 + 自定义规则过滤（FineWeb）',
    tokensT: 15,
    note: '再去掉短碎行、无标点模板与低质结构，得到 15T 词元（约 44 TB）的 FineWeb 正式语料。',
  },
  {
    key: 'edu',
    label: '教育分类器 ≥ 3 分（FineWeb-Edu）',
    tokensT: 1.3,
    note: '用大模型标注蒸馏出的教育分类器精筛，仅保留不到原 FineWeb 一成（1.3T），却大幅拉高 MMLU 与 ARC 成绩。',
  },
] as const satisfies readonly FunnelStage[];

export interface DialectRemovalRate {
  readonly key: string;
  readonly label: string;
  readonly removedRatio: number;
}

/** Dodge 等（2021）对 C4 脏词黑名单的审计：不同英语方言文档的删除比例。 */
export const C4_BLOCKLIST_REMOVAL_RATES = [
  { key: 'aae', label: '非裔美国人英语（AAE）', removedRatio: 0.42 },
  { key: 'hisp', label: '西裔相关英语（Hisp）', removedRatio: 0.32 },
  { key: 'other', label: '其他英语方言', removedRatio: 0.072 },
  { key: 'wae', label: '白人主流英语（WAE）', removedRatio: 0.062 },
] as const satisfies readonly DialectRemovalRate[];

/** GPT-3 表 2.2 的原始体积、采样权重与训练轮次（供 4.5 节复用）。 */
export const GPT3_MIX_TABLE = [
  { key: 'cc', label: 'Common Crawl（过滤后）', tokensB: 410, weight: 0.6, paperEpochs: 0.44 },
  { key: 'webtext2', label: 'WebText2', tokensB: 19, weight: 0.22, paperEpochs: 2.9 },
  { key: 'books1', label: 'Books1', tokensB: 12, weight: 0.08, paperEpochs: 1.9 },
  { key: 'books2', label: 'Books2', tokensB: 55, weight: 0.08, paperEpochs: 0.43 },
  { key: 'wiki', label: 'Wikipedia', tokensB: 3, weight: 0.03, paperEpochs: 3.4 },
] as const;

/** 计算按 1 年读完 50 本（每本约 10 万词元）估算，读完指定万亿词元需要多少万年。 */
export function humanReadingYears(tokensT: number, tokensPerYear = 5_000_000): number {
  return (tokensT * 1e12) / tokensPerYear;
}

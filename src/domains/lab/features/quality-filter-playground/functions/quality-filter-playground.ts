import { formatPercent } from '../../../../../design-system/viz/format';

export type FilterStrategy = 'c4' | 'gopher' | 'edu';

export const FILTER_STRATEGIES = [
  { key: 'c4', label: 'C4 规则筛子' },
  { key: 'gopher', label: 'Gopher 规则筛子' },
  { key: 'edu', label: '教育分类器打分' },
] as const;

export interface SampleWebDoc {
  readonly key: string;
  readonly title: string;
  readonly shortLabel: string;
  readonly kind: 'valuable' | 'noise';
  readonly excerpt: string;
  /** C4 规则判定结果与原因（null 表示通过）。 */
  readonly c4RejectReason: string | null;
  /** Gopher 规则判定结果与原因（null 表示通过）。 */
  readonly gopherRejectReason: string | null;
  /** 示意教育价值分（0–5 分制，对照 FineWeb-Edu 打分体系）。 */
  readonly eduScore: number;
  readonly eduComment: string;
}

/**
 * 10 条教学示意网页样本：特意让优质文本与低质/错误文本的教育分存在重叠，
 * 避免“找到某一个魔法阈值即可 100% 完美区分”的错觉。
 */
export const SAMPLE_WEB_DOCS = [
  {
    key: 'physics',
    title: '科普文章：牛顿冷却定律',
    shortLabel: '科普文章',
    kind: 'valuable',
    excerpt:
      '一杯热水放在室温下，降温速率与它和环境的温差成正比。刚开始凉得最快，越接近室温降温越慢。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 4.5,
    eduComment: '概念清晰、推理完整',
  },
  {
    key: 'python-tut',
    title: '编程教程：字典计数示例',
    shortLabel: '编程教程',
    kind: 'valuable',
    excerpt: '统计词频最直观的写法是用花括号建表：counts = {}，遍历每个词后把对应计数加一。',
    c4RejectReason: '页面含花括号 {（C4 整页删）',
    gopherRejectReason: null,
    eduScore: 4.2,
    eduComment: '教学价值高的代码讲解',
  },
  {
    key: 'eli5',
    title: '科普问答：为什么天空是蓝色的？',
    shortLabel: '科普问答',
    kind: 'valuable',
    excerpt:
      '太阳光由不同波长的光混合而成。蓝光波长较短，撞上空气分子更容易向四面八方散射，因此晴朗天空呈蓝色。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 3.9,
    eduComment: '通俗解释因果机制',
  },
  {
    key: 'poem',
    title: '现代诗与歌词摘录',
    shortLabel: '现代诗',
    kind: 'valuable',
    excerpt: '风从海面吹过码头\n灯塔在雾里一明一灭\n远处汽笛拉长了夜色',
    c4RejectReason: '各行缺少结尾标点（被删行后不足 3 句）',
    gopherRejectReason: null,
    eduScore: 2.6,
    eduComment: '文学创作，不像教科书',
  },
  {
    key: 'forum-debug',
    title: '论坛真实排障帖（口语但实用）',
    shortLabel: '论坛排障帖',
    kind: 'valuable',
    excerpt:
      '折腾半天终于搞明白为啥导入报错了：先查一下是不是在项目目录里建了个同名文件把官方库盖住了，改个名立马就好。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 2.2,
    eduComment: '口语化经验帖，教学腔弱但实用',
  },
  {
    key: 'misleading-textbook',
    title: '教材腔但事实写反的错误科普',
    shortLabel: '事实错误的教材腔页',
    kind: 'noise',
    excerpt:
      '本节复习热学基础：水的比热容比沙土大，因此吸收相同热量时海水升温更快，这也是海边昼夜温差较大的根本原因。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 3.6,
    eduComment: '行文像教材获高分，但核心物理结论写反',
  },
  {
    key: 'seo-spam',
    title: '语法工整的 SEO 营销水文',
    shortLabel: 'SEO 营销水文',
    kind: 'noise',
    excerpt:
      '选购家用咖啡机时，品牌口碑非常重要。市面上有很多优秀的产品可供挑选，大家可以根据预算对比后再做决定。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 1.1,
    eduComment: '车轱辘话，信息密度低',
  },
  {
    key: 'truncated',
    title: '被截断的新闻聚合摘要',
    shortLabel: '截断新闻摘要',
    kind: 'noise',
    excerpt: '央行今日宣布下调存款准备金率...\n点击展开阅读全文...\n更多财经快讯请登录查看...',
    c4RejectReason: '残缺短句与结尾省略号',
    gopherRejectReason: '省略号结尾行 > 30%',
    eduScore: 1.2,
    eduComment: '内容残缺，缺少有效信息',
  },
  {
    key: 'bullets',
    title: '网站导航与菜单清单',
    shortLabel: '导航菜单清单',
    kind: 'noise',
    excerpt: '• 首页推荐\n• 今日热榜\n• 会员中心\n• 联系客服\n• 隐私政策',
    c4RejectReason: '行尾无标点且每行不足 5 词',
    gopherRejectReason: '项目符号开头行 > 90%',
    eduScore: 0.3,
    eduComment: '纯页面菜单噪声',
  },
  {
    key: 'js-banner',
    title: '浏览器报错与占位模板页',
    shortLabel: '报错占位页',
    kind: 'noise',
    excerpt: 'Please enable JavaScript to view this site. Lorem ipsum dolor sit amet.',
    c4RejectReason: '含 JavaScript 提示与 lorem ipsum',
    gopherRejectReason: '正文不足 50 词',
    eduScore: 0.1,
    eduComment: '纯模板故障页',
  },
] as const satisfies readonly SampleWebDoc[];

export function isFilterStrategy(key: string): key is FilterStrategy {
  return key === 'c4' || key === 'gopher' || key === 'edu';
}

export interface FilterDecision {
  readonly kept: boolean;
  readonly reason: string;
}

export function evaluateDoc(
  doc: SampleWebDoc,
  strategy: FilterStrategy,
  eduThreshold: number,
): FilterDecision {
  if (strategy === 'c4') {
    return doc.c4RejectReason === null
      ? { kept: true, reason: '通过 C4 全部格式规则' }
      : { kept: false, reason: doc.c4RejectReason };
  }
  if (strategy === 'gopher') {
    return doc.gopherRejectReason === null
      ? { kept: true, reason: '通过 Gopher 统计规则' }
      : { kept: false, reason: doc.gopherRejectReason };
  }
  const kept = doc.eduScore >= eduThreshold;
  return {
    kept,
    reason: `教育分 ${doc.eduScore.toFixed(1)}（${doc.eduComment}）`,
  };
}

export interface FilterSummary {
  readonly keptTotal: number;
  readonly keptValuable: number;
  readonly totalValuable: number;
  readonly leakedNoise: number;
  readonly falseDrops: number;
  readonly precision: number;
  readonly recall: number;
  readonly droppedValuableLabels: readonly string[];
  readonly leakedNoiseLabels: readonly string[];
}

export function summarizeDecisions(strategy: FilterStrategy, eduThreshold: number): FilterSummary {
  let keptTotal = 0;
  let keptValuable = 0;
  let totalValuable = 0;
  let leakedNoise = 0;
  let falseDrops = 0;
  const droppedValuableLabels: string[] = [];
  const leakedNoiseLabels: string[] = [];

  for (const doc of SAMPLE_WEB_DOCS) {
    const decision = evaluateDoc(doc, strategy, eduThreshold);
    if (doc.kind === 'valuable') totalValuable++;
    if (decision.kept) {
      keptTotal++;
      if (doc.kind === 'valuable') keptValuable++;
      else {
        leakedNoise++;
        leakedNoiseLabels.push(`${doc.shortLabel}（${doc.eduScore.toFixed(1)} 分）`);
      }
    } else if (doc.kind === 'valuable') {
      falseDrops++;
      droppedValuableLabels.push(`${doc.shortLabel}（${doc.eduScore.toFixed(1)} 分）`);
    }
  }

  return {
    keptTotal,
    keptValuable,
    totalValuable,
    leakedNoise,
    falseDrops,
    precision: keptTotal === 0 ? 1 : keptValuable / keptTotal,
    recall: totalValuable === 0 ? 0 : keptValuable / totalValuable,
    droppedValuableLabels,
    leakedNoiseLabels,
  };
}

/** 根据实际筛选结果动态拼出解说，确保读数与卡片列表在任何门槛下完全一致。 */
export function describeFilterSummary(
  strategy: FilterStrategy,
  eduThreshold: number,
  summary: FilterSummary,
): string {
  const prText = `精确率 ${formatPercent(summary.precision, 1)}（留下的里有多少是真的好内容），召回率 ${formatPercent(summary.recall, 1)}（所有好内容里保住了多少）。`;
  if (strategy === 'c4') {
    return `${prText} C4 的硬规则筛掉了带花括号的编程教程和无行尾标点的现代诗，却放过了语法工整的 SEO 水文和事实写反的教材腔文章。`;
  }
  if (strategy === 'gopher') {
    return `${prText} Gopher 改用统计比例，保住了全部 5 篇好样本，但依然拦不住格式工整的水文和事实写反的文章。`;
  }
  const droppedPart =
    summary.droppedValuableLabels.length === 0
      ? '全部 5 篇好样本都留了下来'
      : `被淘汰的好样本包括：${summary.droppedValuableLabels.join('、')}`;
  const leakedPart =
    summary.leakedNoiseLabels.length === 0
      ? '漏网噪声已降为 0 篇'
      : `仍漏进的噪声/错误页包括：${summary.leakedNoiseLabels.join('、')}`;
  return `门槛设为 ≥ ${eduThreshold.toFixed(1)} 分：${prText} ${droppedPart}；${leakedPart}。注意优质样本与高分错误页的分数存在重叠，没有任何单一阈值能同时做到 100% 精确率与 100% 召回率。`;
}

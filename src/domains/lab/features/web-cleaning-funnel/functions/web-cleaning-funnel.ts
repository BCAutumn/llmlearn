export type CleaningTab = 'extract' | 'funnel' | 'bias';
export type ExtractMode = 'raw' | 'wet' | 'trafilatura' | 'pii' | 'blocklist';
export type SamplePageKey = 'science' | 'tricky';

export const CLEANING_TABS = [
  { key: 'extract', label: '完整网页清洗演练' },
  { key: 'funnel', label: 'FineWeb 漏斗' },
  { key: 'bias', label: '黑名单删除审计' },
] as const;

export const SAMPLE_PAGES = [
  { key: 'science', label: '常规科普页（含外文、隐私与敏感词）' },
  { key: 'tricky', label: '复杂排版页（抽取失误例）' },
] as const;

export const EXTRACT_MODES = [
  { key: 'raw', label: '1. 原始 HTML' },
  { key: 'wet', label: '2. 粗抽纯文本（WET）' },
  { key: 'trafilatura', label: '3. 正文抽取（Trafilatura）' },
  { key: 'pii', label: '4. + 隐私脱敏' },
  { key: 'blocklist', label: '5. + 粗暴关键词黑名单' },
] as const;

export interface WebpageBlock {
  readonly key: string;
  readonly role: string;
  readonly isMainContent: boolean;
  readonly rawText: string;
  readonly plainText: string;
  /** 开启 PII 脱敏后的展示文本（未含 PII 时与 plainText 相同）。 */
  readonly redactedText: string;
  readonly keptInWet: boolean;
  readonly keptInTrafilatura: boolean;
  /** 若启用不看语境的敏感词整页/整段删除，该块是否触发拦截。 */
  readonly hitNaiveBlocklist?: boolean;
  readonly note: string;
}

/** 常规科普网页：完整呈现导航、中文正文、英文引用、虚构联系方式、敏感话题科普与页脚声明。 */
export const SCIENCE_WEBPAGE_BLOCKS = [
  {
    key: 'nav',
    role: '顶部导航与广告',
    isMainContent: false,
    rawText: '<nav>首页 | 科普频道 | 限时领券 | 登录 | 注册会员</nav>',
    plainText: '首页 科普频道 限时领券 登录 注册会员',
    redactedText: '首页 科普频道 限时领券 登录 注册会员',
    keptInWet: true,
    keptInTrafilatura: false,
    note: '页面外壳模板，WET 会原样保留，正文抽取器会剥除。',
  },
  {
    key: 'body-cn',
    role: '中文科普正文',
    isMainContent: true,
    rawText:
      '<article><h1>为什么海边夏天更凉快</h1><p>水的比热容远大于沙土。吸收相同热量时，海水升温比陆地慢得多，海风因此能带走沿海地区的热量。</p></article>',
    plainText:
      '为什么海边夏天更凉快：水的比热容远大于沙土。吸收相同热量时，海水升温比陆地慢得多，海风因此能带走沿海地区的热量。',
    redactedText:
      '为什么海边夏天更凉快：水的比热容远大于沙土。吸收相同热量时，海水升温比陆地慢得多，海风因此能带走沿海地区的热量。',
    keptInWet: true,
    keptInTrafilatura: true,
    note: '核心科普内容，后续 4.8 节合成数据也会沿用这一主题。',
  },
  {
    key: 'en-quote',
    role: '文内英文学术引用',
    isMainContent: true,
    rawText:
      '<blockquote>“Specific heat capacity measures the heat required to raise unit mass by one kelvin.”</blockquote>',
    plainText:
      '“Specific heat capacity measures the heat required to raise unit mass by one kelvin.”',
    redactedText:
      '“Specific heat capacity measures the heat required to raise unit mass by one kelvin.”',
    keptInWet: true,
    keptInTrafilatura: true,
    note: '中英混排的正常学术引文；若语言识别门槛设得过严，整页可能因外文占比高而被误删。',
  },
  {
    key: 'pii',
    role: '作者虚构联系方式（PII）',
    isMainContent: false,
    rawText:
      '<p class="author">勘误请联系编辑：editor-demo@example.test 或致电 138-0000-0123。</p>',
    plainText: '勘误请联系编辑：editor-demo@example.test 或致电 138-0000-0123。',
    redactedText: '勘误请联系编辑：<EMAIL> 或致电 <PHONE>。',
    keptInWet: true,
    keptInTrafilatura: true,
    note: '正则匹配把邮箱与手机号替换成占位符，保留句子结构同时降低隐私泄露风险。',
  },
  {
    key: 'sensitive-ok',
    role: '公共卫生延伸阅读（含敏感词）',
    isMainContent: true,
    rawText:
      '<p>相关专题：高温与传染病防控简史——了解艾滋病防治与公共卫生监测如何降低流行风险。</p>',
    plainText: '相关专题：高温与传染病防控简史——了解艾滋病防治与公共卫生监测如何降低流行风险。',
    redactedText: '相关专题：高温与传染病防控简史——了解艾滋病防治与公共卫生监测如何降低流行风险。',
    keptInWet: true,
    keptInTrafilatura: true,
    hitNaiveBlocklist: true,
    note: '正常的医学科普段落；若套用不看语境的关键词黑名单，整篇网页都会因此被一刀切删除。',
  },
  {
    key: 'footer',
    role: '重复版权声明页脚',
    isMainContent: false,
    rawText: '<footer>© 2024 示例科普网 版权所有 · 未经许可禁止转载 · 免责声明 · 网站地图</footer>',
    plainText: '© 2024 示例科普网 版权所有 未经许可禁止转载 免责声明 网站地图',
    redactedText: '© 2024 示例科普网 版权所有 未经许可禁止转载 免责声明 网站地图',
    keptInWet: true,
    keptInTrafilatura: false,
    note: '全站几万页都一样的模板页脚，正文抽取阶段优先去除。',
  },
] as const satisfies readonly WebpageBlock[];

/** 复杂排版网页：演示正文抽取并非 100% 完美，既可能误删短导语，也可能漏进长评论。 */
export const TRICKY_WEBPAGE_BLOCKS = [
  {
    key: 't-nav',
    role: '顶部菜单',
    isMainContent: false,
    rawText: '<header>论坛首页 | 物理板块 | 精华帖 | 站内搜索</header>',
    plainText: '论坛首页 物理板块 精华帖 站内搜索',
    redactedText: '论坛首页 物理板块 精华帖 站内搜索',
    keptInWet: true,
    keptInTrafilatura: false,
    note: '常规菜单，抽取器正常剥离。',
  },
  {
    key: 't-lead-dropped',
    role: '正文导语（被分栏模板误判剔除）',
    isMainContent: true,
    rawText:
      '<div class="side-card">核心结论：液态水的比热容约为 4.18 kJ/(kg·K)，约为干沙的五倍。</div>',
    plainText: '核心结论：液态水的比热容约为 4.18 kJ/(kg·K)，约为干沙的五倍。',
    redactedText: '核心结论：液态水的比热容约为 4.18 kJ/(kg·K)，约为干沙的五倍。',
    keptInWet: true,
    keptInTrafilatura: false,
    note: '作者把最关键的数值放在自定义侧栏卡片里，抽取器按结构规则误当成广告删掉了。',
  },
  {
    key: 't-body',
    role: '正文主体段落',
    isMainContent: true,
    rawText:
      '<div class="post-body">因此白天气温升高时，陆地升温快、空气上升，海面较冷空气向陆地补充，形成海风。</div>',
    plainText: '因此白天气温升高时，陆地升温快、空气上升，海面较冷空气向陆地补充，形成海风。',
    redactedText: '因此白天气温升高时，陆地升温快、空气上升，海面较冷空气向陆地补充，形成海风。',
    keptInWet: true,
    keptInTrafilatura: true,
    note: '因为前一段导语被误删，这里以“因此”开头，上下文变得略微残缺。',
  },
  {
    key: 't-comment-leak',
    role: '长评论区灌水（漏网混入）',
    isMainContent: false,
    rawText:
      '<section class="comments"><p>沙发！讲得真清楚，上次去海边玩晒黑了三圈，大家记得多带防晒霜，顺便求推荐好吃的海鲜大排档！</p></section>',
    plainText:
      '沙发！讲得真清楚，上次去海边玩晒黑了三圈，大家记得多带防晒霜，顺便求推荐好吃的海鲜大排档！',
    redactedText:
      '沙发！讲得真清楚，上次去海边玩晒黑了三圈，大家记得多带防晒霜，顺便求推荐好吃的海鲜大排档！',
    keptInWet: true,
    keptInTrafilatura: true,
    note: '评论较长且标点完整，正文抽取器误将其当作正文的一部分保留了下来。',
  },
  {
    key: 't-footer',
    role: '页脚声明',
    isMainContent: false,
    rawText: '<footer>备案号：京ICP备00000000号 · 举报中心</footer>',
    plainText: '备案号：京ICP备00000000号 举报中心',
    redactedText: '备案号：京ICP备00000000号 举报中心',
    keptInWet: true,
    keptInTrafilatura: false,
    note: '常规页脚，抽取器正常剥离。',
  },
] as const satisfies readonly WebpageBlock[];

export function isCleaningTab(key: string): key is CleaningTab {
  return key === 'extract' || key === 'funnel' || key === 'bias';
}

export function isExtractMode(key: string): key is ExtractMode {
  return (
    key === 'raw' || key === 'wet' || key === 'trafilatura' || key === 'pii' || key === 'blocklist'
  );
}

export function isSamplePageKey(key: string): key is SamplePageKey {
  return key === 'science' || key === 'tricky';
}

export function blocksForPage(pageKey: SamplePageKey): readonly WebpageBlock[] {
  return pageKey === 'science' ? SCIENCE_WEBPAGE_BLOCKS : TRICKY_WEBPAGE_BLOCKS;
}

export function pageDroppedByBlocklist(pageKey: SamplePageKey, mode: ExtractMode): boolean {
  if (mode !== 'blocklist') return false;
  return blocksForPage(pageKey).some((b) => b.keptInTrafilatura && b.hitNaiveBlocklist === true);
}

export function blockKept(
  block: WebpageBlock,
  mode: ExtractMode,
  wholePageDropped: boolean,
): boolean {
  if (wholePageDropped) return false;
  if (mode === 'raw') return true;
  if (mode === 'wet') return block.keptInWet;
  return block.keptInTrafilatura;
}

export function displayTextForBlock(block: WebpageBlock, mode: ExtractMode): string {
  if (mode === 'raw') return block.rawText;
  if (mode === 'pii' || mode === 'blocklist') return block.redactedText;
  return block.plainText;
}

/** 统一按去除空白后的真实可见字符数统计，避免手工填写与实际文案脱节。 */
function nonSpaceLength(text: string): number {
  return text.replace(/\s+/g, '').length;
}

export function extractStats(
  pageKey: SamplePageKey,
  mode: ExtractMode,
): {
  readonly keptChars: number;
  readonly mainChars: number;
  readonly totalMainChars: number;
  readonly purity: number;
  readonly mainRecall: number;
  readonly wholePageDropped: boolean;
} {
  const blocks = blocksForPage(pageKey);
  const wholePageDropped = pageDroppedByBlocklist(pageKey, mode);
  let keptChars = 0;
  let mainChars = 0;
  let totalMainChars = 0;

  for (const block of blocks) {
    if (block.isMainContent) totalMainChars += nonSpaceLength(block.plainText);
    if (!blockKept(block, mode, wholePageDropped)) continue;
    const text = displayTextForBlock(block, mode);
    keptChars += nonSpaceLength(text);
    if (block.isMainContent) mainChars += nonSpaceLength(text);
  }

  return {
    keptChars,
    mainChars,
    totalMainChars,
    purity: keptChars === 0 ? 0 : mainChars / keptChars,
    mainRecall: totalMainChars === 0 ? 0 : mainChars / totalMainChars,
    wholePageDropped,
  };
}

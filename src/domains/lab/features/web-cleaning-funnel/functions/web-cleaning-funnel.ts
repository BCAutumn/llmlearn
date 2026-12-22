export type CleaningTab = 'extract' | 'funnel' | 'bias';
export type ExtractMode = 'raw' | 'wet' | 'trafilatura';

export const CLEANING_TABS = [
  { key: 'extract', label: '正文抽取对照' },
  { key: 'funnel', label: 'FineWeb 漏斗' },
  { key: 'bias', label: '黑名单误杀审计' },
] as const;

export const EXTRACT_MODES = [
  { key: 'raw', label: '原始 HTML' },
  { key: 'wet', label: '粗抽纯文本（WET）' },
  { key: 'trafilatura', label: '正文抽取（Trafilatura）' },
] as const;

export interface WebpageBlock {
  readonly key: string;
  readonly role: string;
  readonly isMainContent: boolean;
  readonly rawText: string;
  readonly plainText: string;
  readonly keptInWet: boolean;
  readonly keptInTrafilatura: boolean;
  readonly charCount: number;
}

/** 教学示意网页：同一张普通科普网页在原始 HTML、WET 粗抽和 Trafilatura 抽取下的留存情况。 */
export const MOCK_WEBPAGE_BLOCKS = [
  {
    key: 'nav',
    role: '顶部导航栏',
    isMainContent: false,
    rawText: '<nav>首页 | 科技 | 财经 | 登录 | 注册 | 订阅会员</nav>',
    plainText: '首页 科技 财经 登录 注册 订阅会员',
    keptInWet: true,
    keptInTrafilatura: false,
    charCount: 16,
  },
  {
    key: 'cookie',
    role: 'Cookie 弹窗',
    isMainContent: false,
    rawText: '<div class="banner">本网站使用 Cookie 以改善体验，继续浏览即表示同意隐私条款。</div>',
    plainText: '本网站使用 Cookie 以改善体验，继续浏览即表示同意隐私条款。',
    keptInWet: true,
    keptInTrafilatura: false,
    charCount: 31,
  },
  {
    key: 'body',
    role: '文章正文',
    isMainContent: true,
    rawText:
      '<article><h1>海水为什么是咸的</h1><p>雨水溶解了岩石里的钠离子和氯离子，经河流汇入海洋。海水蒸发时盐分留在海里，亿万年累积下来便形成今天的盐度。</p></article>',
    plainText:
      '海水为什么是咸的：雨水溶解了岩石里的钠离子和氯离子，经河流汇入海洋。海水蒸发时盐分留在海里，亿万年累积下来便形成今天的盐度。',
    keptInWet: true,
    keptInTrafilatura: true,
    charCount: 62,
  },
  {
    key: 'sidebar',
    role: '侧边广告推荐',
    isMainContent: false,
    rawText: '<aside>猜你喜欢：点击领取限时优惠券 · 热门榜单 1–10 · 立即下载 App</aside>',
    plainText: '猜你喜欢：点击领取限时优惠券 热门榜单 1–10 立即下载 App',
    keptInWet: true,
    keptInTrafilatura: false,
    charCount: 29,
  },
  {
    key: 'footer',
    role: '页脚版权',
    isMainContent: false,
    rawText: '<footer>© 2024 示例百科 版权所有 · 联系我们 · 免责声明 · 网站地图</footer>',
    plainText: '© 2024 示例百科 版权所有 联系我们 免责声明 网站地图',
    keptInWet: true,
    keptInTrafilatura: false,
    charCount: 27,
  },
] as const satisfies readonly WebpageBlock[];

export function isCleaningTab(key: string): key is CleaningTab {
  return key === 'extract' || key === 'funnel' || key === 'bias';
}

export function isExtractMode(key: string): key is ExtractMode {
  return key === 'raw' || key === 'wet' || key === 'trafilatura';
}

export function blockKept(block: WebpageBlock, mode: ExtractMode): boolean {
  if (mode === 'raw') return true;
  if (mode === 'wet') return block.keptInWet;
  return block.keptInTrafilatura;
}

export function extractStats(mode: ExtractMode): {
  readonly keptChars: number;
  readonly mainChars: number;
  readonly purity: number;
} {
  let keptChars = 0;
  let mainChars = 0;
  for (const block of MOCK_WEBPAGE_BLOCKS) {
    if (!blockKept(block, mode)) continue;
    const len = mode === 'raw' ? block.rawText.length : block.charCount;
    keptChars += len;
    if (block.isMainContent) mainChars += mode === 'raw' ? block.charCount : block.charCount;
  }
  return {
    keptChars,
    mainChars,
    purity: keptChars === 0 ? 0 : mainChars / keptChars,
  };
}

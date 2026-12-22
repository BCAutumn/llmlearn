import { runBpeTraining, type BpeStepSnapshot, type WeightedWord } from '../../../shared/math/bpe';

export type BpeTab = 'merge' | 'utf8';

export const BPE_TABS = [
  { key: 'merge', label: 'BPE 逐步合并演练' },
  { key: 'utf8', label: '中文 UTF-8 字节拆解' },
] as const;

export function isBpeTab(key: string): key is BpeTab {
  return key === 'merge' || key === 'utf8';
}

/** Sennrich 等（2015 §3.2）经典示例语料（保留原论文的词尾边界标记 </w>）。 */
const CLASSIC_WORDS: readonly WeightedWord[] = [
  { word: 'low', freq: 5, initialSymbols: ['l', 'o', 'w', '</w>'] },
  { word: 'lower', freq: 2, initialSymbols: ['l', 'o', 'w', 'e', 'r', '</w>'] },
  { word: 'newest', freq: 6, initialSymbols: ['n', 'e', 'w', 'e', 's', 't', '</w>'] },
  { word: 'widest', freq: 3, initialSymbols: ['w', 'i', 'd', 'e', 's', 't', '</w>'] },
];

export const MAX_BPE_STEPS = 8;

export const BPE_SNAPSHOTS: readonly BpeStepSnapshot[] = runBpeTraining(
  CLASSIC_WORDS,
  MAX_BPE_STEPS,
);

export const UTF8_EXAMPLES = [
  {
    key: 'zh',
    label: '纯中文：“语言模型”',
    text: '语言模型',
    note: '4 个汉字在 UTF-8 里会展开成 12 个字节（每字 3 字节）。如果词表里没学过这些汉字合并规则，4 个字就要占掉 12 个词元！',
  },
  {
    key: 'mix',
    label: '中英混合：“GPT-4 很强”',
    text: 'GPT-4很强',
    note: '英文字母和数字每个只占 1 字节，而紧跟其后的两个汉字各占 3 字节——这就是为什么偏向英文的字节级 BPE 对中文天然吃亏。',
  },
  {
    key: 'emoji',
    label: '带表情：“Hi😊”',
    text: 'Hi😊',
    note: '表情符号在 UTF-8 里占 4 个字节。因为字节级 BPE 的底表永远包含全部 256 种字节，哪怕从没见过的新表情也绝不会报“未知词 <unk>”。',
  },
] as const;

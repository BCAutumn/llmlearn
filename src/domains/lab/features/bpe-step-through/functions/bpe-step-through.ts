import {
  applyBpeMerges,
  runBpeTraining,
  type BpeEncodeStep,
  type BpeStepSnapshot,
  type WeightedWord,
} from '../../../shared/math/bpe';

export type BpeTab = 'merge' | 'encode' | 'utf8';

export const BPE_TABS = [
  { key: 'merge', label: '1. 训练：逐步合并' },
  { key: 'encode', label: '2. 使用：切分新词与中文对照' },
  { key: 'utf8', label: '3. 字节级：UTF-8 拆解' },
] as const;

export function isBpeTab(key: string): key is BpeTab {
  return key === 'merge' || key === 'encode' || key === 'utf8';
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

/** 用前 5 步学到的规则（es、est、est</w>、lo、low）逐步切分训练语料里从未出现过的新词 lowest。 */
export const UNSEEN_WORD_TRACE: readonly BpeEncodeStep[] = applyBpeMerges(
  ['l', 'o', 'w', 'e', 's', 't', '</w>'],
  BPE_SNAPSHOTS[5]?.learnedRules ?? [],
);

/** 两套示意词表对同一句中文的切分对比（均为教学示意）。 */
export const CHINESE_VOCAB_COMPARE = [
  {
    key: 'en-heavy',
    label: '英文主导词表（中文合并不足）',
    tokens: ['人', '工', '智', '能', '正', '在', '改', '变', '世', '界'],
    note: '常用汉语词组未合并，10 个汉字至少切出 10 个词元；若遇到未合并的生僻汉字，还会退化成 2–3 个 UTF-8 字节词元。',
  },
  {
    key: 'balanced',
    label: '中英均衡词表（含常用汉语词组）',
    tokens: ['人工智能', '正在', '改变', '世界'],
    note: '分词器训练语料包含足够比例的中文，高频词组被合并成整体，同一句话只需 4 个词元，序列长度缩短 60%。',
  },
] as const;

export const UTF8_EXAMPLES = [
  {
    key: 'zh',
    label: '纯中文：“语言模型”',
    text: '语言模型',
    note: '4 个汉字在 UTF-8 里展开成 12 个字节（每字 3 字节）。如果词表里没学过这些汉字合并规则，4 个字就要占掉 12 个词元。',
  },
  {
    key: 'mix',
    label: '中英混合：“GPT-4 很强”',
    text: 'GPT-4很强',
    note: '英文字母和数字每个只占 1 字节，而紧跟其后的两个汉字各占 3 字节——因此偏向英文的字节级 BPE 对中文成本更高。',
  },
  {
    key: 'emoji',
    label: '带表情：“Hi😊”',
    text: 'Hi😊',
    note: '表情符号在 UTF-8 里占 4 个字节。因为字节级 BPE 的底表包含全部 256 种字节，哪怕从没见过的新表情也不会产生未知词 <unk>。',
  },
] as const;

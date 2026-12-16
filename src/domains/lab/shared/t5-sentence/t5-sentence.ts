/**
 * 3.1 节的例句，取自 T5 论文（Raffel 等，2019）表 3 和图 2：
 * “Thank you for inviting me to your party last week .”
 * 论文说明，在 T5 的词表里这句话的每个词正好是一个词元，句号也单独算一个。
 * 掩码的三种样子、三个家族怎样出题，两个实验共用这一句。
 */

export const T5_SENTENCE = [
  'Thank',
  'you',
  'for',
  'inviting',
  'me',
  'to',
  'your',
  'party',
  'last',
  'week',
  '.',
] as const;

/** 论文图 2 随机选中、要遮住的三个词：for、inviting、last（从 0 数起的位置）。 */
export const T5_CORRUPTED = [2, 3, 8] as const;

/** 论文表 3 第一行“前缀语言模型”的切法：前 4 个词 Thank you for inviting 是前缀。 */
export const T5_PREFIX_LENGTH = 4;

import { formatNumber } from '../../../../../design-system/viz/format';
import type { Point } from '../../../../../design-system/viz/geometry';

/**
 * GPT-3 论文（Brown 等，2020）里三项要“当场学会”的小任务。同一个模型，提示里放 0 个、1 个或 K 个例子，
 * 参数一个不改。正确率照附录 H 表 H.1 印出来的字符串存（0.70 不写成 0.7），单位是百分之几。
 */

export type Shots = 'zero' | 'one' | 'few';
export type IclTaskKey = 'symbols' | 'addition' | 'reversed';

export const SHOTS: readonly Shots[] = ['zero', 'one', 'few'];
export const SHOT_NAMES: Readonly<Record<Shots, string>> = {
  zero: '零样本',
  one: '单样本',
  few: '少样本',
};

export interface Gpt3Size {
  /** 论文表 2.1 的写法。 */
  readonly name: string;
  /** 读者看的写法：多少亿个参数。 */
  readonly label: string;
  readonly params: number;
}

/** 论文表 2.1 的八个模型，从小到大。 */
export const GPT3_SIZES: readonly Gpt3Size[] = [
  { name: 'GPT-3 Small', label: '1.25 亿', params: 125e6 },
  { name: 'GPT-3 Medium', label: '3.5 亿', params: 350e6 },
  { name: 'GPT-3 Large', label: '7.6 亿', params: 760e6 },
  { name: 'GPT-3 XL', label: '13 亿', params: 1.3e9 },
  { name: 'GPT-3 2.7B', label: '27 亿', params: 2.7e9 },
  { name: 'GPT-3 6.7B', label: '67 亿', params: 6.7e9 },
  { name: 'GPT-3 13B', label: '130 亿', params: 13.0e9 },
  { name: 'GPT-3 175B', label: '1750 亿', params: 175.0e9 },
];

/** 提示里的一道题：几行题面，答案接在最后一行后面。 */
export interface Demo {
  readonly lines: readonly string[];
  readonly answer: string;
}

export interface IclTask {
  readonly key: IclTaskKey;
  readonly name: string;
  /** 少样本时放几个例子：表 H.1 的 K 列。 */
  readonly k: number;
  /** 提示开头的任务说明（附录 G）。算术题没有，题面本身就是问句。 */
  readonly instruction: string | undefined;
  /** 任务说明的中文意思。 */
  readonly instructionGloss: string | undefined;
  /** 要模型答的题和正确答案，取自附录 G。 */
  readonly query: Demo;
  /**
   * 写进提示的例子。论文从训练集里随机抽（§2.4），没有印出来；
   * 这里第一个取自论文正文对任务的说明（算术题除外），其余是本书按同样的规则编的。
   */
  readonly demos: readonly Demo[];
  /** 第一个例子是不是论文里的。 */
  readonly firstDemoFromPaper: boolean;
  /** 表 H.1，八个模型从小到大。 */
  readonly accuracy: Readonly<Record<Shots, readonly string[]>>;
}

const UNSCRAMBLE = 'Please unscramble the letters into a word, and write that word:';
const UNSCRAMBLE_GLOSS = '请把这些字母还原成一个单词，写出这个单词';

export const ICL_TASKS: readonly IclTask[] = [
  {
    key: 'symbols',
    name: '去掉单词里的符号',
    k: 100,
    instruction: UNSCRAMBLE,
    instructionGloss: UNSCRAMBLE_GLOSS,
    query: { lines: ['r e!c.i p r o.c a/l ='], answer: 'reciprocal' },
    demos: [
      { lines: ['s.u!c/c!e.s s i/o/n ='], answer: 'succession' },
      { lines: ['d i!f.f/e r.e!n t ='], answer: 'different' },
      { lines: ['i/m.p o!r.t a/n.t ='], answer: 'important' },
    ],
    firstDemoFromPaper: true,
    accuracy: {
      zero: ['0.00', '0.00', '0.10', '0.00', '0.05', '0.42', '0.89', '8.26'],
      one: ['0.03', '0.05', '0.57', '1.18', '1.67', '3.46', '6.62', '45.4'],
      few: ['0.11', '0.28', '2.19', '4.18', '6.61', '11.0', '27.3', '67.2'],
    },
  },
  {
    key: 'addition',
    name: '两位数加法',
    k: 50,
    instruction: undefined,
    instructionGloss: undefined,
    query: { lines: ['Q: What is 98 plus 45?', 'A:'], answer: '143' },
    demos: [
      { lines: ['Q: What is 17 plus 62?', 'A:'], answer: '79' },
      { lines: ['Q: What is 36 plus 71?', 'A:'], answer: '107' },
      { lines: ['Q: What is 64 plus 29?', 'A:'], answer: '93' },
    ],
    firstDemoFromPaper: false,
    accuracy: {
      zero: ['0.70', '0.65', '0.70', '0.85', '1.10', '2.54', '15.4', '76.9'],
      one: ['2.00', '0.55', '3.15', '4.00', '12.1', '19.6', '73.0', '99.6'],
      few: ['2.00', '4.10', '3.50', '4.50', '8.90', '11.9', '55.5', '100.0'],
    },
  },
  {
    key: 'reversed',
    name: '把倒拼的单词拼回来',
    k: 100,
    instruction: UNSCRAMBLE,
    instructionGloss: UNSCRAMBLE_GLOSS,
    query: { lines: ['taefed ='], answer: 'defeat' },
    demos: [
      { lines: ['stcejbo ='], answer: 'objects' },
      { lines: ['nerdlihc ='], answer: 'children' },
      { lines: ['ecnatsid ='], answer: 'distance' },
    ],
    firstDemoFromPaper: true,
    accuracy: {
      zero: ['0.00', '0.01', '0.01', '0.01', '0.02', '0.03', '0.03', '0.09'],
      one: ['0.02', '0.01', '0.01', '0.00', '0.05', '0.07', '0.11', '0.48'],
      few: ['0.00', '0.05', '0.00', '0.17', '0.24', '0.30', '0.42', '0.44'],
    },
  },
];

export function iclTask(key: IclTaskKey): IclTask {
  const task = ICL_TASKS.find((t) => t.key === key);
  if (task === undefined) throw new Error(`没有任务 ${key}`);
  return task;
}

export function isIclTaskKey(key: string): key is IclTaskKey {
  return ICL_TASKS.some((t) => t.key === key);
}

export function isShots(key: string): key is Shots {
  return key === 'zero' || key === 'one' || key === 'few';
}

/** 少样本时提示里列出几个例子，其余用一行省略号代替：K 个全列出来太长。 */
export const LISTED_DEMOS = 3;

export interface PromptView {
  readonly instruction: string | undefined;
  /** 列出来的例子（带答案）。 */
  readonly listed: readonly Demo[];
  /** 没列出来的例子个数。 */
  readonly omitted: number;
  /** 提示里一共有几个例子：0、1 或 K。 */
  readonly demoCount: number;
  readonly query: Demo;
}

/** 照论文图 2.1 的排法拼出提示：任务说明在最前，然后是例子，最后是要答的题。 */
export function buildPrompt(task: IclTask, shots: Shots): PromptView {
  const demoCount = shots === 'zero' ? 0 : shots === 'one' ? 1 : task.k;
  const listed = task.demos.slice(0, Math.min(demoCount, LISTED_DEMOS));
  return {
    instruction: task.instruction,
    listed,
    omitted: demoCount - listed.length,
    demoCount,
    query: task.query,
  };
}

export interface Accuracy {
  /** 论文印出来的写法。 */
  readonly text: string;
  readonly value: number;
}

export function accuracyAt(task: IclTask, shots: Shots, sizeIndex: number): Accuracy {
  const text = task.accuracy[shots][sizeIndex];
  if (text === undefined) throw new Error(`没有第 ${sizeIndex} 个模型的数`);
  return { text, value: Number(text) };
}

/** 横轴是参数个数取以 10 为底的对数：1.25 亿到 1750 亿跨了三个多数量级，按原数画会全挤在左边。 */
export function sizeX(sizeIndex: number): number {
  const size = GPT3_SIZES[sizeIndex];
  if (size === undefined) throw new Error(`没有第 ${sizeIndex} 个模型`);
  return Math.log10(size.params);
}

export function accuracyPoints(task: IclTask, shots: Shots): Point[] {
  return GPT3_SIZES.map((_, i) => ({ x: sizeX(i), y: accuracyAt(task, shots, i).value }));
}

/** 低于这个正确率（%）就算“几乎一道也答不对”。 */
const NEAR_ZERO = 1;

/** 读数：这个大小的模型，三种提示各答对多少，多给例子差了多少。 */
export function describeSize(task: IclTask, sizeIndex: number): string {
  const size = GPT3_SIZES[sizeIndex];
  if (size === undefined) throw new Error(`没有第 ${sizeIndex} 个模型`);
  const [zero, one, few] = SHOTS.map((s) => accuracyAt(task, s, sizeIndex));
  if (zero === undefined || one === undefined || few === undefined) throw new Error('缺数');
  const values = `${size.label}个参数：零样本 ${zero.text}%，单样本 ${one.text}%，少样本 ${few.text}%。`;
  if (Math.max(zero.value, one.value, few.value) < NEAR_ZERO) {
    return `${values}三种提示都不到 ${NEAR_ZERO}%：这个大小的模型几乎一道也答不对。`;
  }
  const gap = few.value - zero.value;
  const change =
    gap >= 0
      ? `正确率高了 ${formatNumber(gap, 1)} 个百分点`
      : `正确率反而低了 ${formatNumber(-gap, 1)} 个百分点`;
  const oneBest = one.value > few.value ? '这里单样本比少样本还高。' : '';
  return `${values}例子从 0 个加到 ${task.k} 个，${change}，参数一个没变。${oneBest}`;
}

import { formatNumber } from '../../../../../design-system/viz/format';

/**
 * 多轮对话的计算量：用户问一段，模型答一段，轮流往下。
 *
 * 只用解码器的模型带因果掩码，每个位置只看自己和前面（2.8 节）：后面接上新的话，
 * 前面每个位置在每一层算出的结果都不变，存下来的键和值下一轮直接取用。
 * 编码器的每个位置看得见整段输入：接上新的话，前面每个位置的结果都跟着变，只能整段重读。
 *
 * 计算量按“一个词元经过一层”计，只数每层里和长度成正比的那部分（矩阵乘法、前馈网络），
 * 忽略注意力里随上下文变长而增加的部分，也忽略交叉注意力的参数。
 */

export type Alignment = 'params' | 'compute';
export type ChatModel = 'decoder-only' | 'encoder-decoder';
export type BlockState = 'new' | 'recomputed' | 'reused';
export type Speaker = 'user' | 'model';

export const ALIGNMENTS: readonly { readonly key: Alignment; readonly name: string }[] = [
  { key: 'params', name: '参数一样多' },
  { key: 'compute', name: '单轮计算量一样多' },
];

export function isAlignment(key: string): key is Alignment {
  return key === 'params' || key === 'compute';
}

export interface Depth {
  readonly encoder: number;
  readonly decoder: number;
}

/**
 * 两种比法（T5 论文 §3.2.2）：L 层加 L 层的编码器加解码器，参数约等于 2L 层的只用解码器的模型，
 * 计算量却约等于 L 层的。所以参数一样多时是 12 + 12 对 24 层；单轮计算量一样多时是 24 + 24 对 24 层，
 * Wang 等（2022）的对照实验就是这样配的（§3.1）。
 */
export const DEPTHS: Readonly<Record<Alignment, Readonly<Record<ChatModel, Depth>>>> = {
  params: {
    'decoder-only': { encoder: 0, decoder: 24 },
    'encoder-decoder': { encoder: 12, decoder: 12 },
  },
  compute: {
    'decoder-only': { encoder: 0, decoder: 24 },
    'encoder-decoder': { encoder: 24, decoder: 24 },
  },
};

/** 一轮对话里两段话各有几个词元。 */
export interface Turn {
  readonly user: number;
  readonly model: number;
}

/** 图里每段话画成一样长：倍数只和轮数有关，和每轮多长无关（测试里验证）。 */
export const EQUAL_TURN: Turn = { user: 1, model: 1 };

/** 第 t 轮（从 0 数）要算多少“词元·层”。 */
export function turnCost(
  model: ChatModel,
  alignment: Alignment,
  turns: readonly Turn[],
  t: number,
): number {
  const turn = turns[t];
  if (turn === undefined) throw new Error(`没有第 ${t} 轮`);
  const depth = DEPTHS[alignment][model];
  if (model === 'decoder-only') {
    // 前面的轮次已经算过，存着的键和值直接取用；只算这一轮的问和答
    return (turn.user + turn.model) * depth.decoder;
  }
  // 编码器把之前的全部对话加上这一轮的问题从头读一遍；解码器写这一轮的回答
  const history = turns.slice(0, t).reduce((sum, x) => sum + x.user + x.model, 0);
  return (history + turn.user) * depth.encoder + turn.model * depth.decoder;
}

/** 聊完前 n 轮，一共算了多少“词元·层”。 */
export function totalCost(
  model: ChatModel,
  alignment: Alignment,
  turns: readonly Turn[],
  n: number,
): number {
  let sum = 0;
  for (let t = 0; t < n; t += 1) sum += turnCost(model, alignment, turns, t);
  return sum;
}

export const MAX_TURNS = 8;
const EQUAL_TURNS: readonly Turn[] = Array.from({ length: MAX_TURNS }, () => EQUAL_TURN);

export interface ChatTotals {
  /** 单位是“份”：1 份是只用解码器的模型聊一轮的计算量。 */
  readonly decoderOnly: number;
  readonly encoderDecoder: number;
  /** 编码器加解码器是只用解码器的几倍。 */
  readonly ratio: number;
}

export function chatTotals(alignment: Alignment, turnCount: number): ChatTotals {
  if (!Number.isInteger(turnCount) || turnCount < 1 || turnCount > MAX_TURNS) {
    throw new Error(`轮数必须是 1 到 ${MAX_TURNS} 的整数，收到 ${turnCount}`);
  }
  const unit = turnCost('decoder-only', alignment, EQUAL_TURNS, 0);
  const decoderOnly = totalCost('decoder-only', alignment, EQUAL_TURNS, turnCount) / unit;
  const encoderDecoder = totalCost('encoder-decoder', alignment, EQUAL_TURNS, turnCount) / unit;
  return { decoderOnly, encoderDecoder, ratio: encoderDecoder / decoderOnly };
}

export interface Block {
  readonly speaker: Speaker;
  /** 第几轮说的，从 1 数。 */
  readonly turn: number;
  readonly state: BlockState;
}

/** 第 t 轮（从 1 数）模型要处理的全部对话，每段话这一轮是新算、重算还是直接取用。 */
export function turnBlocks(model: ChatModel, t: number): Block[] {
  if (!Number.isInteger(t) || t < 1) throw new Error(`轮数必须是正整数，收到 ${t}`);
  return Array.from({ length: 2 * t }, (_, j) => {
    const turn = Math.floor(j / 2) + 1;
    const state: BlockState =
      turn === t ? 'new' : model === 'decoder-only' ? 'reused' : 'recomputed';
    return { speaker: j % 2 === 0 ? 'user' : 'model', turn, state };
  });
}

/** 份数和倍数的写法：最多两位小数，末尾的 0 不写（0.5、2.25、18）。 */
export function formatShare(value: number): string {
  return formatNumber(value, 2).replace(/\.?0+$/, '');
}

export function describeChat(alignment: Alignment, turnCount: number): string {
  const totals = chatTotals(alignment, turnCount);
  const head = `聊到第 ${turnCount} 轮，只用解码器一共算了 ${formatShare(totals.decoderOnly)} 份，`;
  // 打平时说“是它的 1 倍”很别扭，直接说一样多。打平只出现在第 1 轮或第 3 轮，后面总还有下一轮
  if (Math.abs(totals.ratio - 1) < 1e-12) {
    return `${head}编码器加解码器也算了 ${formatShare(totals.encoderDecoder)} 份，两边正好一样多。从下一轮起，编码器加解码器就算得更多了。`;
  }
  const lead = `${head}编码器加解码器算了 ${formatShare(totals.encoderDecoder)} 份，是它的 ${formatShare(totals.ratio)} 倍。`;
  if (totals.ratio < 1) {
    return `${lead}这时编码器加解码器还更省：参数一样多时，它的每段话只经过一半的层。`;
  }
  return `${lead}再聊下去，差距还会拉大：编码器每一轮都要把整段历史重读一遍。`;
}

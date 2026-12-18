/**
 * 3.3 节第一张图：只有一对维度时，比较两种放位置信息的办法。
 * “狗”提供键，“咬”提供查询，“咬”在“狗”后面 gap 步。为了看清几何关系，
 * 省掉 W^Q、W^K，直接把二维词向量当成查询和键。
 */
import type { Point } from '../../../../../design-system/viz/geometry';
import { formatNumber } from '../../../../../design-system/viz/format';
import { dot } from '../../../shared/math/linear-algebra';
import { positionalEncoding } from '../../../shared/math/positional-encoding';
import { rotatePair, type Pair } from '../../../shared/math/rotary';

export const SCHEMES = ['rotary', 'additive'] as const;
export type Scheme = (typeof SCHEMES)[number];
export const isScheme = (key: string): key is Scheme => SCHEMES.some((scheme) => scheme === key);

/** “咬”的词向量（示意数值），用作查询。 */
export const QUERY_WORD: Pair = [2, 1];
/** “狗”的词向量（示意数值），用作键。 */
export const KEY_WORD: Pair = [1, 2];

export const KEY_POS_MAX = 16;
export const GAP_MAX = 6;

/**
 * 只有一对维度时，两种办法都取正弦位置编码最快的那根指针，每步 1 弧度：
 * 加在输入上用它的 (sin, cos) 坐标，旋转用它的转速。这样两边比的是同一根指针。
 */
export const THETA = 1;

/** 2.6 节的位置编码只取一根指针：(sin pos, cos pos)，从正上方顺时针转。 */
export function positionPair(pos: number): [number, number] {
  const [s = NaN, c = NaN] = positionalEncoding(pos, 2);
  return [s, c];
}

const add = (a: Pair, b: Pair): [number, number] => [a[0] + b[0], a[1] + b[1]];

/** 第 pos 位上的查询（word 取 QUERY_WORD）或键（word 取 KEY_WORD）。 */
export function withPosition(scheme: Scheme, word: Pair, pos: number): [number, number] {
  return scheme === 'rotary' ? rotatePair(word, pos * THETA) : add(word, positionPair(pos));
}

/** “狗”在第 keyPos 位、“咬”在第 keyPos + gap 位时的分数。 */
export function score(scheme: Scheme, keyPos: number, gap: number): number {
  return dot(
    withPosition(scheme, QUERY_WORD, keyPos + gap),
    withPosition(scheme, KEY_WORD, keyPos),
  );
}

/** 加在输入上时，分数按乘法分配律拆成的四项。 */
export interface AdditiveTerms {
  /** “咬”的词向量 · “狗”的词向量：和位置无关。 */
  readonly wordWord: number;
  /** “咬”的词向量 · 第 n 位的位置编码：随“狗”的位置变。 */
  readonly wordPos: number;
  /** 第 m 位的位置编码 · “狗”的词向量：随“咬”的位置变。 */
  readonly posWord: number;
  /** 两个位置编码的点积。 */
  readonly posPos: number;
}

export function additiveTerms(keyPos: number, gap: number): AdditiveTerms {
  const pm = positionPair(keyPos + gap);
  const pn = positionPair(keyPos);
  return {
    wordWord: dot(QUERY_WORD, KEY_WORD),
    wordPos: dot(QUERY_WORD, pn),
    posWord: dot(pm, KEY_WORD),
    posPos: dot(pm, pn),
  };
}

/** 相隔 gap 步，“狗”的位置从 0 挪到 KEY_POS_MAX，分数怎样变化。 */
export function scoreCurve(scheme: Scheme, gap: number): Point[] {
  return Array.from({ length: KEY_POS_MAX + 1 }, (_, n) => ({ x: n, y: score(scheme, n, gap) }));
}

/** 两个平面向量的夹角，单位是度，在 0 到 180 之间。 */
export function angleBetween(a: Pair, b: Pair): number {
  const cos = dot(a, b) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]));
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/** 向量的方向角（弧度，数学习惯：从横轴正方向逆时针量）。 */
export function direction(v: Pair): number {
  return Math.atan2(v[1], v[0]);
}

/** 带符号的加数：“ + 1.23”“ − 0.45”，拼四项之和用。 */
function signedTerm(value: number): string {
  const text = formatNumber(Math.abs(value), 2);
  return value < 0 && text !== formatNumber(0, 2) ? ` − ${text}` : ` + ${text}`;
}

/** 图下的读数：说清这一刻查询和键是怎么来的，分数为什么变或不变。 */
export function describeState(scheme: Scheme, keyPos: number, gap: number): string {
  const m = keyPos + gap;
  const total = formatNumber(score(scheme, keyPos, gap), 2);
  if (scheme === 'rotary') {
    const angle = formatNumber(
      angleBetween(withPosition(scheme, QUERY_WORD, m), withPosition(scheme, KEY_WORD, keyPos)),
      0,
    );
    const turn =
      gap === 0
        ? `查询和键转得一样多，夹角还是两个词向量原来的 ${angle}°`
        : `查询比键多转 ${gap} 弧度，夹角 ${angle}°`;
    return `“狗”在第 ${keyPos} 位，键逆时针转 ${keyPos} 弧度；“咬”在第 ${m} 位，查询转 ${m} 弧度。${turn}，分数 ${total}。两个词一起往后挪，夹角和分数都不变。`;
  }
  const t = additiveTerms(keyPos, gap);
  const sum = `${formatNumber(t.wordWord, 2)}（词·词）${signedTerm(t.wordPos)}（“咬”·第 ${keyPos} 位）${signedTerm(t.posWord)}（第 ${m} 位·“狗”）${signedTerm(t.posPos)}（位置·位置）`;
  return `查询是“咬”的词向量加第 ${m} 位的位置编码，键是“狗”的词向量加第 ${keyPos} 位的位置编码。分数 ${total} = ${sum}。中间两项跟着位置变，两个词一起往后挪，分数也会变。`;
}

/** 曲线名字：位置、写在线的上方还是下方。 */
export interface CurveLabel {
  readonly text: string;
  readonly at: Point;
  readonly placement: 'above' | 'below';
}

export const SCHEME_NAME: Readonly<Record<Scheme, string>> = {
  rotary: '转查询和键',
  additive: '加在输入上',
};

// 纵轴的范围：名字离上下边太近时改写到另一侧，免得压住横轴刻度或伸出图外
const Y_TOP = 10;
const Y_BOTTOM = -6;
const ROOM = 2.5;

/**
 * 两条曲线的名字挂在它们隔得最远的位置，一个写在上方、一个写在下方，免得叠在一起。
 * 只在中间一段里找：靠边时居中的名字会伸出绘图区。
 */
export function curveLabels(gap: number): Record<Scheme, CurveLabel> {
  const apart = (n: number) => Math.abs(score('rotary', n, gap) - score('additive', n, gap));
  let spot = 3;
  for (let n = 4; n <= KEY_POS_MAX - 3; n++) {
    if (apart(n) > apart(spot)) spot = n;
  }
  const rot = score('rotary', spot, gap);
  const add = score('additive', spot, gap);
  const away = (y: number, other: number): 'above' | 'below' => {
    const preferred = y >= other ? 'above' : 'below';
    if (preferred === 'above' && y > Y_TOP - ROOM) return 'below';
    if (preferred === 'below' && y < Y_BOTTOM + ROOM) return 'above';
    return preferred;
  };
  return {
    rotary: { text: SCHEME_NAME.rotary, at: { x: spot, y: rot }, placement: away(rot, add) },
    additive: { text: SCHEME_NAME.additive, at: { x: spot, y: add }, placement: away(add, rot) },
  };
}

/** 夹角太小时弧线和角度挤在原点旁边看不清，就不画了，读数里仍有角度。 */
export const MIN_ARC_DEGREES = 12;

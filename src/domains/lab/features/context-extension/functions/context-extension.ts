/**
 * 3.3 节第三张图：训练时最长 2048 个词元的模型，要读更长的文本，64 根指针各要转到多大的角度。
 * 设定取 LLaMA 7B：每个头 128 维（位置插值论文图 2 的说明：4096 / 32 = 128），
 * 训练长度 2048（位置插值论文 §1），底数 10000。
 * 四种办法：
 *   不改（直接外推）：转速不变；
 *   位置插值（Chen 等，2023）：位置乘以 L / L'，等于每根指针的转速都除以 s = L' / L；
 *   调大底数（YaRN 论文附录 A.2 的“NTK-aware”）：b' = b · s^(d/(d−2))，最慢一根正好慢 s 倍，快的几乎不变；
 *   YaRN（Peng 等，2023，§3.2 的“NTK-by-parts”）：按训练时转了几圈分三段，α = 1、β = 32。
 *   YaRN 另外还调了注意力的温度（§3.3），这张图只看转速，不涉及那一部分。
 */
import { formatNumber } from '../../../../../design-system/viz/format';
import { PAPER_BASE } from '../../../shared/math/positional-encoding';
import { rotarySpeeds } from '../../../shared/math/rotary';

export const HEAD_DIM = 128;
export const POINTERS = HEAD_DIM / 2;
export const TRAIN_LENGTH = 2048;
export const TARGETS = [4096, 8192, 16384, 32768] as const;
export type Target = (typeof TARGETS)[number];
export const isTarget = (value: number): value is Target => TARGETS.some((t) => t === value);

export const METHODS = ['extrapolate', 'interpolate', 'base', 'yarn'] as const;
export type Method = (typeof METHODS)[number];
export const isMethod = (key: string): key is Method => METHODS.some((m) => m === key);

export const METHOD_NAME: Readonly<Record<Method, string>> = {
  extrapolate: '不改',
  interpolate: '位置插值',
  base: '调大底数',
  yarn: 'YaRN',
};

/** YaRN 论文 §3.2 给 Llama 系列选的两个分界：训练时转不满 α 圈的指针全按位置插值，转了 β 圈以上的不动。 */
export const YARN_ALPHA = 1;
export const YARN_BETA = 32;

const TURN = 2 * Math.PI;
const ORIGINAL = rotarySpeeds(HEAD_DIM, PAPER_BASE);

/** 原来的转速 θ_i。 */
export function originalSpeed(i: number): number {
  const theta = ORIGINAL[i];
  if (theta === undefined) throw new Error(`指针编号必须在 0 到 ${POINTERS - 1} 之间：${i}`);
  return theta;
}

/** “NTK-aware”换成的底数 b · s^(d/(d−2))：最后一根指针的转速正好变成原来的 1/s。 */
export function ntkBase(scale: number): number {
  return PAPER_BASE * scale ** (HEAD_DIM / (HEAD_DIM - 2));
}

/** 训练长度里第 i 根指针转了几圈：YaRN 论文的 r = L / λ。 */
export function trainedTurns(i: number): number {
  return (TRAIN_LENGTH * originalSpeed(i)) / TURN;
}

/** YaRN 的斜坡：转不满 α 圈取 0（全插值），超过 β 圈取 1（不动），中间线性过渡。 */
export function yarnRamp(turns: number): number {
  if (turns < YARN_ALPHA) return 0;
  if (turns > YARN_BETA) return 1;
  return (turns - YARN_ALPHA) / (YARN_BETA - YARN_ALPHA);
}

/** 第 i 根指针的新转速是原来的几分之几。scale = 目标长度 ÷ 训练长度。 */
export function speedRatio(method: Method, scale: number, i: number): number {
  switch (method) {
    case 'extrapolate':
      return 1;
    case 'interpolate':
      return 1 / scale;
    case 'base':
      // b'^(−2i/d) ÷ b^(−2i/d) = s^(−2i/(d−2))
      return scale ** ((-2 * i) / (HEAD_DIM - 2));
    case 'yarn': {
      const gamma = yarnRamp(trainedTurns(i));
      return (1 - gamma) / scale + gamma;
    }
  }
}

/**
 * YaRN 另给注意力打分乘的系数（§3.3）：打分改成 qᵀk / (t√|D|)，且 √(1/t) = 0.1 ln s + 1，
 * 所以分数乘上 1/t = (0.1 ln s + 1)²。图里不画这一部分，正文引用 s = 16 时的数值。
 */
export function yarnScoreFactor(scale: number): number {
  return (0.1 * Math.log(scale) + 1) ** 2;
}

export function speedRatios(method: Method, target: Target): number[] {
  const scale = target / TRAIN_LENGTH;
  return Array.from({ length: POINTERS }, (_, i) => speedRatio(method, scale, i));
}

export interface PointerRange {
  /** 训练时最远隔 L − 1 步，这根指针转到的角度（弧度，可能超过一圈）。 */
  readonly trained: number;
  /** 读满目标长度时，最远隔 L′ − 1 步要转到的角度。 */
  readonly needed: number;
  /** 要转到、训练时却没见过的角度范围；没有时为 undefined。 */
  readonly unseen: { readonly from: number; readonly to: number } | undefined;
}

/**
 * 训练时转满一圈的指针，什么角度都见过；没转满的，只见过 0 到 trained。
 * 判断超出时留一步的余量：位置插值把最远的位置压到 L − L/L′，比训练时的 L − 1 多出不到一步，
 * 位置插值论文把 [0, L] 都当作训练范围，这里也一样，不算超出。
 */
export function pointerRange(method: Method, target: Target, i: number): PointerRange {
  const theta = originalSpeed(i);
  const trained = (TRAIN_LENGTH - 1) * theta;
  const needed = (target - 1) * theta * speedRatio(method, target / TRAIN_LENGTH, i);
  const outside = trained < TURN && needed > TRAIN_LENGTH * theta;
  return {
    trained,
    needed,
    unseen: outside ? { from: trained, to: Math.min(needed, TURN) } : undefined,
  };
}

export function unseenCount(method: Method, target: Target): number {
  return Array.from({ length: POINTERS }, (_, i) => pointerRange(method, target, i)).filter(
    (r) => r.unseen !== undefined,
  ).length;
}

const wholeDegrees = (radians: number) => Math.round((radians * 180) / Math.PI);
const degrees = (radians: number) => formatNumber(wholeDegrees(radians), 0);

/** 图下的总读数：有几根指针转到没见过的角度，最快的指针相邻两个词元差多少。 */
export function describeMethod(method: Method, target: Target): string {
  const count = unseenCount(method, target);
  const scale = target / TRAIN_LENGTH;
  const fastest = speedRatio(method, scale, 0);
  const how =
    method === 'base'
      ? `${METHOD_NAME[method]}（底数从 10000 调到 ${formatNumber(ntkBase(scale), 0)}）`
      : METHOD_NAME[method];
  const unseen =
    count === 0
      ? '没有指针转到训练时没见过的角度'
      : `${count} 根指针要转到训练时没见过的角度（斜线部分）`;
  const step =
    fastest === 1
      ? '最快的一根指针每步仍转 1 弧度，相邻词元照样分得清'
      : `最快的一根指针每步只转 ${formatNumber(fastest, 3)} 弧度（原来 1 弧度），相邻词元靠得更近了`;
  return `${how}，读 ${target} 个词元：${unseen}；${step}。`;
}

/** 选中一根指针时的读数。 */
export function describePointer(method: Method, target: Target, i: number): string {
  const theta = originalSpeed(i);
  const range = pointerRange(method, target, i);
  const ratio = speedRatio(method, target / TRAIN_LENGTH, i);
  const wave = formatNumber(TURN / theta, 0);
  const before =
    range.trained >= TURN
      ? `训练时最远隔 ${TRAIN_LENGTH - 1} 步，转了 ${formatNumber(range.trained / TURN, 1)} 圈，什么角度都见过`
      : `训练时最远隔 ${TRAIN_LENGTH - 1} 步，只转到 ${degrees(range.trained)}°`;
  const speed = ratio === 1 ? '转速不变' : `转速变成原来的 ${formatNumber(ratio, 3)}`;
  const reach =
    range.needed >= TURN
      ? `读到 ${target} 个词元要转 ${formatNumber(range.needed / TURN, 1)} 圈`
      : `读到 ${target} 个词元要转到 ${degrees(range.needed)}°`;
  const verdict =
    range.unseen === undefined
      ? '都在见过的范围里'
      : // 用取整后的两个角度相减，读数里的几个度数才对得上
        `其中 ${wholeDegrees(range.unseen.to) - wholeDegrees(range.unseen.from)}° 训练时没见过`;
  return `第 ${i} 根指针：转一圈要 ${wave} 步。${before}；${speed}，${reach}，${verdict}。`;
}

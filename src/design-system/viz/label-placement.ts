import type { Point } from './geometry';

/** 标签放在点的哪一边。 */
export type LabelPlacement =
  | 'above'
  | 'below'
  | 'left'
  | 'right'
  | 'above-left'
  | 'above-right'
  | 'below-left'
  | 'below-right';

export interface LabelOffset {
  readonly dx: number;
  readonly dy: number;
  readonly anchor: 'start' | 'middle' | 'end';
}

/** 标签基线相对点的位置（px）。斜方向比正方向贴近一点，看上去仍属于这个点。 */
export const LABEL_OFFSETS: Readonly<Record<LabelPlacement, LabelOffset>> = {
  above: { dx: 0, dy: -11, anchor: 'middle' },
  below: { dx: 0, dy: 21, anchor: 'middle' },
  left: { dx: -10, dy: 5, anchor: 'end' },
  right: { dx: 10, dy: 5, anchor: 'start' },
  'above-left': { dx: -7, dy: -9, anchor: 'end' },
  'above-right': { dx: 7, dy: -9, anchor: 'start' },
  'below-left': { dx: -7, dy: 19, anchor: 'end' },
  'below-right': { dx: 7, dy: 19, anchor: 'start' },
};

/** 和 LinePlot.css 里 .ds-lineplot__label 的字号一致。 */
export const LABEL_FONT_SIZE = 14;

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

// 各类字符的宽度（以字号为单位），取这一类里最宽的字再往上取整。
// 拉丁字母和数字用的是本站自带的 Figtree（600 字重），各设备一样，按实测取值；
// 汉字和圈码 ①…⑨ 回落到系统字体，各家不同：汉字都是一个字号宽，圈码实测有到 1.39 的
const NARROW_LOWER = 'fijlrt';
const WIDE_LETTERS = 'mwMW';
const NARROW_PUNCTUATION = ".,·:;'|!";

function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x2460 && code <= 0x24ff) return 1.4;
  if (code > 0x7e) return 1;
  if (char === ' ') return 0.3;
  if (NARROW_PUNCTUATION.includes(char)) return 0.3;
  if (char === 'I') return 0.3;
  if (NARROW_LOWER.includes(char)) return 0.4;
  if (char === '(' || char === ')' || char === '-') return 0.45;
  if (WIDE_LETTERS.includes(char)) return 1;
  if (char >= 'A' && char <= 'Z') return 0.78;
  if (char >= 'a' && char <= 'z') return 0.6;
  return 0.64;
}

/**
 * 估算一行标签有多宽（px）。服务端渲染时量不到真实字宽，只能按字符类别估。
 * 宁可估宽一点：估窄了，两个标签会压在一起；估宽了，最多换一个位置。
 */
export function estimateTextWidth(text: string, fontSize = LABEL_FONT_SIZE): number {
  let ems = 0;
  for (const char of text) ems += charWidth(char);
  return ems * fontSize;
}

// 文字描了 4px 的底色边（paint-order: stroke），实际占地比字形大 2px
const HALO = 2;

/** 一行标签文字的左右两端和基线（SVG 坐标）。 */
interface TextLine {
  readonly left: number;
  readonly right: number;
  readonly baseline: number;
}

function textLine(
  anchor: Point,
  placement: LabelPlacement,
  text: string,
  fontSize: number,
): TextLine {
  const offset = LABEL_OFFSETS[placement];
  const width = estimateTextWidth(text, fontSize);
  const x = anchor.x + offset.dx;
  const left = offset.anchor === 'start' ? x : offset.anchor === 'end' ? x - width : x - width / 2;
  return { left, right: left + width, baseline: anchor.y + offset.dy };
}

/** 标签文字占的矩形（SVG 坐标）。上沿取字号的 0.85，下沿取 0.25，覆盖汉字和带下伸部的字母。 */
export function labelBox(
  anchor: Point,
  placement: LabelPlacement,
  text: string,
  fontSize = LABEL_FONT_SIZE,
): Box {
  const line = textLine(anchor, placement, text, fontSize);
  return {
    left: line.left - HALO,
    right: line.right + HALO,
    top: line.baseline - 0.85 * fontSize - HALO,
    bottom: line.baseline + 0.25 * fontSize + HALO,
  };
}

/**
 * 一行字放在这里，看上去可能是哪些位置的点的名字：把八个方向的偏移倒推回去。
 * 比如字的左端左边 10px、和字同高的地方，就是“写在右边”时点所在的位置。
 */
function impliedAnchors(line: TextLine): Point[] {
  return Object.values(LABEL_OFFSETS).map((offset) => {
    const x =
      offset.anchor === 'start'
        ? line.left
        : offset.anchor === 'end'
          ? line.right
          : (line.left + line.right) / 2;
    return { x: x - offset.dx, y: line.baseline - offset.dy };
  });
}

/**
 * 圆点占的矩形。点外面描了 2px 的底色边，一半压在填充上，看得见的墨点半径是 r − 1；
 * 标签的底色边压住外圈看不出来。取 r，字和别的点之间还留 1px。
 * 取大了，几乎重合的两个点会把彼此标签的位置全占掉。
 */
export function dotBox(center: Point, radius: number): Box {
  return {
    left: center.x - radius,
    right: center.x + radius,
    top: center.y - radius,
    bottom: center.y + radius,
  };
}

export function overlapArea(a: Box, b: Box): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/** box 超出 bounds 的面积。 */
function outsideArea(box: Box, bounds: Box): number {
  const area = (box.right - box.left) * (box.bottom - box.top);
  return area - overlapArea(box, bounds);
}

/** 给的候选都放不下时，按这个顺序再试其余的方向：正方向的标签离点近，先试。 */
const FALLBACK_ORDER: readonly LabelPlacement[] = [
  'above',
  'below',
  'right',
  'left',
  'above-right',
  'above-left',
  'below-right',
  'below-left',
];

export interface LabelRequest {
  /** 标签挂的点（SVG 坐标）。 */
  readonly anchor: Point;
  readonly text: string;
  /**
   * 只有一个时照用不误；有几个时按顺序挑第一个放得下的，都放不下再试其余的方向。
   * 写在前面的是偏好：哪边离别的点远、读起来不会错认成别的点的标签。
   */
  readonly candidates: readonly LabelPlacement[];
  /** 这个标签自己的点，挑位置时不算障碍：文字框估得偏大，贴着自己的点是正常的。 */
  readonly own?: Box | undefined;
}

// 别的有名字的点正好落在这个标签的某个挂点附近（不到这么远），读者就可能把标签认成它的名字
const MISREAD_DISTANCE = 6;
// 认错和压住东西一样糟，记一笔相当于压住小半个圆点加一角文字的代价：
// 有不会认错的空位就用空位，实在没有，宁可稍微压住一点
const MISREAD_COST = 50;
// 两个点近到这个距离以内，看上去是同一团，标签怎么放都分不开，不算认错
const COINCIDENT = 4;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 依次给每个标签挑位置。“放得下”指不压住任何圆点、不压住前面已经放好的标签、不出界，
 * 也不会被认成别的点的名字（没有别的有名字的点落在这行字的挂点上）。
 * 先按给的顺序试候选，再试其余的方向；八个方向都放不下时，取代价最小的，
 * 一样小就取靠前的，所以候选的顺序就是偏好。
 * 前面的标签先挑，所以重要的标签（比如固定位置的）要排在前面。
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  obstacles: readonly Box[],
  bounds: Box,
  fontSize = LABEL_FONT_SIZE,
): LabelPlacement[] {
  const placed: Box[] = [];
  const misread = (own: Point, placement: LabelPlacement, text: string) => {
    const anchors = impliedAnchors(textLine(own, placement, text, fontSize));
    return requests.some(
      ({ anchor }) =>
        distance(anchor, own) > COINCIDENT &&
        anchors.some((implied) => distance(implied, anchor) < MISREAD_DISTANCE),
    );
  };
  return requests.map((request) => {
    let best: LabelPlacement = request.candidates[0] ?? 'above';
    if (request.candidates.length > 1) {
      const order = [
        ...request.candidates,
        ...FALLBACK_ORDER.filter((p) => !request.candidates.includes(p)),
      ];
      let bestCost = Number.POSITIVE_INFINITY;
      for (const candidate of order) {
        const box = labelBox(request.anchor, candidate, request.text, fontSize);
        let cost = outsideArea(box, bounds);
        for (const other of obstacles) if (other !== request.own) cost += overlapArea(box, other);
        for (const other of placed) cost += overlapArea(box, other);
        if (misread(request.anchor, candidate, request.text)) cost += MISREAD_COST;
        if (cost < bestCost) {
          best = candidate;
          bestCost = cost;
        }
        if (cost === 0) break;
      }
    }
    placed.push(labelBox(request.anchor, best, request.text, fontSize));
    return best;
  });
}

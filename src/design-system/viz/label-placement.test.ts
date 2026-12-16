import { describe, expect, it } from 'vitest';
import { dotBox, estimateTextWidth, labelBox, overlapArea, placeLabels } from './label-placement';

const bounds = { left: 0, top: 0, right: 400, bottom: 300 };

describe('标签的估算尺寸', () => {
  it('汉字一个字号宽，圈码更宽，大写字母比小写宽，空格最窄', () => {
    expect(estimateTextWidth('集成', 14)).toBe(28);
    expect(estimateTextWidth('①', 10)).toBeGreaterThan(estimateTextWidth('集', 10));
    expect(estimateTextWidth('E', 10)).toBeGreaterThan(estimateTextWidth('e', 10));
    expect(estimateTextWidth(' ', 10)).toBeLessThan(estimateTextWidth('i', 10));
  });

  it('不比浏览器里量到的宽度窄（Figtree 600 字重、14px，圈码按系统字体）', () => {
    // 量法：在图里放一个同样样式的 text，读 getComputedTextLength()
    const measured: readonly (readonly [string, number])[] = [
      ['①', 19.5],
      ['③⑥', 38.9],
      ['base', 29.9],
      ['MoE', 28.3],
      ['N = 4', 35.2],
      ['前馈 1024', 66.6],
      ['0123456789', 88.1],
      ['mmm', 36.3],
      ['WWW', 41],
      ['Transformer big', 101.1],
      ['Deep-Att + PosUnk 集成', 154.8],
      ['GNMT + RL 集成', 104.6],
    ];
    for (const [text, width] of measured) {
      expect(estimateTextWidth(text)).toBeGreaterThanOrEqual(width);
      // 也不能宽太多，不然明明放得下也要挪开
      expect(estimateTextWidth(text)).toBeLessThan(width * 1.2);
    }
  });

  it('文字框按对齐方式落在点的哪一边', () => {
    const at = { x: 100, y: 100 };
    const right = labelBox(at, 'right', 'abc');
    expect(right.left).toBeGreaterThan(at.x);
    const left = labelBox(at, 'left', 'abc');
    expect(left.right).toBeLessThan(at.x);
    const above = labelBox(at, 'above', 'abc');
    expect(above.bottom).toBeLessThan(at.y);
    expect((above.left + above.right) / 2).toBeCloseTo(at.x, 9);
    const below = labelBox(at, 'below', 'abc');
    expect(below.top).toBeGreaterThan(at.y);
    expect(overlapArea(left, right)).toBe(0);
    expect(overlapArea(above, above)).toBeGreaterThan(0);
  });
});

describe('依次给标签挑位置', () => {
  it('只给一个位置时照用，哪怕会压住别的东西', () => {
    const at = { x: 100, y: 100 };
    const obstacle = labelBox(at, 'right', 'something');
    expect(
      placeLabels([{ anchor: at, text: 'x', candidates: ['right'] }], [obstacle], bounds),
    ).toEqual(['right']);
  });

  it('第一个候选压住了点，就换下一个放得下的', () => {
    const at = { x: 200, y: 150 };
    const neighbour = dotBox({ x: 230, y: 140 }, 4);
    expect(
      placeLabels(
        [{ anchor: at, text: 'ConvS2S', candidates: ['above-right', 'below-right', 'left'] }],
        [neighbour],
        bounds,
      ),
    ).toEqual(['below-right']);
  });

  it('自己的点不算障碍，别的点算', () => {
    const at = { x: 200, y: 150 };
    const own = dotBox(at, 8);
    const request = { anchor: at, text: 'base', candidates: ['above', 'below'] as const };
    expect(placeLabels([{ ...request, own }], [own], bounds)).toEqual(['above']);
    expect(placeLabels([request], [own], bounds)).not.toEqual(['above']);
  });

  it('几乎重合的两个点，不会把对方标签的首选位置占掉', () => {
    // 两个点只差 3px
    const base = { x: 234, y: 97 };
    const own = dotBox(base, 5.5);
    const twin = dotBox({ x: 231, y: 97 }, 5.5);
    expect(
      placeLabels(
        [{ anchor: base, text: 'base', candidates: ['above', 'left'], own }],
        [twin, own],
        bounds,
      ),
    ).toEqual(['above']);
  });

  it('给的候选都放不下，再试其余的方向，先试正方向', () => {
    const at = { x: 200, y: 150 };
    const dots = [dotBox({ x: 200, y: 130 }, 4), dotBox({ x: 200, y: 170 }, 4)];
    expect(
      placeLabels([{ anchor: at, text: 'abc', candidates: ['above', 'below'] }], dots, bounds),
    ).toEqual(['right']);
  });

  it('后面的标签避开前面已经放好的标签', () => {
    const first = { x: 100, y: 100 };
    const second = { x: 250, y: 112 };
    expect(
      placeLabels(
        [
          { anchor: first, text: 'Transformer big', candidates: ['right'] },
          { anchor: second, text: 'ConvS2S 集成', candidates: ['above-left', 'below-left'] },
        ],
        [],
        bounds,
      ),
    ).toEqual(['right', 'below-left']);
  });

  it('不贴到别的有名字的点旁边：宁可换个方向，免得读者认错', () => {
    // ② 放在自己的点左下方，就正好落在 ③ 那个点的右边，读起来像 ③ 的名字
    const two = { x: 134, y: 121 };
    const three = { x: 99, y: 136 };
    const request = (anchor: { x: number; y: number }, text: string) => ({
      anchor,
      text,
      candidates: ['below-left', 'below'] as const,
    });
    const [, placement] = placeLabels(
      [{ ...request(three, '③'), candidates: ['left'] }, request(two, '②')],
      [],
      bounds,
    );
    expect(placement).toBe('below');
  });

  it('长标签：别的点在字的上方、离挂点远，不算认错', () => {
    const own = { x: 100, y: 200 };
    const other = { x: 165, y: 175 };
    expect(
      placeLabels(
        [
          { anchor: other, text: 'x', candidates: ['above'] },
          { anchor: own, text: 'Transformer base', candidates: ['right', 'left'] },
        ],
        [],
        bounds,
      ),
    ).toEqual(['above', 'right']);
  });

  it('几乎重合的两个点不算认错：那里怎么放都分不开', () => {
    // 另一个点在正上方 3px：base 的名字写在上面，离它比离 base 还近，但这不算认错
    const base = { x: 234, y: 97 };
    const twin = { x: 234, y: 94 };
    expect(
      placeLabels(
        [
          { anchor: twin, text: '16 个头', candidates: ['below'] },
          { anchor: base, text: 'base', candidates: ['above', 'right'] },
        ],
        [],
        bounds,
      ),
    ).toEqual(['below', 'above']);
  });

  it('不出界：靠右边的点把名字写到左边', () => {
    const at = { x: 395, y: 150 };
    expect(
      placeLabels([{ anchor: at, text: 'MoE', candidates: ['right', 'left'] }], [], bounds),
    ).toEqual(['left']);
  });

  it('都放不下时取压住面积最小的，一样小取靠前的', () => {
    const at = { x: 200, y: 150 };
    const everywhere = { left: 0, top: 0, right: 400, bottom: 300 };
    expect(
      placeLabels(
        [{ anchor: at, text: 'abc', candidates: ['above', 'below'] }],
        [everywhere],
        bounds,
      ),
    ).toEqual(['above']);
  });
});

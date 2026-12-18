import { describe, expect, it } from 'vitest';
import { dot } from '../../../shared/math/linear-algebra';
import { normalizeAngle } from '../../../shared/math/rotary';
import {
  additiveTerms,
  angleBetween,
  direction,
  GAP_MAX,
  KEY_POS_MAX,
  score,
  scoreCurve,
  withPosition,
  describeState,
  curveLabels,
  QUERY_WORD,
  KEY_WORD,
  THETA,
} from './rope-rotation';

const gaps = Array.from({ length: GAP_MAX + 1 }, (_, k) => k);
const spread = (values: readonly number[]) => Math.max(...values) - Math.min(...values);

describe('转查询和键', () => {
  it('相隔步数不变时，两个词一起往后挪，分数不变', () => {
    for (const gap of gaps) {
      const ys = scoreCurve('rotary', gap).map((p) => p.y);
      expect(spread(ys)).toBeLessThan(1e-9);
    }
  });

  it('夹角也不变：查询比键多转 gap 弧度', () => {
    const angles = Array.from({ length: KEY_POS_MAX + 1 }, (_, n) =>
      angleBetween(withPosition('rotary', QUERY_WORD, n + 2), withPosition('rotary', KEY_WORD, n)),
    );
    expect(spread(angles)).toBeLessThan(1e-9);
  });

  it('相隔步数变了，分数跟着变', () => {
    expect(spread(gaps.map((gap) => score('rotary', 0, gap)))).toBeGreaterThan(1);
  });
});

describe('正文里的手算例子', () => {
  const toDegrees = (radians: number) => (radians * 180) / Math.PI;

  it('“咬”(2, 1) 和“狗”(1, 2)：长度都是 √5，点积 4，夹角约 36.87°，“咬”在“狗”顺时针方向', () => {
    expect(Math.hypot(...QUERY_WORD)).toBeCloseTo(Math.sqrt(5), 12);
    expect(Math.hypot(...KEY_WORD)).toBeCloseTo(Math.sqrt(5), 12);
    expect(dot(QUERY_WORD, KEY_WORD)).toBe(4);
    expect(angleBetween(QUERY_WORD, KEY_WORD).toFixed(2)).toBe('36.87');
    expect(direction(QUERY_WORD)).toBeLessThan(direction(KEY_WORD));
  });

  it('θ = 1 弧度约 57.30°；紧挨着时查询转到键逆时针 20.43° 处，分数 5 × cos 20.43° ≈ 4.69，在哪一位都一样', () => {
    expect(toDegrees(THETA).toFixed(2)).toBe('57.30');
    for (let n = 0; n <= KEY_POS_MAX; n++) {
      const q = withPosition('rotary', QUERY_WORD, n + 1);
      const k = withPosition('rotary', KEY_WORD, n);
      expect(toDegrees(normalizeAngle(direction(q) - direction(k))).toFixed(2)).toBe('20.43');
      expect(score('rotary', n, 1).toFixed(2)).toBe('4.69');
    }
    expect((5 * Math.cos((20.43 * Math.PI) / 180)).toFixed(2)).toBe('4.69');
  });
});

describe('加在输入上', () => {
  it('相隔步数不变，两个词一起往后挪，分数也会变', () => {
    for (const gap of gaps) {
      expect(spread(scoreCurve('additive', gap).map((p) => p.y))).toBeGreaterThan(1.5);
    }
  });

  it('四项加起来就是分数；词·词和位置无关，这张图里位置·位置只和相隔几步有关', () => {
    for (const gap of gaps) {
      for (let n = 0; n <= KEY_POS_MAX; n++) {
        const t = additiveTerms(n, gap);
        expect(t.wordWord + t.wordPos + t.posWord + t.posPos).toBeCloseTo(
          score('additive', n, gap),
          12,
        );
        expect(t.wordWord).toBe(4);
        expect(t.posPos).toBeCloseTo(Math.cos(gap), 12);
      }
    }
  });
});

describe('画图范围', () => {
  it('所有分数都落在纵轴 −6 到 10 之内', () => {
    for (const scheme of ['rotary', 'additive'] as const) {
      for (const gap of gaps) {
        for (const p of scoreCurve(scheme, gap)) {
          expect(p.y).toBeGreaterThan(-6);
          expect(p.y).toBeLessThan(10);
        }
      }
    }
  });

  it('向量都落在平面 −4 到 4 之内', () => {
    for (const scheme of ['rotary', 'additive'] as const) {
      for (let pos = 0; pos <= KEY_POS_MAX + GAP_MAX; pos++) {
        for (const word of [QUERY_WORD, KEY_WORD]) {
          const [x, y] = withPosition(scheme, word, pos);
          expect(Math.abs(x)).toBeLessThan(4);
          expect(Math.abs(y)).toBeLessThan(4);
        }
      }
    }
  });
});

describe('读数', () => {
  it('转查询和键：说出转了多少、夹角和分数', () => {
    expect(describeState('rotary', 5, 1)).toBe(
      '“狗”在第 5 位，键逆时针转 5 弧度；“咬”在第 6 位，查询转 6 弧度。查询比键多转 1 弧度，夹角 20°，分数 4.69。两个词一起往后挪，夹角和分数都不变。',
    );
    expect(describeState('rotary', 3, 0)).toContain(
      '查询和键转得一样多，夹角还是两个词向量原来的 37°',
    );
  });

  it('加在输入上：四项之和，负数用减号', () => {
    const text = describeState('additive', 5, 1);
    const t = additiveTerms(5, 1);
    expect(text).toContain(
      `分数 ${score('additive', 5, 1).toFixed(2).replace('-', '−')} = 4.00（词·词）`,
    );
    expect(t.wordPos).toBeLessThan(0);
    expect(text).toContain(`− ${Math.abs(t.wordPos).toFixed(2)}（“咬”·第 5 位）`);
  });
});

describe('曲线名字', () => {
  it('不压住横轴刻度、不伸出图外：太靠下的写到上方，太靠上的写到下方', () => {
    for (const gap of gaps) {
      const labels = curveLabels(gap);
      for (const label of Object.values(labels)) {
        if (label.placement === 'below') expect(label.at.y).toBeGreaterThan(-3.5);
        if (label.placement === 'above') expect(label.at.y).toBeLessThan(7.5);
        expect(label.at.x).toBeGreaterThanOrEqual(3);
        expect(label.at.x).toBeLessThanOrEqual(KEY_POS_MAX - 3);
      }
    }
    // 相隔 4 步时“转查询和键”那条线贴近底部，名字要写在线上方
    expect(curveLabels(4).rotary.placement).toBe('above');
  });
});

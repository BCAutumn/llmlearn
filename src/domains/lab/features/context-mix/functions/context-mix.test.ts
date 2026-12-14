import { describe, expect, it } from 'vitest';
import { isInsideCluster } from '../../../shared/word-plane/cluster-geometry';
import { AMBIGUOUS_WORD, WORD_CLUSTERS } from '../../../shared/word-plane/word-positions';
import { MIX_CONTEXTS } from '../definitions/contexts';
import { mixedPosition, positionOf } from './context-mix';

describe('上下文混合示意图', () => {
  it('不看上下文时，“苹果”留在原位', () => {
    const none = MIX_CONTEXTS.find((c) => c.key === 'none');
    expect(none).toBeDefined();
    if (none === undefined) return;
    expect(mixedPosition(none)).toEqual({ x: AMBIGUOUS_WORD.x, y: AMBIGUOUS_WORD.y });
  });

  it('每种上下文的权重之和为 1，且都包含“苹果”自己', () => {
    for (const context of MIX_CONTEXTS) {
      const total = context.terms.reduce((sum, t) => sum + t.weight, 0);
      expect(total).toBeCloseTo(1, 12);
      expect(context.terms.some((t) => t.word === AMBIGUOUS_WORD.word)).toBe(true);
    }
  });

  it('混合之后，“苹果”落进图注所说的那一团，而且只落进那一团', () => {
    for (const context of MIX_CONTEXTS) {
      const p = mixedPosition(context);
      const inside = WORD_CLUSTERS.filter((c) => isInsideCluster(p, c)).map((c) => c.name);
      expect(inside).toEqual(
        context.expectedCluster === undefined ? [] : [context.expectedCluster],
      );
    }
  });

  it('正文引用的权重：“吃”0.6，“苹果”自己 0.25，其余三个词各 0.05', () => {
    const eat = MIX_CONTEXTS.find((c) => c.key === 'eat');
    expect(eat?.terms).toEqual([
      { word: '我', weight: 0.05 },
      { word: '吃', weight: 0.6 },
      { word: '了', weight: 0.05 },
      { word: '一个', weight: 0.05 },
      { word: '苹果', weight: 0.25 },
    ]);
  });

  it('例句里的每个词都画在平面上', () => {
    for (const context of MIX_CONTEXTS) {
      for (const term of context.terms) expect(() => positionOf(term.word)).not.toThrow();
    }
    expect(() => positionOf('香蕉皮')).toThrow();
  });
});

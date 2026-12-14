import { describe, expect, it } from 'vitest';
import { divergingStyle } from './heat';

describe('发散色', () => {
  it('0 是中性灰，正负分别偏向两端的颜色', () => {
    expect(divergingStyle(0).background).toBe(
      'color-mix(in oklab, var(--div-pos) 0%, var(--div-mid))',
    );
    expect(divergingStyle(0.5).background).toContain('var(--div-pos) 40%');
    expect(divergingStyle(-0.5).background).toContain('var(--div-neg) 40%');
  });

  it('超出 −1 到 1 的值被截断，深色格子换成浅色字', () => {
    expect(divergingStyle(-3)).toEqual(divergingStyle(-1));
    expect(divergingStyle(1).color).toBe('var(--color-bg)');
    expect(divergingStyle(0.2).color).toBe('var(--color-ink)');
  });
});

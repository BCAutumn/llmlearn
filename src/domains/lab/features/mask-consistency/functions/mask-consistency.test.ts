import { describe, expect, it } from 'vitest';
import { compareGenerationWithTraining, SENTENCE_LENGTH } from './mask-consistency';

describe('掩码让生成和训练一致', () => {
  it('加了掩码，每一步生成时算出的各行都和训练时相同', () => {
    for (let t = 1; t <= SENTENCE_LENGTH; t += 1) {
      const c = compareGenerationWithTraining(t, true);
      expect(c.differentRows).toEqual([]);
      expect(c.sameRows.length).toBe(t);
    }
  });

  it('不加掩码，写到前四步时每一行都和训练时不同', () => {
    for (let t = 1; t < SENTENCE_LENGTH; t += 1) {
      expect(compareGenerationWithTraining(t, false).sameRows).toEqual([]);
    }
  });

  it('不加掩码时，写到最后一步整句都在输入里，两边恰好一样', () => {
    expect(compareGenerationWithTraining(SENTENCE_LENGTH, false).differentRows).toEqual([]);
  });

  it('不加掩码时，生成第 2 步“我”这一行只看得到 <s> 和自己，各 50%', () => {
    expect(compareGenerationWithTraining(2, false).generation[1]).toEqual([0.5, 0.5]);
  });

  it('步数超出范围时报错', () => {
    expect(() => compareGenerationWithTraining(0, true)).toThrow();
    expect(() => compareGenerationWithTraining(6, true)).toThrow();
  });
});

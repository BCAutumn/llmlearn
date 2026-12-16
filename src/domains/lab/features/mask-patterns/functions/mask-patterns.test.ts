import { describe, expect, it } from 'vitest';
import { T5_PREFIX_LENGTH, T5_SENTENCE } from '../../../shared/t5-sentence/t5-sentence';
import { canSee, maskKind, visibility, visibleInRow } from './mask-patterns';

const N = T5_SENTENCE.length;

describe('三种掩码', () => {
  it('例句有 11 个词元', () => {
    expect(N).toBe(11);
  });

  it('前缀长度为 0 是因果掩码：只看自己和左边，正是 2.8 节解码器的掩码', () => {
    visibility(N, 0).forEach((row, i) => row.forEach((seen, j) => expect(seen).toBe(j <= i)));
    expect(maskKind(N, 0)).toBe('causal');
  });

  it('前缀只有 1 个词时，和因果掩码一模一样', () => {
    expect(visibility(N, 1)).toEqual(visibility(N, 0));
    expect(maskKind(N, 1)).toBe('causal');
  });

  it('前缀取整句长度是全部可见：BERT 的编码器', () => {
    expect(visibility(N, N).flat().every(Boolean)).toBe(true);
    expect(maskKind(N, N)).toBe('full');
  });

  it('前缀只差最后一个词时还不是全部可见：最后一个词只有它自己看得见', () => {
    expect(maskKind(N, N - 1)).toBe('prefix');
    expect(visibility(N, N - 1).map((row) => row[N - 1])).toEqual([
      ...Array.from({ length: N - 1 }, () => false),
      true,
    ]);
  });

  it('T5 论文的切法：前 4 个词 Thank you for inviting 互相全看得见', () => {
    expect(T5_SENTENCE.slice(0, T5_PREFIX_LENGTH).join(' ')).toBe('Thank you for inviting');
    expect(maskKind(N, T5_PREFIX_LENGTH)).toBe('prefix');
    // 第一个词 Thank 也看得见它右边的 you、for、inviting，因果掩码下它只能看自己
    expect(canSee(0, 3, T5_PREFIX_LENGTH)).toBe(true);
    expect(canSee(0, 3, 0)).toBe(false);
    // 前缀之后的 me 能看见前缀和自己，看不见右边的 to
    expect(canSee(4, 4, T5_PREFIX_LENGTH)).toBe(true);
    expect(canSee(4, 5, T5_PREFIX_LENGTH)).toBe(false);
  });

  it('每一行能看见的词数等于表里这一行打勾的格子数', () => {
    for (let prefix = 0; prefix <= N; prefix += 1) {
      visibility(N, prefix).forEach((row, i) =>
        expect(row.filter(Boolean).length).toBe(visibleInRow(i, prefix)),
      );
    }
  });

  it('能看见的格子：因果掩码 66 个，前缀 4 个词时 72 个，全部可见 121 个', () => {
    const count = (prefix: number) => visibility(N, prefix).flat().filter(Boolean).length;
    expect(count(0)).toBe(66);
    expect(count(T5_PREFIX_LENGTH)).toBe(72);
    expect(count(N)).toBe(121);
  });
});

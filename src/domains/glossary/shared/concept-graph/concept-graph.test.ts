import { describe, expect, it } from 'vitest';
import type { Concept } from '../../definitions/concept';
import { findConceptGraphIssues, neighbourhood } from './concept-graph';

const concept = (id: string, prerequisites: string[] = [], body = '正文'): Concept => ({
  id,
  name: id,
  en: id,
  aliases: [],
  summary: '一句话',
  body,
  prerequisites,
  related: [],
  sources: [],
});

describe('概念图检查', () => {
  it('先修关系成环时指出完整的环', () => {
    const issues = findConceptGraphIssues([
      concept('a', ['b']),
      concept('b', ['c']),
      concept('c', ['a']),
    ]);
    expect(issues).toContainEqual(expect.stringMatching(/a → b → c → a/));
  });

  it('先修、正文链接引用不存在的概念时逐条报告', () => {
    const issues = findConceptGraphIssues([concept('a', ['ghost'], '见 [[phantom]]')]);
    expect(issues).toEqual([
      expect.stringContaining('先修概念里引用了不存在的概念 "ghost"'),
      expect.stringContaining('正文链接里引用了不存在的概念 "phantom"'),
    ]);
  });

  it('关系正确时没有问题', () => {
    expect(
      findConceptGraphIssues([concept('vector'), concept('dot', ['vector'], '[[vector]]')]),
    ).toEqual([]);
  });

  it('随页打包的概念：页面直接引用的，加上一步之内的相邻概念', () => {
    const all = [concept('a', ['b']), concept('b', ['c']), concept('c'), concept('d')];
    expect([...neighbourhood(all, ['a'], 1)].sort()).toEqual(['a', 'b']);
    expect([...neighbourhood(all, ['a'], 2)].sort()).toEqual(['a', 'b', 'c']);
  });
});

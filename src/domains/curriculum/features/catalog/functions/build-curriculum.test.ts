import { describe, expect, it } from 'vitest';
import type { ChapterData, SectionData } from '../../../definitions/curriculum';
import type { RawChapter, RawSection } from '../../../definitions/model';
import { buildCurriculum } from './build-curriculum';
import { neighboursOf } from './navigation';

const chapter = (id: string, number: number, status: ChapterData['status']): RawChapter => ({
  id,
  data: {
    number,
    title: `第${number}章`,
    question: '问题',
    part: 'architecture',
    status,
    topics: ['主题'],
  },
});

const section = (id: string, order: number): RawSection => {
  const data: SectionData = { title: id, lede: '导语', order, status: 'draft', sources: [] };
  return { id, data };
};

describe('课程结构', () => {
  it('小节按 order 排序后连续编号，order 之间可以留空档', () => {
    const curriculum = buildCurriculum(
      [chapter('02-a', 2, 'draft')],
      [section('02-a/later', 30), section('02-a/first', 10)],
    );
    const numbers = curriculum.chapters[0]?.sections.map((s) => [s.slug, s.number]);
    expect(numbers).toEqual([
      ['first', '2.1'],
      ['later', '2.2'],
    ]);
  });

  it('上一节、下一节跨章连续，并跳过规划中的章', () => {
    const curriculum = buildCurriculum(
      [chapter('01-a', 1, 'draft'), chapter('02-b', 2, 'planned'), chapter('03-c', 3, 'draft')],
      [section('01-a/x', 1), section('03-c/y', 1)],
    );
    expect(neighboursOf(curriculum, '01-a/x').next?.id).toBe('03-c/y');
    expect(neighboursOf(curriculum, '03-c/y').previous?.id).toBe('01-a/x');
    expect(neighboursOf(curriculum, '03-c/y').next).toBeUndefined();
  });

  it('规划中的章不能有小节：开始写作时必须把状态改为 draft', () => {
    expect(() => buildCurriculum([chapter('02-b', 2, 'planned')], [section('02-b/x', 1)])).toThrow(
      /planned/,
    );
  });

  it('同一章两个小节 order 相同时报错，避免顺序不确定', () => {
    expect(() =>
      buildCurriculum([chapter('02-a', 2, 'draft')], [section('02-a/x', 1), section('02-a/y', 1)]),
    ).toThrow(/order 相同/);
  });

  it('小节所属的章不存在时报错', () => {
    expect(() => buildCurriculum([], [section('09-missing/x', 1)])).toThrow(/不存在/);
  });

  it('按部分归组时保留全部六个部分，没有章的部分为空', () => {
    const curriculum = buildCurriculum([chapter('02-a', 2, 'draft')], []);
    expect(curriculum.parts).toHaveLength(6);
    expect(
      curriculum.parts.find((p) => p.id === 'architecture')?.chapters.map((c) => c.id),
    ).toEqual(['02-a']);
  });
});

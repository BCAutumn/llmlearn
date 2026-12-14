import type { ChapterModel, Curriculum, SectionModel } from '../../../definitions/model';

/** 全书可读小节的线性顺序：跨章连续，规划中的章没有小节，自然被跳过。 */
export function readingOrder(curriculum: Curriculum): SectionModel[] {
  return curriculum.chapters.flatMap((chapter) => chapter.sections);
}

export interface Neighbours {
  readonly previous: SectionModel | undefined;
  readonly next: SectionModel | undefined;
}

export function neighboursOf(curriculum: Curriculum, sectionId: string): Neighbours {
  const order = readingOrder(curriculum);
  const index = order.findIndex((section) => section.id === sectionId);
  if (index === -1) throw new Error(`找不到小节 "${sectionId}"`);
  return { previous: order[index - 1], next: order[index + 1] };
}

export function firstSection(curriculum: Curriculum): SectionModel | undefined {
  return readingOrder(curriculum)[0];
}

export function findChapter(curriculum: Curriculum, chapterId: string): ChapterModel {
  const chapter = curriculum.chapters.find((c) => c.id === chapterId);
  if (chapter === undefined) throw new Error(`找不到章 "${chapterId}"`);
  return chapter;
}

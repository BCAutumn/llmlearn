import { PARTS } from '../../../definitions/curriculum';
import type {
  ChapterModel,
  Curriculum,
  RawChapter,
  RawSection,
  SectionModel,
} from '../../../definitions/model';

/**
 * 把章、节的原始内容条目组装成课程模型，并检查结构规则。
 *
 * 结构错误直接抛错让构建失败：目录结构错了，读者看到的就是错的书。
 */

export function parseSectionId(id: string): { chapterId: string; slug: string } {
  const parts = id.split('/');
  const [chapterId, slug] = parts;
  if (parts.length !== 2 || chapterId === undefined || slug === undefined) {
    throw new Error(`小节文件必须放在 src/content/sections/<章id>/<小节>.mdx，实际 id 为 "${id}"`);
  }
  return { chapterId, slug };
}

export function buildCurriculum(
  rawChapters: readonly RawChapter[],
  rawSections: readonly RawSection[],
): Curriculum {
  const chapterIds = new Set(rawChapters.map((c) => c.id));
  assertUniqueChapterNumbers(rawChapters);

  const sectionsByChapter = new Map<string, RawSection[]>();
  for (const section of rawSections) {
    const { chapterId } = parseSectionId(section.id);
    if (!chapterIds.has(chapterId)) {
      throw new Error(
        `小节 "${section.id}" 所属的章 "${chapterId}" 不存在，请先建立 src/content/chapters/${chapterId}.yaml`,
      );
    }
    const list = sectionsByChapter.get(chapterId) ?? [];
    list.push(section);
    sectionsByChapter.set(chapterId, list);
  }

  const chapters: ChapterModel[] = [...rawChapters]
    .sort((a, b) => a.data.number - b.data.number)
    .map((chapter) => {
      const raw = sectionsByChapter.get(chapter.id) ?? [];
      if (chapter.data.status === 'planned' && raw.length > 0) {
        throw new Error(
          `第 ${chapter.data.number} 章状态为 planned，但已经有小节文件；开始写作时请把状态改为 draft`,
        );
      }
      return { id: chapter.id, ...chapter.data, sections: orderSections(chapter.data.number, raw) };
    });

  const parts = PARTS.map((part) => ({
    ...part,
    chapters: chapters.filter((chapter) => chapter.part === part.id),
  }));

  return { parts, chapters };
}

function assertUniqueChapterNumbers(rawChapters: readonly RawChapter[]): void {
  const seen = new Map<number, string>();
  for (const chapter of rawChapters) {
    const other = seen.get(chapter.data.number);
    if (other !== undefined) {
      throw new Error(`章号 ${chapter.data.number} 重复：${other} 与 ${chapter.id}`);
    }
    seen.set(chapter.data.number, chapter.id);
  }
}

function orderSections(chapterNumber: number, raw: readonly RawSection[]): SectionModel[] {
  const sorted = [...raw].sort((a, b) => a.data.order - b.data.order);
  sorted.forEach((section, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && previous.data.order === section.data.order) {
      throw new Error(`同一章里两个小节的 order 相同：${previous.id} 与 ${section.id}`);
    }
  });
  return sorted.map((section, index) => {
    const { chapterId, slug } = parseSectionId(section.id);
    return {
      id: section.id,
      chapterId,
      slug,
      number: `${chapterNumber}.${index + 1}`,
      title: section.data.title,
      lede: section.data.lede,
      status: section.data.status,
      sources: section.data.sources,
    };
  });
}

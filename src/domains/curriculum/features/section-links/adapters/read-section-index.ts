import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { chapterSchema, sectionSchema } from '../../../definitions/curriculum';
import type { SectionLinkTarget } from '../functions/remark-section-links';

/**
 * 在 Astro 内容层之外读取全部已成稿的小节编号与标题，供构建期 remark 插件把
 * 正文里的“第 X.Y 节”自动变成可点击的站内跳转链接。
 *
 * 与 readConceptFiles 采用同一模式：直接复用课程领域 definitions 里的 schema，
 * 不跨 feature 引用 catalog 内部实现，保持领域内模块边界清晰。
 */
export function readSectionIndex(contentDirectory: URL): Map<string, SectionLinkTarget> {
  const baseDir = fileURLToPath(contentDirectory);
  const chaptersDir = join(baseDir, 'chapters');
  const sectionsDir = join(baseDir, 'sections');

  const chapterNumbers = new Map<string, number>();
  for (const file of readdirSync(chaptersDir)
    .filter((f) => extname(f) === '.yaml')
    .sort()) {
    const chapterId = basename(file, '.yaml');
    const parsed = chapterSchema.parse(parse(readFileSync(join(chaptersDir, file), 'utf8')));
    chapterNumbers.set(chapterId, parsed.number);
  }

  const index = new Map<string, SectionLinkTarget>();
  for (const chapterId of readdirSync(sectionsDir).sort()) {
    const chapterNumber = chapterNumbers.get(chapterId);
    if (chapterNumber === undefined) continue;
    for (const file of readdirSync(join(sectionsDir, chapterId))
      .filter((f) => extname(f) === '.mdx')
      .sort()) {
      const text = readFileSync(join(sectionsDir, chapterId, file), 'utf8');
      const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
      if (match?.[1] === undefined) {
        throw new Error(`小节 ${chapterId}/${file} 缺少 frontmatter`);
      }
      const parsed = sectionSchema.parse(parse(match[1]));
      const slug = basename(file, '.mdx');
      const number = `${chapterNumber}.${parsed.order}`;
      index.set(number, {
        chapterId,
        slug,
        number,
        title: parsed.title,
      });
    }
  }
  return index;
}

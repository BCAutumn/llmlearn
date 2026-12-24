import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { chapterSchema, sectionSchema } from '../../src/domains/curriculum/definitions/curriculum';
import type { RawChapter, RawSection } from '../../src/domains/curriculum/definitions/model';
import { buildCurriculum } from '../../src/domains/curriculum/features/catalog/functions/build-curriculum';
import { findConceptGraphIssues } from '../../src/domains/glossary/shared/concept-graph/concept-graph';
import { renderConceptText } from '../../src/domains/glossary/shared/concept-text/render-concept-text';
import { readConceptFiles } from '../../src/domains/glossary/features/term-markup/adapters/read-concept-files';

/**
 * 内容完整性检查：直接读取仓库里的真实内容文件。
 * 作者改完内容先跑这个测试，比等整站构建失败更快，报错也更具体。
 */
const contentDir = fileURLToPath(new URL('../../src/content/', import.meta.url));
const concepts = readConceptFiles(new URL('../../src/content/concepts/', import.meta.url));

function readChapters(): RawChapter[] {
  const dir = join(contentDir, 'chapters');
  return readdirSync(dir).map((file) => ({
    id: basename(file, '.yaml'),
    data: chapterSchema.parse(parse(readFileSync(join(dir, file), 'utf8'))),
  }));
}

interface SectionFile {
  readonly raw: RawSection;
  readonly body: string;
}

function readSections(): SectionFile[] {
  const dir = join(contentDir, 'sections');
  return readdirSync(dir).flatMap((chapterId) =>
    readdirSync(join(dir, chapterId)).map((file) => {
      const text = readFileSync(join(dir, chapterId, file), 'utf8');
      const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
      if (match?.[1] === undefined || match[2] === undefined)
        throw new Error(`${file} 缺少 frontmatter`);
      return {
        raw: {
          id: `${chapterId}/${basename(file, '.mdx')}`,
          data: sectionSchema.parse(parse(match[1])),
        },
        body: match[2],
      };
    }),
  );
}

describe('内容完整性', () => {
  const sections = readSections();

  it('章与节能组装成合法的课程结构', () => {
    expect(() =>
      buildCurriculum(
        readChapters(),
        sections.map((s) => s.raw),
      ),
    ).not.toThrow();
  });

  it('概念图没有悬空引用和先修环', () => {
    expect(findConceptGraphIssues(concepts)).toEqual([]);
  });

  it('概念卡的“系统讲解于”指向真实存在的小节', () => {
    const sectionIds = new Set(sections.map((s) => s.raw.id));
    const dangling = concepts.filter(
      (c) => c.introducedIn !== undefined && !sectionIds.has(c.introducedIn),
    );
    expect(dangling.map((c) => `${c.id} → ${c.introducedIn ?? ''}`)).toEqual([]);
  });

  it('每张概念卡的正文都能渲染（公式语法正确、链接有效）', () => {
    const names = new Map(concepts.map((c) => [c.id, c.name]));
    for (const concept of concepts) {
      expect(() =>
        renderConceptText(concept.body, {
          nameOf: (id) => names.get(id),
          hrefFor: (id) => `/concepts/${id}/`,
        }),
      ).not.toThrow();
    }
  });

  it('中文加粗写法不会失效：** 不能紧贴在中文标点内侧且外侧紧跟文字', () => {
    // CommonMark 的规则：结尾的 ** 前面是标点、后面紧跟文字时不算结尾，加粗会整段失效。
    // 例如“**为什么？**因为”要写成“**为什么**？因为”。同时覆盖小节正文与概念卡正文。
    const closing = /\*\*[^*\n]+?[，。？！：；、“”‘’（）]\*\*(?=[^\s*，。？！：；、])/u;
    const opening = /(?<=[^\s*，。？！：；、])\*\*[“‘（][^*\n]+?\*\*/u;
    const sectionProblems = sections.flatMap((s) =>
      s.body
        .split('\n')
        .flatMap((line, index) =>
          closing.test(line) || opening.test(line)
            ? [`${s.raw.id}:${index + 1}  ${line.trim().slice(0, 40)}`]
            : [],
        ),
    );
    const conceptProblems = concepts.flatMap((c) =>
      c.body
        .split('\n')
        .flatMap((line, index) =>
          closing.test(line) || opening.test(line)
            ? [`concept:${c.id}:${index + 1}  ${line.trim().slice(0, 40)}`]
            : [],
        ),
    );
    expect([...sectionProblems, ...conceptProblems]).toEqual([]);
  });

  it('行内公式 $...$ 不跨行：拆到两行的公式会渲染失败', () => {
    const problems = sections.flatMap((s) =>
      s.body.split('\n').flatMap((line, index) => {
        if (line.trim() === '$$') return [];
        const dollars = line.replace(/\\\$/g, '').replace(/\$\$/g, '').split('$').length - 1;
        return dollars % 2 === 1 ? [`${s.raw.id}:${index + 1}  ${line.trim().slice(0, 40)}`] : [];
      }),
    );
    expect(problems).toEqual([]);
  });
});

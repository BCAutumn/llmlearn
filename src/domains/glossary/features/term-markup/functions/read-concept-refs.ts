import { z } from 'astro/zod';
import { CONCEPT_REFS_FRONTMATTER_KEY } from './remark-concept-links';

const refsSchema = z.object({ [CONCEPT_REFS_FRONTMATTER_KEY]: z.array(z.string()).default([]) });

/**
 * 从 render() 返回的 remarkPluginFrontmatter 里取出本页引用的概念 id。
 * 那个对象在 Astro 里是无类型的，这里用 schema 读取，避免无类型数据流进页面。
 */
export function readConceptRefs(remarkFrontmatter: unknown): string[] {
  return refsSchema.parse(remarkFrontmatter ?? {})[CONCEPT_REFS_FRONTMATTER_KEY];
}

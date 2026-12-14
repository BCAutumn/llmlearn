/**
 * Astro 内容集合配置（文件位置由框架固定）。
 *
 * 这里只做“把文件夹接到 schema 上”的胶水工作，schema 本身定义在各自的领域里：
 * 课程结构在 curriculum，概念卡在 glossary。
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { chapterSchema, sectionSchema } from './domains/curriculum/definitions/curriculum';
import { conceptSchema } from './domains/glossary/definitions/concept';

const chapters = defineCollection({
  loader: glob({ base: './src/content/chapters', pattern: '*.yaml' }),
  schema: chapterSchema,
});

const sections = defineCollection({
  loader: glob({ base: './src/content/sections', pattern: '**/*.mdx' }),
  schema: sectionSchema,
});

const concepts = defineCollection({
  loader: glob({ base: './src/content/concepts', pattern: '*.yaml' }),
  schema: conceptSchema,
});

export const collections = { chapters, sections, concepts };

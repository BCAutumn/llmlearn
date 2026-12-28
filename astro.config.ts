import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { conceptPath, sectionPath } from './src/app/routing/paths';
import { readSectionIndex } from './src/domains/curriculum/features/section-links/adapters/read-section-index';
import { remarkSectionLinks } from './src/domains/curriculum/features/section-links/functions/remark-section-links';
import { readConceptFiles } from './src/domains/glossary/features/term-markup/adapters/read-concept-files';
import { remarkConceptLinks } from './src/domains/glossary/features/term-markup/functions/remark-concept-links';

// 部署到子路径时（例如 GitHub Pages 的 /llmlearn/）通过环境变量传入，本地开发默认根路径。
const base = process.env['BASE_PATH'] ?? '/';
const site = process.env['SITE_URL'];
// 端到端测试会在子路径下另建一份产物，避免覆盖默认的 dist/
const outDir = process.env['OUT_DIR'] ?? './dist';

// 概念卡与小节索引在构建开始时各读一次：正文里的 [[id]] 必须存在，已成稿的“第 X.Y 节”自动转为站内跳转。
const concepts = new Map(
  readConceptFiles(new URL('./src/content/concepts/', import.meta.url)).map((c) => [c.id, c]),
);
const sections = readSectionIndex(new URL('./src/content/', import.meta.url));

export default defineConfig({
  ...(site === undefined ? {} : { site }),
  base,
  outDir,
  // 所有页面都是目录形式（/learn/x/），链接统一以斜杠结尾，静态托管下不会出现重定向。
  trailingSlash: 'always',
  // Astro 7 默认按 JSX 规则压缩空白，会吃掉行内元素之间的空格；教材正文需要 HTML 的空白语义。
  compressHTML: true,
  integrations: [mdx(), react()],
  markdown: {
    processor: unified({
      remarkPlugins: [
        remarkMath,
        [remarkConceptLinks, { concepts, hrefFor: (id: string) => conceptPath(base, id) }],
        [
          remarkSectionLinks,
          {
            sections,
            hrefFor: (chapterId: string, slug: string) => sectionPath(base, chapterId, slug),
          },
        ],
      ],
      rehypePlugins: [rehypeKatex],
      // 中文正文直接使用全角引号，不需要把英文直引号自动改成弯引号。
      smartypants: false,
    }),
  },
});

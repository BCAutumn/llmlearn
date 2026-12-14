import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { conceptPath } from './src/app/routing/paths';
import { readConceptFiles } from './src/domains/glossary/features/term-markup/adapters/read-concept-files';
import { remarkConceptLinks } from './src/domains/glossary/features/term-markup/functions/remark-concept-links';

// 部署到子路径时（例如 GitHub Pages 的 /llmlearn/）通过环境变量传入，本地开发默认根路径。
const base = process.env['BASE_PATH'] ?? '/';
const site = process.env['SITE_URL'];
// 端到端测试会在子路径下另建一份产物，避免覆盖默认的 dist/
const outDir = process.env['OUT_DIR'] ?? './dist';

// 概念卡在构建开始时读一次：正文里的 [[id]] 必须指向存在的概念，否则构建失败。
const concepts = new Map(
  readConceptFiles(new URL('./src/content/concepts/', import.meta.url)).map((c) => [c.id, c]),
);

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
      ],
      rehypePlugins: [rehypeKatex],
      // 中文正文直接使用全角引号，不需要把英文直引号自动改成弯引号。
      smartypants: false,
    }),
  },
});

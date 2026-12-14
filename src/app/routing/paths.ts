/**
 * 站内路径的唯一来源。
 *
 * 站点可能部署在子路径下（例如 GitHub Pages 的 /llmlearn/），所以任何站内链接都
 * 必须经过这里拼上 base，不能在组件里手写 "/concepts/..."。
 * 这些函数接收 base 参数而不是直接读 import.meta.env，是因为 astro.config
 * 在 Vite 环境变量可用之前就要用它们生成概念链接。
 */

export function withBase(base: string, path: string): string {
  const head = base.endsWith('/') ? base : `${base}/`;
  const tail = path.startsWith('/') ? path.slice(1) : path;
  return `${head}${tail}`;
}

export function conceptPath(base: string, conceptId: string): string {
  return withBase(base, `concepts/${conceptId}/`);
}

export function conceptIndexPath(base: string): string {
  return withBase(base, 'concepts/');
}

export function chapterPath(base: string, chapterId: string): string {
  return withBase(base, `learn/${chapterId}/`);
}

export function sectionPath(base: string, chapterId: string, sectionSlug: string): string {
  return withBase(base, `learn/${chapterId}/${sectionSlug}/`);
}

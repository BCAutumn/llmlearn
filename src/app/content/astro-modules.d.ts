/**
 * 给不认识 .astro 文件的工具（typescript-eslint、vitest）一个 .astro 模块的类型。
 * astro check 有自己的语言服务，会解析到真实组件，这个通配声明只在它解析不到时才生效。
 */
declare module '*.astro' {
  import type { MarkdownInstance } from 'astro';

  const component: MarkdownInstance<Record<string, unknown>>['Content'];
  export default component;
}

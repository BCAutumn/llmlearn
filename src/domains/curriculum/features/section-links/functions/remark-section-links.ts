import type { PhrasingContent, Root, Text } from 'mdast';
import { SKIP, visit } from 'unist-util-visit';

/**
 * remark 插件：把正文里指向已存在小节的“第 X.Y 节”变成可点击的站内跳转链接。
 *
 * 为什么用自动匹配而不是让作者手写路径：全书已有上百处跨节回指，手写路径不仅繁琐，
 * 一旦调整小节顺序或部署到子路径（如 /llmlearn/）还极易失效。未成稿的规划章节
 * （例如“第 11.2 节”）不会命中索引，保持纯文本，绝不生成死链。
 */

export interface SectionLinkTarget {
  readonly chapterId: string;
  readonly slug: string;
  readonly number: string;
  readonly title: string;
}

export interface RemarkSectionLinksOptions {
  readonly sections: ReadonlyMap<string, SectionLinkTarget>;
  readonly hrefFor: (chapterId: string, slug: string) => string;
}

/** 自定义 mdast 节点：remark-rehype 按 data.hName 渲染为带跳转提示的 <a>。 */
export interface SectionRefNode {
  type: 'sectionRef';
  sectionNumber: string;
  data: {
    hName: 'a';
    hProperties: Record<string, string>;
  };
  children: Text[];
}

declare module 'mdast' {
  interface PhrasingContentMap {
    sectionRef: SectionRefNode;
  }
}

const SECTION_REF_RE = /(?:第\s*)?(\d+\.\d+)\s*节/g;

export function remarkSectionLinks(options: RemarkSectionLinksOptions) {
  const { sections, hrefFor } = options;

  return function transform(tree: Root): void {
    visit(tree, 'text', (node, index, parent) => {
      if (parent === undefined || index === undefined) return undefined;
      if (parent.type === 'link' || parent.type === 'linkReference' || parent.type === 'heading') {
        return undefined;
      }

      SECTION_REF_RE.lastIndex = 0;
      let match = SECTION_REF_RE.exec(node.value);
      if (match === null) return undefined;

      const replacement: PhrasingContent[] = [];
      let cursor = 0;
      let replaced = false;

      while (match !== null) {
        const fullText = match[0];
        const number = match[1];
        const start = match.index;
        const target = number === undefined ? undefined : sections.get(number);

        if (target !== undefined) {
          if (start > cursor) {
            replacement.push({ type: 'text', value: node.value.slice(cursor, start) });
          }
          replacement.push({
            type: 'sectionRef',
            sectionNumber: target.number,
            data: {
              hName: 'a',
              hProperties: {
                className: 'section-ref',
                href: hrefFor(target.chapterId, target.slug),
                title: `跳转查看 ${target.number} ${target.title}`,
              },
            },
            children: [{ type: 'text', value: fullText }],
          });
          cursor = start + fullText.length;
          replaced = true;
        }
        match = SECTION_REF_RE.exec(node.value);
      }

      if (!replaced) return undefined;
      if (cursor < node.value.length) {
        replacement.push({ type: 'text', value: node.value.slice(cursor) });
      }

      parent.children.splice(index, 1, ...replacement);
      return [SKIP, index + replacement.length];
    });
  };
}

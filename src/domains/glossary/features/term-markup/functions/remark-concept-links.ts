import type { PhrasingContent, Root, Text } from 'mdast';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import type { ConceptId } from '../../../definitions/concept';
import { hasConceptRef, parseConceptRefs } from '../../../shared/concept-text/parse-concept-refs';

/**
 * remark 插件：把正文里的 `[[id]]` 变成指向概念页的链接。
 *
 * 为什么输出 <a> 而不是 <button>：没有 JavaScript 时它仍然能跳转到概念页；
 * 有 JavaScript 时，概念卡组件拦截点击，在侧栏打开卡片（渐进增强）。
 *
 * 引用到不存在的概念会让构建失败，并指出文件和行号。宁可构建失败，
 * 也不能让读者点开一个空卡片。
 */

/** 插件写进 frontmatter 的字段名，页面据此只打包本页用到的概念。 */
export const CONCEPT_REFS_FRONTMATTER_KEY = 'conceptRefs';

export interface ConceptLinkTarget {
  readonly name: string;
}

export interface RemarkConceptLinksOptions {
  readonly concepts: ReadonlyMap<ConceptId, ConceptLinkTarget>;
  readonly hrefFor: (id: ConceptId) => string;
}

/** 自定义 mdast 节点：remark-rehype 会按 data.hName 把它转成 <a>。 */
export interface ConceptRefNode {
  type: 'conceptRef';
  conceptId: ConceptId;
  data: {
    hName: 'a';
    hProperties: Record<string, string>;
  };
  children: Text[];
}

declare module 'mdast' {
  interface PhrasingContentMap {
    conceptRef: ConceptRefNode;
  }
}

export function remarkConceptLinks(options: RemarkConceptLinksOptions) {
  const { concepts, hrefFor } = options;

  return function transform(tree: Root, file: VFile): void {
    const referenced = new Set<ConceptId>();

    visit(tree, 'text', (node, index, parent) => {
      if (parent === undefined || index === undefined) return undefined;
      const segments = parseConceptRefs(node.value);
      if (!hasConceptRef(segments)) return undefined;

      if (parent.type === 'link' || parent.type === 'linkReference') {
        file.fail('概念链接不能写在普通链接里面，请把 [[...]] 移到链接外。', node);
      }

      const replacement: PhrasingContent[] = segments.map((segment) => {
        if (segment.kind === 'text') return { type: 'text', value: segment.value };
        const target = concepts.get(segment.id);
        if (target === undefined) {
          file.fail(
            `未知概念 "${segment.id}"：请先在 src/content/concepts/${segment.id}.yaml 建立概念卡，或检查拼写。`,
            node,
          );
        }
        referenced.add(segment.id);
        return {
          type: 'conceptRef',
          conceptId: segment.id,
          data: {
            hName: 'a',
            hProperties: {
              className: 'term',
              href: hrefFor(segment.id),
              'data-concept': segment.id,
            },
          },
          children: [{ type: 'text', value: segment.label ?? target.name }],
        };
      });

      parent.children.splice(index, 1, ...replacement);
      // 跳过刚插入的节点，避免重复处理
      return [SKIP, index + replacement.length];
    });

    const astro = file.data.astro;
    if (astro !== undefined) {
      astro.frontmatter = { ...astro.frontmatter, [CONCEPT_REFS_FRONTMATTER_KEY]: [...referenced] };
    }
  };
}

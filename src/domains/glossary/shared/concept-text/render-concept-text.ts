import katex from 'katex';
import { parseConceptRefs } from './parse-concept-refs';

/**
 * 概念卡正文的渲染与纯文本化。
 *
 * 卡片正文只支持三样东西：段落（空行分隔）、行内公式 `$...$`、概念链接 `[[id]]`。
 * 渲染在构建期完成：公式由 KaTeX 转成 HTML，浏览器端不需要加载 KaTeX 脚本。
 */

export interface ConceptTextContext {
  readonly nameOf: (id: string) => string | undefined;
  readonly hrefFor: (id: string) => string;
}

type MathSegment =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'math'; readonly tex: string };

// `$...$`，不跨行；允许用 \$ 写字面上的美元符号
const MATH_PATTERN = /(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;

function splitMath(paragraph: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let cursor = 0;
  for (const match of paragraph.matchAll(MATH_PATTERN)) {
    const tex = match[1];
    if (tex === undefined) continue;
    if (match.index > cursor)
      segments.push({ kind: 'text', value: paragraph.slice(cursor, match.index) });
    segments.push({ kind: 'math', tex });
    cursor = match.index + match[0].length;
  }
  if (cursor < paragraph.length) segments.push({ kind: 'text', value: paragraph.slice(cursor) });
  return segments;
}

function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, '').trim())
    .filter((p) => p !== '');
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function labelFor(id: string, label: string | undefined, context: ConceptTextContext): string {
  const resolved = label ?? context.nameOf(id);
  if (resolved === undefined) throw new Error(`概念卡正文引用了未知概念 "${id}"`);
  return resolved;
}

/** 渲染成 HTML。未知概念或错误的公式直接抛错，让构建失败。 */
export function renderConceptText(text: string, context: ConceptTextContext): string {
  return paragraphsOf(text)
    .map((paragraph) => {
      const html = splitMath(paragraph)
        .map((segment) => {
          if (segment.kind === 'math') {
            return katex.renderToString(segment.tex.replace(/\\\$/g, '$'), {
              throwOnError: true,
              output: 'html',
            });
          }
          return parseConceptRefs(segment.value.replace(/\\\$/g, '$'))
            .map((part) =>
              part.kind === 'text'
                ? escapeHtml(part.value)
                : `<a class="term" href="${escapeHtml(context.hrefFor(part.id))}" data-concept="${part.id}">${escapeHtml(labelFor(part.id, part.label, context))}</a>`,
            )
            .join('');
        })
        .join('');
      return `<p>${html}</p>`;
    })
    .join('');
}

/**
 * 转成纯文本，用于发给 AI 的提示词：概念链接换成显示文字，公式保留 LaTeX 原文
 * （大模型都读得懂 LaTeX，保留原文比转写更准确）。
 */
export function conceptTextToPlain(
  text: string,
  context: Pick<ConceptTextContext, 'nameOf'>,
): string {
  return paragraphsOf(text)
    .map((paragraph) =>
      parseConceptRefs(paragraph)
        .map((part) =>
          part.kind === 'text' ? part.value : (part.label ?? context.nameOf(part.id) ?? part.id),
        )
        .join(''),
    )
    .join('\n\n');
}

/** 正文里引用到的概念 id，用于概念图校验。 */
export function conceptRefsIn(text: string): string[] {
  return parseConceptRefs(text).flatMap((part) => (part.kind === 'ref' ? [part.id] : []));
}

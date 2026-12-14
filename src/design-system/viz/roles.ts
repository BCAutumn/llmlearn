/**
 * 教学用色的角色名。组件只接受角色名，不接受任意颜色值，
 * 保证“橙色永远是查询、蓝色永远是键”这类约定在全书不被打破。
 */
export type InkRole = 'q' | 'k' | 'v' | 'ink';

export const ROLE_COLOR: Record<InkRole, string> = {
  q: 'var(--ink-q)',
  k: 'var(--ink-k)',
  v: 'var(--ink-v)',
  ink: 'var(--color-ink)',
};

export const ROLE_WASH: Record<InkRole, string> = {
  q: 'var(--ink-q-wash)',
  k: 'var(--ink-k-wash)',
  v: 'var(--ink-v-wash)',
  ink: 'var(--color-surface-2)',
};

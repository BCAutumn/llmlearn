/**
 * 顺序色：数值越大，墨色越浓（见 tokens.css 的“顺序色”）。
 * 返回可直接用于 style 的背景色和字色，字色随底色深浅自动切换以保证可读。
 */
// 用 type 而不是 interface：React 的 CSSProperties 带有 --* 索引签名，只有对象字面量类型能隐式满足它
export type HeatStyle = {
  readonly background: string;
  readonly color: string;
};

/** t 为 0 到 1 之间的强度，超出范围会被截断。 */
export function heatStyle(t: number): HeatStyle {
  const clamped = Math.min(1, Math.max(0, t));
  // 最浓只到 88%，保留一点层次，避免纯黑格子吞掉网格线
  const percent = Math.round(clamped * 88);
  return {
    background: `color-mix(in oklab, var(--seq-high) ${percent}%, var(--seq-low))`,
    color: percent > 52 ? 'var(--color-bg)' : 'var(--color-ink)',
  };
}

/**
 * 发散色：带正负号的数值，正数偏 --div-pos，负数偏 --div-neg，0 是中性灰（见 tokens.css 的“发散色”）。
 * t 为 −1 到 1 之间的数，超出范围会被截断。
 */
export function divergingStyle(t: number): HeatStyle {
  const clamped = Math.min(1, Math.max(-1, t));
  // 两端只到 80%：最深的格子仍留一点中间灰，和顺序色一样保留层次
  const percent = Math.round(Math.abs(clamped) * 80);
  const pole = clamped < 0 ? 'var(--div-neg)' : 'var(--div-pos)';
  return {
    background: `color-mix(in oklab, ${pole} ${percent}%, var(--div-mid))`,
    color: percent > 55 ? 'var(--color-bg)' : 'var(--color-ink)',
  };
}

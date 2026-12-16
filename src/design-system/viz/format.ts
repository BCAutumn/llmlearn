/**
 * 数字的显示格式。教材里负号用真正的减号“−”（U+2212），比连字符更长更清楚；
 * 四舍五入后的 −0 显示为 0，避免读者困惑。
 */
export function formatNumber(value: number, digits = 2): string {
  if (value === Number.POSITIVE_INFINITY) return '∞';
  if (value === Number.NEGATIVE_INFINITY) return '−∞';
  const rounded = Number(value.toFixed(digits));
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return safe.toFixed(digits).replace('-', '−');
}

/** 在乘式里出现的负数要加括号：3 × (−1)。 */
export function formatFactor(value: number, digits = 1): string {
  const text = formatNumber(value, digits);
  return value < 0 && text !== formatNumber(0, digits) ? `(${text})` : text;
}

export function formatPercent(ratio: number, digits = 1): string {
  return `${formatNumber(ratio * 100, digits)}%`;
}

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';

/** 把整数写成下标字符，用于 q₁、k₂ 这类纯文本标签。 */
export function subscript(n: number): string {
  return String(n)
    .split('')
    .map((digit) => SUBSCRIPTS[Number(digit)] ?? digit)
    .join('');
}

const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 把整数写成上标字符，用于 10¹⁸ 这类纯文本标签。负号用上标减号。 */
export function superscript(n: number): string {
  const digits = String(Math.abs(Math.trunc(n)))
    .split('')
    .map((digit) => SUPERSCRIPTS[Number(digit)] ?? digit)
    .join('');
  return n < 0 ? `⁻${digits}` : digits;
}

/**
 * 科学记数法：2.3 × 10¹⁹。尾数和指数直接取自 toExponential：它按十进制写法舍入，
 * 9.95 × 10¹⁸ 这样正好在中间的数进到 1.0 × 10¹⁹，不会因为先除以 10 的幂带进误差而舍成 9.9。
 * 乘号两边用不换行空格，折行时“× 10¹⁹”不会被甩到下一行。
 */
export function formatScientific(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return formatNumber(value, digits);
  if (value === 0) return '0';
  const [mantissa = '0', exponent = '0'] = Math.abs(value).toExponential(digits).split('e');
  const sign = value < 0 ? '−' : '';
  return `${sign}${mantissa}\u00a0×\u00a010${superscript(Number(exponent))}`;
}

import { ROLE_COLOR, type InkRole } from './roles';
import './ValueBars.css';

export interface ValueBar {
  readonly key: string;
  readonly label: string;
  /** 0 到 1 之间，决定条的长度。 */
  readonly ratio: number;
  readonly valueText: string;
}

export interface ValueBarsProps {
  bars: readonly ValueBar[];
  role?: InkRole | undefined;
  /** 每行高度（px）。与旁边一列控件对齐时使用，例如滑块行高 44。 */
  rowHeight?: number | undefined;
  'aria-label': string;
}

/** 一列横向数值条：标签、条、读数各占一列，最长的条也不会挤掉读数。 */
export function ValueBars({
  bars,
  role = 'ink',
  rowHeight = 36,
  'aria-label': label,
}: ValueBarsProps) {
  return (
    <ul
      className="ds-bars"
      aria-label={label}
      style={{ '--bar': ROLE_COLOR[role], '--row-h': `${rowHeight}px` }}
    >
      {bars.map((bar) => (
        <li key={bar.key} className="ds-bars__row">
          <span className="ds-bars__label">{bar.label}</span>
          <span className="ds-bars__track" aria-hidden="true">
            <span
              className="ds-bars__fill"
              style={{ display: 'block', width: `${Math.max(0, Math.min(1, bar.ratio)) * 100}%` }}
            />
          </span>
          <span className="ds-bars__value">{bar.valueText}</span>
        </li>
      ))}
    </ul>
  );
}

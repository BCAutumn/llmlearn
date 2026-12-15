import { formatNumber } from './format';
import { divergingStyle, heatStyle } from './heat';
import { ROLE_COLOR, ROLE_WASH, type InkRole } from './roles';
import './MatrixGrid.css';

export interface MatrixHighlight {
  readonly rows?: readonly number[] | undefined;
  readonly cols?: readonly number[] | undefined;
  /** 用黑框单独强调的一个格子，例如矩阵乘法里正在计算的那个结果。 */
  readonly cell?: readonly [number, number] | undefined;
}

export interface MatrixGridProps {
  /** 矩阵名，可以含 Unicode 上标，例如 "Kᵀ"。 */
  name: string;
  /** 排成上标的一段字，用于 Unicode 没有上标字形的情况，例如 W^Q 的 "Q"。 */
  sup?: string | undefined;
  values: readonly (readonly number[])[];
  role?: InkRole | undefined;
  subtitle?: string | undefined;
  rowLabels?: readonly string[] | undefined;
  colLabels?: readonly string[] | undefined;
  highlight?: MatrixHighlight | undefined;
  /**
   * 按数值填色。true：顺序色，墨越浓值越大；'diverging'：发散色，只用于带正负号的数值。
   */
  heat?: boolean | 'diverging' | undefined;
  /**
   * 发散色的满刻度：绝对值达到它的格子颜色最深。省略时取本矩阵的最大绝对值。
   * 几个矩阵要放在一起比较颜色时，给它们同一个值。
   */
  heatScale?: number | undefined;
  digits?: number | undefined;
  /** 提供时格子变成可聚焦、可点击的按钮。 */
  onCellActivate?: ((row: number, col: number) => void) | undefined;
}

export function MatrixGrid({
  name,
  sup,
  values,
  role = 'ink',
  subtitle,
  rowLabels,
  colLabels,
  highlight,
  heat = false,
  heatScale,
  digits = 0,
  onCellActivate,
}: MatrixGridProps) {
  const cols = values[0]?.length ?? 0;
  // 色阶只按有限的数来定：掩码矩阵里的 −∞ 不参与，否则整张图的颜色都会被它拉坏
  const flat = values.flat().filter((v) => Number.isFinite(v));
  const min = Math.min(...flat);
  const max = Math.max(...flat);
  const absMax = heatScale ?? Math.max(...flat.map((v) => Math.abs(v)));
  const hasRowLabels = rowLabels !== undefined;
  const template = `${hasRowLabels ? 'max-content ' : ''}repeat(${cols}, minmax(42px, max-content))`;

  return (
    <div
      className="ds-matrix"
      style={{ '--accent': ROLE_COLOR[role], '--accent-wash': ROLE_WASH[role] }}
    >
      <div className="ds-matrix__head">
        {role !== 'ink' && (
          <span className="ds-matrix__swatch" style={{ background: ROLE_COLOR[role] }} />
        )}
        <span className="ds-matrix__name">
          {name}
          {sup !== undefined && <sup>{sup}</sup>}
        </span>
        {subtitle !== undefined && <span className="ds-matrix__sub">{subtitle}</span>}
      </div>
      <div
        className="ds-matrix__grid"
        role="table"
        aria-label={sup === undefined ? name : `${name} ${sup}`}
        style={{ gridTemplateColumns: template }}
      >
        {colLabels !== undefined && (
          <div role="row" style={{ display: 'contents' }}>
            {hasRowLabels && <span aria-hidden="true" />}
            {colLabels.map((label) => (
              <span key={label} role="columnheader" className="ds-matrix__axis">
                {label}
              </span>
            ))}
          </div>
        )}
        {values.map((row, i) => (
          <div key={i} role="row" style={{ display: 'contents' }}>
            {rowLabels?.[i] !== undefined && (
              <span role="rowheader" className="ds-matrix__axis ds-matrix__axis--row">
                {rowLabels[i]}
              </span>
            )}
            {row.map((value, j) => {
              const on =
                (highlight?.rows?.includes(i) ?? false) || (highlight?.cols?.includes(j) ?? false);
              const focused = highlight?.cell?.[0] === i && highlight.cell[1] === j;
              const text = formatNumber(value, digits);
              const masked = !Number.isFinite(value);
              const style = masked
                ? undefined
                : heat === 'diverging'
                  ? divergingStyle(absMax === 0 ? 0 : value / absMax)
                  : heat
                    ? heatStyle(max === min ? 0 : (value - min) / (max - min))
                    : undefined;
              return onCellActivate === undefined ? (
                <span
                  key={j}
                  role="cell"
                  className="ds-matrix__cell"
                  data-on={on}
                  data-focus={focused}
                  data-masked={masked || undefined}
                  style={style}
                >
                  {text}
                </span>
              ) : (
                <button
                  key={j}
                  type="button"
                  role="cell"
                  className="ds-matrix__cell"
                  data-on={on}
                  data-focus={focused}
                  data-masked={masked || undefined}
                  style={style}
                  aria-label={`第 ${i + 1} 行第 ${j + 1} 列：${text}`}
                  onPointerEnter={() => onCellActivate(i, j)}
                  onFocus={() => onCellActivate(i, j)}
                  onClick={() => onCellActivate(i, j)}
                >
                  {text}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

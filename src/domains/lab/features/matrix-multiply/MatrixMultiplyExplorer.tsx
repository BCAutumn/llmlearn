import { useEffect, useState } from 'react';
import { formatFactor, formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { matmul, transpose } from '../../shared/math/linear-algebra';
import { explainCell, nextCell } from './functions/explain-cell';
import './MatrixMultiplyExplorer.css';

// 三个查询、三个键，各 2 维。数值选得小而整，读者可以心算核对。
const Q = [
  [1, 2],
  [0, 1],
  [2, -1],
];
const K = [
  [2, 0],
  [1, 1],
  [-1, 2],
];
const KT = transpose(K);
const S = matmul(Q, KT);
const AUTO_INTERVAL_MS = 1700;

const labels = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefix}${subscript(i + 1)}`);

/** 悬停或点按结果矩阵的格子，看它是哪一行和哪一列的点积。 */
export function MatrixMultiplyExplorer() {
  const [cell, setCell] = useState<readonly [number, number]>([0, 1]);
  const [userControlled, setUserControlled] = useState(false);

  // 没人操作时自动轮播，让静止的页面也能“讲”一遍；读者一碰就停，尊重“减少动态效果”设置
  useEffect(() => {
    if (userControlled || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return undefined;
    const timer = window.setInterval(() => setCell((c) => nextCell(3, 3, c)), AUTO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [userControlled]);

  const activate = (row: number, col: number) => {
    setUserControlled(true);
    setCell([row, col]);
  };

  const [i, j] = cell;
  const explanation = explainCell(Q, K, i, j);
  const products = explanation.pairs
    .map(([x, y]) => `${formatFactor(x, 0)} × ${formatFactor(y, 0)}`)
    .join(' + ');

  return (
    <div className="lab-mm">
      <div className="lab-mm__row">
        <MatrixGrid
          name="Q"
          role="q"
          subtitle="3 个查询"
          values={Q}
          rowLabels={labels('q', 3)}
          colLabels={labels('d', 2)}
          highlight={{ rows: [i] }}
        />
        <span className="lab-mm__op" aria-hidden="true">
          ×
        </span>
        <MatrixGrid
          name="Kᵀ"
          role="k"
          subtitle="3 个键，竖着放"
          values={KT}
          rowLabels={labels('d', 2)}
          colLabels={labels('k', 3)}
          highlight={{ cols: [j] }}
        />
        <span className="lab-mm__op" aria-hidden="true">
          =
        </span>
        <MatrixGrid
          name="S = QKᵀ"
          subtitle="所有点积"
          values={S}
          rowLabels={labels('q', 3)}
          colLabels={labels('k', 3)}
          highlight={{ cell: [i, j] }}
          onCellActivate={activate}
        />
      </div>
      <p className="lab-mm__explain" aria-live="polite">
        <span className="lab-mm__calc">
          S{subscript(i + 1)}
          {subscript(j + 1)} = q{subscript(i + 1)} · k{subscript(j + 1)} = {products} ={' '}
          <b>{formatNumber(explanation.value, 0)}</b>
        </span>
        <span className="lab-mm__note">
          Q 的第 {i + 1} 行（橙框）与 Kᵀ 的第 {j + 1} 列（蓝框）逐项相乘再相加。
        </span>
      </p>
    </div>
  );
}

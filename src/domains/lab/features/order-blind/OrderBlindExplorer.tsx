import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { BASE_ORDER, OTHER_ORDERS, WORDS, type Word } from './definitions/sentences';
import { outputDistance, runSentence } from './functions/order-blind';
import './OrderBlindExplorer.css';

type Mode = 'plain' | 'position';
const MODE_OPTIONS: readonly { key: Mode; label: string }[] = [
  { key: 'plain', label: '不加位置编码' },
  { key: 'position', label: '加上位置编码' },
];
const isMode = (key: string): key is Mode => MODE_OPTIONS.some((o) => o.key === key);
const ORDER_OPTIONS = OTHER_ORDERS.map((order, i) => ({ key: String(i), label: order.join('') }));

// 两句话的矩阵用同一个颜色刻度，同样的数才会是同样的颜色
const HEAT_SCALE = Math.max(
  ...[false, true].flatMap((withPosition) =>
    [BASE_ORDER, ...OTHER_ORDERS].flatMap((order) => {
      const run = runSentence(order, withPosition);
      return [...run.inputs, ...run.outputs].flat().map((v) => Math.abs(v));
    }),
  ),
);
// 距离条的满格：所有词序、加位置编码时的最大距离
const MAX_DISTANCE = Math.max(
  ...OTHER_ORDERS.flatMap((order) => WORDS.map((w) => outputDistance(w, BASE_ORDER, order, true))),
);

const rowLabels = (order: readonly Word[]) => order.map((word, pos) => `${pos} ${word}`);

function SentenceRow({
  label,
  order,
  withPosition,
}: {
  label: string;
  order: readonly Word[];
  withPosition: boolean;
}) {
  const run = runSentence(order, withPosition);
  return (
    <div className="lab-order__row">
      <p className="lab-order__label">
        {label}：<b>{order.join('')}</b>
      </p>
      <div className="lab-order__matrices">
        <MatrixGrid
          name="输入"
          subtitle={withPosition ? '词向量 + 位置编码' : '词向量'}
          values={run.inputs}
          rowLabels={rowLabels(order)}
          digits={2}
          heat="diverging"
          heatScale={HEAT_SCALE}
        />
        <span className="lab-order__arrow" aria-hidden="true">
          →
        </span>
        <MatrixGrid
          name="输出"
          subtitle="一层自注意力"
          values={run.outputs}
          rowLabels={rowLabels(order)}
          digits={2}
          heat="diverging"
          heatScale={HEAT_SCALE}
        />
      </div>
    </div>
  );
}

/** 同一组词换个顺序，看自注意力的输出变不变；再加上位置编码对照。 */
export function OrderBlindExplorer() {
  const [mode, setMode] = useState<Mode>('plain');
  const [orderIndex, setOrderIndex] = useState(0);
  const other = OTHER_ORDERS[orderIndex] ?? OTHER_ORDERS[0] ?? BASE_ORDER;
  const withPosition = mode === 'position';
  const distances = WORDS.map((w) => outputDistance(w, BASE_ORDER, other, withPosition));
  const same = distances.every((d) => d < 1e-9);

  // 位置没变的词：加上位置编码后它的输入不变，输出却会变，正文要读者注意这一点
  const stayed = BASE_ORDER.filter((w, pos) => other[pos] === w);
  const positionNote =
    stayed.length === 0
      ? '三个词都换了位置，加上位置编码后输入都变了'
      : `${stayed.map((w) => `“${w}”`).join('、')}在两句话里位置相同，输入一模一样，输出却也变了，因为别的词换了位置`;
  const readout = same
    ? `三个词在两句话里的输出一模一样，只是跟着词换了一行：只看输出，分不出“${BASE_ORDER.join('')}”和“${other.join('')}”。`
    : `${positionNote}。三个词的输出都不同，两句话能区分开了。`;

  return (
    <div className="lab-order">
      <div className="lab-order__controls">
        <div>
          <p className="lab-order__step">位置编码</p>
          <ToggleGroup
            aria-label="位置编码"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(key) => isMode(key) && setMode(key)}
          />
        </div>
        <div>
          <p className="lab-order__step">句子 B 的词序</p>
          <ToggleGroup
            aria-label="句子 B 的词序"
            options={ORDER_OPTIONS}
            value={String(orderIndex)}
            onChange={(key) => setOrderIndex(Number(key))}
          />
        </div>
      </div>

      <SentenceRow label="句子 A" order={BASE_ORDER} withPosition={withPosition} />
      <SentenceRow label="句子 B" order={other} withPosition={withPosition} />

      <div className="lab-order__bars">
        <p className="lab-order__step">同一个词在两句话里的输出，相差多远</p>
        <ValueBars
          aria-label="同一个词在两句话里的输出相差多远"
          rowHeight={28}
          bars={WORDS.map((w, i) => ({
            key: w,
            label: w,
            ratio: (distances[i] ?? 0) / MAX_DISTANCE,
            valueText: formatNumber(distances[i] ?? 0, 2),
          }))}
        />
      </div>

      <p className="lab-order__readout" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}

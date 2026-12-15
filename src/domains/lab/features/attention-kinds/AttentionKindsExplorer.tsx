import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { TARGET_NEXT } from '../../shared/toy-translation/toy-translation';
import { kindView, type AttentionKind } from './functions/attention-kinds';
import './AttentionKindsExplorer.css';

const KIND_OPTIONS: readonly { key: AttentionKind; label: string }[] = [
  { key: 'encoder', label: '编码器的自注意力' },
  { key: 'decoder', label: '解码器的带掩码自注意力' },
  { key: 'cross', label: '交叉注意力' },
];
const MASK_OPTIONS = [
  { key: 'on', label: '加掩码' },
  { key: 'off', label: '不加掩码' },
];

/** 每种注意力的查询、键值从哪来，和论文 §3.2.3 的三条一一对应。 */
const SOURCES: Record<AttentionKind, { q: string; kv: string; mask: string }> = {
  encoder: { q: '原文（编码器上一层）', kv: '原文（编码器上一层）', mask: '不加' },
  decoder: {
    q: '译文（解码器上一层）',
    kv: '译文（解码器上一层）',
    mask: '加：只能看自己和前面的词',
  },
  cross: { q: '译文（解码器上一个子层）', kv: '原文（编码器最后一层的输出）', mask: '不加' },
};

const isKind = (key: string): key is AttentionKind => KIND_OPTIONS.some((o) => o.key === key);

function Arrow() {
  return (
    <span className="lab-kinds__arrow" aria-hidden="true">
      →
    </span>
  );
}

export interface AttentionKindsExplorerProps {
  /** 'mask'：只看解码器的自注意力，可以去掉掩码；省略时三种注意力都能切换。 */
  focus?: 'mask' | undefined;
}

/** 同一个公式的三种用法：选一种注意力、选一行，看它的查询把权重分给了谁。 */
export function AttentionKindsExplorer({ focus }: AttentionKindsExplorerProps) {
  const maskOnly = focus === 'mask';
  const [kind, setKind] = useState<AttentionKind>(maskOnly ? 'decoder' : 'encoder');
  const [maskOn, setMaskOn] = useState(true);
  const [rowChoice, setRowChoice] = useState(3);
  const view = kindView(kind, maskOn);
  // 换一种注意力时行数可能变少（5 行 → 4 行），选中的行跟着收回到范围里
  const row = Math.min(rowChoice, view.rowWords.length - 1);
  const word = view.rowWords[row] ?? '';
  const weights = view.weights[row] ?? [];
  const share = (j: number) => formatPercent(weights[j] ?? 0);
  const spread = view.colWords.map((w, j) => `${w} ${share(j)}`).join('、');
  const next = TARGET_NEXT[row] ?? '';
  const best = weights.reduce((b, w, j) => (w > (weights[b] ?? 0) ? j : b), 0);

  let readout: string;
  if (kind === 'encoder') {
    readout = `“${word}”这一行：查询、键、值都来自原文。原文一开始就完整给出，编码器不加掩码，每个词都看得到整句：${spread}。`;
  } else if (kind === 'cross') {
    readout = `“${word}”这个位置接下来要写“${next}”。它拿译文这边的查询，去和原文每个词的键打分，权重最多的是 ${view.colWords[best] ?? ''}（${share(best)}）。原文是完整给出的，所以不加掩码。`;
  } else if (row === view.rowWords.length - 1) {
    readout = `“${word}”是最后一个位置，要预测“${next}”。它后面没有词，加不加掩码都一样：${spread}。`;
  } else if (maskOn) {
    const seen = view.colWords.slice(0, row + 1).map((w, j) => `${w} ${share(j)}`);
    readout = `“${word}”这个位置要预测下一个词“${next}”。加了掩码，它只能看自己和前面的词：${seen.join('、')}。它右边的分数是 −∞，权重正好是 0。`;
  } else {
    readout = `不加掩码，“${word}”这个位置也看得到它后面的词。它要预测的“${next}”就在输入里，分到了 ${share(row + 1)} 的权重：答案直接被看到了。`;
  }

  const rowOptions = view.rowWords.map((w, i) => ({ key: String(i), label: w }));
  const rowLabels = [...view.rowWords];
  const colLabels = [...view.colWords];
  const shape = `${view.rowWords.length} × ${view.colWords.length}`;
  const source = SOURCES[kind];

  return (
    <div className="lab-kinds">
      <div className="lab-kinds__controls">
        {maskOnly ? (
          <ToggleGroup
            aria-label="掩码"
            options={MASK_OPTIONS}
            value={maskOn ? 'on' : 'off'}
            onChange={(key) => setMaskOn(key === 'on')}
          />
        ) : (
          <ToggleGroup
            aria-label="哪一种注意力"
            options={KIND_OPTIONS}
            value={kind}
            onChange={(key) => isKind(key) && setKind(key)}
          />
        )}
        <ToggleGroup
          aria-label="看哪一行的查询"
          options={rowOptions}
          value={String(row)}
          onChange={(key) => setRowChoice(Number(key))}
        />
      </div>

      {!maskOnly && (
        <dl className="lab-kinds__source">
          <dt>查询 Q</dt>
          <dd>{source.q}</dd>
          <dt>键 K、值 V</dt>
          <dd>{source.kv}</dd>
          <dt>掩码</dt>
          <dd>{source.mask}</dd>
        </dl>
      )}

      <div className="lab-kinds__matrices">
        <MatrixGrid
          name="S ÷ √dₖ"
          subtitle={kind === 'decoder' && maskOn ? `加掩码后，${shape}` : shape}
          values={view.masked}
          rowLabels={rowLabels}
          colLabels={colLabels}
          highlight={{ rows: [row] }}
          heat
          digits={2}
          onCellActivate={(r) => setRowChoice(r)}
        />
        <Arrow />
        <MatrixGrid
          name="A"
          subtitle="按行 softmax"
          values={view.weights}
          rowLabels={rowLabels}
          colLabels={colLabels}
          highlight={{ rows: [row] }}
          heat
          digits={2}
          onCellActivate={(r) => setRowChoice(r)}
        />
      </div>

      <p className="lab-kinds__readout" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}

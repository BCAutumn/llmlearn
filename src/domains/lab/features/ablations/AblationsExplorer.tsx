import { useEffect, useRef, useState, type RefObject } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import {
  LinePlot,
  type LabelPlacement,
  type PlotMarker,
} from '../../../../design-system/viz/LinePlot';
import {
  BASE,
  rowsOf,
  VARIANTS,
  type AblationGroup,
  type AblationRow,
} from './functions/ablations';
import './AblationsExplorer.css';

const GROUPS: readonly { key: AblationGroup; label: string; accessibleName: string }[] = [
  { key: 'A', label: '(A) 头数', accessibleName: 'A 组：头数' },
  { key: 'B', label: '(B) 键的维度', accessibleName: 'B 组：键的维度' },
  { key: 'C', label: '(C) 模型大小', accessibleName: 'C 组：模型大小' },
  { key: 'D', label: '(D) 正则化', accessibleName: 'D 组：正则化' },
  { key: 'E', label: '(E) 位置编码', accessibleName: 'E 组：位置编码' },
  { key: 'big', label: 'big', accessibleName: 'big 模型' },
];

/** 论文对每一组的结论（§6.2），以及本书前面讲到它的地方。 */
const FINDINGS: Record<AblationGroup, string> = {
  A: '改变头数 h，同时让每个头的维度等于 512/h，总计算量不变。论文的结论：单头比最好的设置低 0.9 BLEU，头太多（32 个）也会变差。2.5 节讲过这一组。',
  B: '只把键的维度 d_k 减小，其余不变：16 维、32 维都不如 base。论文的解读是，判断两个位置相不相关并不容易，比点积更精细的打分方式也许有好处。',
  C: '层数 N、宽度 d_model、前馈网络中间层 d_ff，各自加大，困惑度都下降。论文的结论是“和预期一致，模型越大越好”。层数从 6 加到 8 是个例外：困惑度略降，BLEU 却低了 0.3。',
  D: 'dropout 和标签平滑（2.9 节）。不用 dropout，困惑度和 BLEU 都明显变差。不用标签平滑，困惑度反而降到 4.67，BLEU 却降到 25.3：困惑度低，不一定译得好。',
  E: '把正弦位置编码换成可学习的位置嵌入（2.6 节）：困惑度一样，BLEU 只差 0.1，在图上和 base 几乎重合。',
  big: 'big 模型一次改了好几处（d_model 1024、d_ff 4096、16 个头、dropout 0.3），还多训练了 20 万步，是表里困惑度最低、BLEU 最高的一行。',
};

// 每个点的名字往哪边写：按点的位置逐个挑过，挨得近的两个点一个写上面、一个写下面
const PLACEMENT: Record<string, LabelPlacement> = {
  h1: 'right',
  h4: 'above-right',
  h16: 'left',
  h32: 'below-right',
  dk16: 'right',
  dk32: 'right',
  n2: 'left',
  n4: 'below-right',
  n8: 'below',
  d256: 'above',
  d1024: 'below',
  ff1024: 'above-left',
  ff4096: 'above',
  drop0: 'above',
  drop2: 'right',
  ls0: 'left',
  ls2: 'above',
  learned: 'below',
  big: 'right',
};

// 图宽不到这个数（手机竖屏）时，base 附近的几个点挤在一起，文字标签会互相压住，改用圈码
const NARROW_BELOW = 560;
const CIRCLED = '①②③④⑤⑥⑦⑧⑨';

function useNarrow(ref: RefObject<HTMLElement | null>): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const update = () => setNarrow(element.clientWidth < NARROW_BELOW);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return narrow;
}

function isGroup(key: string): key is AblationGroup {
  return GROUPS.some((g) => g.key === key);
}

function rowSummary(row: AblationRow): string {
  return `${row.change}：困惑度 ${formatNumber(row.perplexity, 2)}，BLEU ${formatNumber(row.bleu, 1)}`;
}

/** 论文表 3 的 20 行画在“困惑度—BLEU”平面上：左上角最好。选一组改动，看它们落在哪里。 */
export function AblationsExplorer() {
  const [group, setGroup] = useState<AblationGroup>('A');
  const wrapRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(wrapRef);
  const rows = rowsOf(group);
  const selected = new Set(rows.map((row) => row.key));
  const code = (i: number) => CIRCLED[i] ?? String(i + 1);

  const point = (row: AblationRow) => ({ x: row.perplexity, y: row.bleu });
  const markers: PlotMarker[] = [
    ...VARIANTS.filter((row) => !selected.has(row.key)).map((row): PlotMarker => ({
      key: row.key,
      point: point(row),
      emphasis: 'muted',
    })),
    { key: BASE.key, point: point(BASE), emphasis: 'strong', label: 'base', placement: 'above' },
    ...rows.map((row, i): PlotMarker => ({
      key: row.key,
      point: point(row),
      emphasis: 'strong',
      label: narrow ? code(i) : row.label,
      placement: PLACEMENT[row.key] ?? 'right',
    })),
  ];

  return (
    <div className="lab-abl" ref={wrapRef}>
      <ToggleGroup
        aria-label="看哪一组改动"
        options={GROUPS}
        value={group}
        onChange={(key) => {
          if (isGroup(key)) setGroup(key);
        }}
      />

      <LinePlot
        aria-label={`论文表 3 的困惑度和 BLEU 散点图，当前标出 ${group} 组。${rows.map(rowSummary).join('；')}`}
        height={320}
        x={{ domain: [4.2, 6.3], ticks: [4.5, 5, 5.5, 6], label: '困惑度（越往左越低）' }}
        y={{ domain: [23.5, 26.7], ticks: [24, 25, 26], label: 'BLEU' }}
        series={[]}
        markers={markers}
      />

      <div className="lab-abl__readout" aria-live="polite">
        <p>{FINDINGS[group]}</p>
        <ul>
          <li>{rowSummary(BASE)}</li>
          {rows.map((row, i) => (
            <li key={row.key}>
              {narrow ? `${code(i)} ` : ''}
              {rowSummary(row)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

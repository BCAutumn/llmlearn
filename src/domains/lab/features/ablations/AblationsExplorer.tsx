import { useEffect, useRef, useState, type RefObject } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { LinePlot, type PlotMarker } from '../../../../design-system/viz/LinePlot';
import {
  BASE,
  FINDINGS,
  GROUP_LABELS,
  LABEL_PLACEMENTS,
  rowsOf,
  VARIANTS,
  type AblationGroup,
  type AblationRow,
} from './functions/ablations';
import './AblationsExplorer.css';

const GROUP_KEYS: readonly AblationGroup[] = ['A', 'B', 'C', 'D', 'E', 'big'];

// 图宽不到这个数（手机竖屏）时，base 附近的几个点挤在一起，文字标签放不下，改用圈码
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
  return GROUP_KEYS.some((g) => g === key);
}

/** 每组最多 9 行（测试核对过），圈码够用。 */
const code = (i: number) => CIRCLED[i] ?? String(i + 1);

function rowSummary(row: AblationRow): string {
  return `${row.change}：困惑度 ${formatNumber(row.perplexity, 2)}，BLEU ${formatNumber(row.bleu, 1)}`;
}

/** 一组的读法和数值。圈码只是对照图上的点用的，读屏软件跳过它。 */
function Readout({ group, narrow }: { group: AblationGroup; narrow: boolean }) {
  return (
    <>
      <p>{FINDINGS[group]}</p>
      <ul>
        <li>{rowSummary(BASE)}</li>
        {rowsOf(group).map((row, i) => (
          <li key={row.key}>
            {narrow ? <span aria-hidden="true">{code(i)} </span> : null}
            {rowSummary(row)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** 论文表 3 的 20 行画在“困惑度—BLEU”平面上：左上角最好。选一组改动，看它们落在哪里。 */
export function AblationsExplorer() {
  const [group, setGroup] = useState<AblationGroup>('A');
  const wrapRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(wrapRef);
  const rows = rowsOf(group);
  const selected = new Set(rows.map((row) => row.key));

  const point = (row: AblationRow) => ({ x: row.perplexity, y: row.bleu });
  const markers: PlotMarker[] = [
    ...VARIANTS.filter((row) => !selected.has(row.key)).map((row): PlotMarker => ({
      key: row.key,
      point: point(row),
      emphasis: 'muted',
    })),
    {
      key: BASE.key,
      point: point(BASE),
      emphasis: 'strong',
      label: 'base',
      placement: LABEL_PLACEMENTS[BASE.key],
    },
    ...rows.map((row, i): PlotMarker => ({
      key: row.key,
      point: point(row),
      emphasis: 'strong',
      label: narrow ? code(i) : row.label,
      placement: LABEL_PLACEMENTS[row.key] ?? 'right',
    })),
  ];
  const shown = group === 'big' ? 'big 模型这一行' : `${GROUP_LABELS[group]}这一组`;

  return (
    <div className="lab-abl" ref={wrapRef}>
      <ToggleGroup
        aria-label="看哪一组改动"
        options={GROUP_KEYS.map((key) => ({ key, label: GROUP_LABELS[key] }))}
        value={group}
        onChange={(key) => {
          if (isGroup(key)) setGroup(key);
        }}
      />

      <LinePlot
        aria-label={`论文表 3 的困惑度和 BLEU 散点图，当前标出${shown}。${rows.map(rowSummary).join('；')}`}
        height={320}
        x={{ domain: [4.2, 6.3], ticks: [4.5, 5, 5.5, 6], label: '困惑度（越往左越低）' }}
        y={{ domain: [23.5, 26.7], ticks: [24, 25, 26], label: 'BLEU' }}
        series={[]}
        markers={markers}
      />

      {/* 六组的读数叠在同一格里、只显示选中的一组：格子的高度总是最长那组的高度，
          换组时下面的正文不会上下跳，屏幕宽窄都一样 */}
      <div className="lab-abl__readouts">
        <div className="lab-abl__readout" aria-live="polite">
          <Readout group={group} narrow={narrow} />
        </div>
        {GROUP_KEYS.map((key) => (
          <div key={key} className="lab-abl__sizer" aria-hidden="true">
            <Readout group={key} narrow={narrow} />
          </div>
        ))}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { superscript } from '../../../../design-system/viz/format';
import {
  LinePlot,
  type LabelPlacement,
  type PlotMarker,
} from '../../../../design-system/viz/LinePlot';
import {
  bestPrevious,
  describeChoice,
  plottedRows,
  type LanguagePair,
  type PlottedRow,
} from './functions/translation-results';
import './TranslationResultsExplorer.css';

const PAIRS = [
  { key: 'en-de', label: '英译德' },
  { key: 'en-fr', label: '英译法' },
] as const;

const Y_AXIS: Record<LanguagePair, { domain: [number, number]; ticks: number[] }> = {
  'en-de': { domain: [23.5, 29], ticks: [24, 25, 26, 27, 28, 29] },
  'en-fr': { domain: [37.5, 42.5], ticks: [38, 39, 40, 41, 42] },
};

// 横轴是训练成本取以 10 为底的对数：10¹⁸ 到 10²¹ 跨了三个数量级，按原数画会全挤在左边
const X_DOMAIN: [number, number] = [18, 21.5];
const X_TICKS = [18, 19, 20, 21];

function isPair(key: string): key is LanguagePair {
  return key === 'en-de' || key === 'en-fr';
}

// 选中模型的名字先试写在点的斜上方，压住了别的点或 Transformer 的名字（手机上常见）就换到斜下方、旁边。
// 靠右的点从左边试起，免得名字伸出画布
const CHOSEN_LABEL_RIGHT: readonly LabelPlacement[] = [
  'above-right',
  'below-right',
  'right',
  'above',
  'below',
];
const CHOSEN_LABEL_LEFT: readonly LabelPlacement[] = [
  'above-left',
  'below-left',
  'left',
  'above',
  'below',
];

/** 论文表 2 画成散点：越靠左训练越省，越靠上译得越好。选一个对手，和两个 Transformer 比。 */
export function TranslationResultsExplorer() {
  const [pair, setPair] = useState<LanguagePair>('en-de');
  const [chosenKey, setChosenKey] = useState(bestPrevious('en-de').row.key);

  const points = plottedRows(pair);
  const rivals = points.filter((p) => !p.row.transformer);
  // 换语言对时，原来选的模型可能在新的一列里没有数，就换成这一列此前最好的
  const chosen =
    rivals.find((p) => p.row.key === chosenKey) ??
    rivals.find((p) => p.row.key === bestPrevious(pair).row.key);
  if (chosen === undefined) throw new Error(`表 2 里没有 ${pair} 的对照模型`);

  const at = (p: PlottedRow) => ({ x: Math.log10(p.flops), y: p.bleu });
  // 顺序有讲究：浅色的点先画，选中的点最后画，英译法几个挨得很近的点不会盖住它；
  // 两个 Transformer 的名字先放，选中模型的名字再绕开它们
  const markers: PlotMarker[] = [
    ...rivals
      .filter((p) => p.row.key !== chosen.row.key)
      .map((p): PlotMarker => ({ key: p.row.key, point: at(p), emphasis: 'muted' })),
    ...points
      .filter((p) => p.row.transformer)
      .map((p): PlotMarker => ({
        key: p.row.key,
        point: at(p),
        emphasis: 'strong',
        label: p.row.name,
        placement: 'right',
      })),
    {
      key: chosen.row.key,
      point: at(chosen),
      emphasis: 'strong',
      label: chosen.row.name,
      placement: at(chosen).x > 19.9 ? CHOSEN_LABEL_LEFT : CHOSEN_LABEL_RIGHT,
      guides: true,
    },
  ];

  const yAxis = Y_AXIS[pair];
  return (
    <div className="lab-results">
      <div className="lab-results__controls">
        <ToggleGroup
          aria-label="语言对"
          options={PAIRS}
          value={pair}
          onChange={(key) => {
            if (isPair(key)) setPair(key);
          }}
        />
        <ToggleGroup
          aria-label="和哪个此前的模型比"
          options={rivals.map((p) => ({ key: p.row.key, label: p.row.name }))}
          value={chosen.row.key}
          onChange={setChosenKey}
        />
      </div>

      <LinePlot
        aria-label={`${pair === 'en-de' ? '英译德' : '英译法'}的 BLEU 和训练成本散点图。${describeChoice(pair, chosen)}`}
        height={300}
        x={{
          domain: X_DOMAIN,
          ticks: X_TICKS,
          format: (v) => `10${superscript(v)}`,
          label: '训练成本（浮点运算次数，对数刻度）',
        }}
        y={{ domain: yAxis.domain, ticks: yAxis.ticks, label: 'BLEU' }}
        series={[]}
        markers={markers}
      />

      <p className="lab-results__readout" aria-live="polite">
        {describeChoice(pair, chosen)}
      </p>
    </div>
  );
}

import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatScientific, superscript } from '../../../../design-system/viz/format';
import { LinePlot, type PlotMarker } from '../../../../design-system/viz/LinePlot';
import {
  bestPrevious,
  lookupRow,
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

/** “是 base 的几倍”：大于 10 取整，大于 1 留一位小数，小于 1 留两位。 */
function times(ratio: number): string {
  if (ratio >= 10) return `${Math.round(ratio)} 倍`;
  if (Math.abs(ratio - 1) < 0.005) return '一样多';
  return `${formatNumber(ratio, ratio >= 1 ? 1 : 2)} 倍`;
}

function bleuGap(other: number, transformer: number): string {
  const gap = other - transformer;
  if (Math.abs(gap) < 0.005) return '一样';
  return `${gap > 0 ? '高' : '低'} ${formatNumber(Math.abs(gap), 2)}`;
}

function transformerPoint(pair: LanguagePair, key: 'base' | 'big'): PlottedRow {
  const row = lookupRow(key);
  const point = plottedRows(pair).find((p) => p.row.key === row.key);
  if (point === undefined) throw new Error(`${key} 在 ${pair} 上没有数`);
  return point;
}

function describe(pair: LanguagePair, chosen: PlottedRow): string {
  const base = transformerPoint(pair, 'base');
  const big = transformerPoint(pair, 'big');
  const costBase = times(chosen.flops / base.flops);
  const costBig = times(chosen.flops / big.flops);
  return `${chosen.row.name}：BLEU ${formatNumber(chosen.bleu, 2)}，训练成本 ${formatScientific(chosen.flops)} 次浮点运算。训练成本是 Transformer base 的 ${costBase}、big 的 ${costBig}；BLEU 比 base ${bleuGap(chosen.bleu, base.bleu)}，比 big ${bleuGap(chosen.bleu, big.bleu)}。`;
}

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

  const markers: PlotMarker[] = points.map((p) => {
    const at = { x: Math.log10(p.flops), y: p.bleu };
    if (p.row.transformer) {
      return {
        key: p.row.key,
        point: at,
        emphasis: 'strong',
        label: p.row.name,
        placement: 'right',
      };
    }
    if (p.row.key === chosen.row.key) {
      return {
        key: p.row.key,
        point: at,
        emphasis: 'strong',
        label: p.row.name,
        // 靠右的点把名字写在左边，免得超出画布
        placement: at.x > 19.9 ? 'above-left' : 'above-right',
        guides: true,
      };
    }
    return { key: p.row.key, point: at, emphasis: 'muted' };
  });

  // 浅色的点先画，选中的点画在上面：英译法有几个点挨得很近，不能让浅点盖住选中的点
  markers.sort((a, b) => (a.emphasis === 'muted' ? 0 : 1) - (b.emphasis === 'muted' ? 0 : 1));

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
        aria-label={`${pair === 'en-de' ? '英译德' : '英译法'}的 BLEU 和训练成本散点图。${describe(pair, chosen)}`}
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
        {describe(pair, chosen)}
      </p>
    </div>
  );
}

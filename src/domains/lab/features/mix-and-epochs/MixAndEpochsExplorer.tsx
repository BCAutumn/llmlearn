import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  computeMixEpochs,
  isMixTab,
  LLAMA3_ANNEALING_GAINS,
  MIX_TABS,
  type MixTab,
} from './functions/mix-and-epochs';
import './MixAndEpochsExplorer.css';

/** 数据配比与有效训练轮次（epoch）计算器，以及 Llama 3 退火效果对照。 */
export function MixAndEpochsExplorer() {
  const [tab, setTab] = useState<MixTab>('epochs');
  const [totalB, setTotalB] = useState(300);
  const [wikiPct, setWikiPct] = useState(3);
  const [webtextPct, setWebtextPct] = useState(22);

  const rows = computeMixEpochs(totalB, wikiPct, webtextPct);
  const maxEpoch = Math.max(5, ...rows.map((r) => r.epochs));
  const overLimit = rows.filter((r) => r.overFour);

  return (
    <div className="lab-mae">
      <ToggleGroup
        aria-label="切换配比实验视角"
        options={MIX_TABS}
        value={tab}
        onChange={(key) => {
          if (isMixTab(key)) setTab(key);
        }}
      />

      {tab === 'epochs' ? (
        <>
          <div className="lab-mae__controls">
            <Slider
              label="训练总词元 D"
              labelWidth="7.5em"
              min={100}
              max={1000}
              step={50}
              value={totalB}
              valueText={`${totalB}B`}
              onChange={setTotalB}
            />
            <Slider
              label="维基百科权重"
              labelWidth="7.5em"
              min={1}
              max={10}
              step={1}
              value={wikiPct}
              valueText={`${wikiPct}%`}
              onChange={setWikiPct}
            />
            <Slider
              label="WebText2 权重"
              labelWidth="7.5em"
              min={5}
              max={35}
              step={1}
              value={webtextPct}
              valueText={`${webtextPct}%`}
              onChange={setWebtextPct}
            />
          </div>

          <div className="lab-mae__bars">
            <ValueBars
              aria-label="各数据源在当前配比与总词元预算下的有效训练轮次"
              rowHeight={34}
              bars={rows.map((r) => ({
                key: r.key,
                label: r.label,
                ratio: r.epochs / maxEpoch,
                valueText: `${formatPercent(r.weight, 0)} → ${formatNumber(r.epochs, 2)} 轮${r.overFour ? ' !' : ''}`,
              }))}
            />
          </div>

          <p className="lab-mae__readout" aria-live="polite">
            {overLimit.length === 0 ? (
              <>
                所有数据源的重复轮次都控制在 <b>4 轮以内</b>（Muennighoff 等 2023 发现约 4
                轮以内损失几乎不退化）。像 Common Crawl 体量高达 410B，哪怕占了{' '}
                {formatPercent(rows[0]?.weight ?? 0, 0)} 权重，训练完 {totalB}B 词元也只读了{' '}
                <b>{formatNumber(rows[0]?.epochs ?? 0, 2)} 轮</b>。
              </>
            ) : (
              <>
                注意标有 <b>!</b> 的数据源（{overLimit.map((r) => r.label).join('、')}）已超过{' '}
                <b>4 轮</b>
                警戒线！体量小的优质语料一味拉高采样权重，很快就会变成反复背诵同一批文章，边际收益骤降。
              </>
            )}
          </p>
        </>
      ) : (
        <>
          <div className="lab-mae__bars lab-mae__bars--anneal">
            <ValueBars
              aria-label="Llama 3 退火阶段在 GSM8K 与 MATH 上的验证集提升"
              rowHeight={36}
              bars={LLAMA3_ANNEALING_GAINS.map((g) => ({
                key: g.key,
                label: g.label,
                ratio: g.gainPct / 26,
                valueText: g.key === 'flagship-405b' ? '几乎无变化' : `+${g.gainPct.toFixed(1)}%`,
              }))}
            />
          </div>
          <p className="lab-mae__readout" aria-live="polite">
            Llama 3（§3.1.3、§3.4.3）在预训练末尾把学习率线性降到
            0，同时上采样高质量数学与代码数据（其中 405B 最终退火阶段仅占最后 4,000 万词元）。小模型{' '}
            <b>8B</b> 获益惊人（GSM8K 直接跃升 <b>+24.0%</b>，MATH 涨 <b>+6.4%</b>），而超大模型{' '}
            <b>405B</b> 几乎没有额外涨幅——越小的模型，越吃“考前高质量冲刺”。
          </p>
        </>
      )}
    </div>
  );
}

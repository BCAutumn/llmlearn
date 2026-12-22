import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  computeLedgerEpochs,
  computeMixEpochs,
  isMixTab,
  LLAMA3_ANNEALING_GAINS,
  MIX_TABS,
  type MixTab,
} from './functions/mix-and-epochs';
import './MixAndEpochsExplorer.css';

/** 数据配比与有效训练轮次（epoch）计算器、全章小账单核算，以及 Llama 3 退火效果对照。 */
export function MixAndEpochsExplorer() {
  const [tab, setTab] = useState<MixTab>('epochs');
  const [totalB, setTotalB] = useState(300);
  const [wikiPct, setWikiPct] = useState(3);
  const [webtextPct, setWebtextPct] = useState(22);
  const [ledgerBudgetM, setLedgerBudgetM] = useState(20);

  const rows = computeMixEpochs(totalB, wikiPct, webtextPct);
  const maxEpoch = Math.max(5, ...rows.map((r) => r.epochs));
  const diminishingRows = rows.filter((r) => r.band === 'diminishing');
  const highRepeatRows = rows.filter((r) => r.band === 'high-repeat');

  const ledgerRows = computeLedgerEpochs(ledgerBudgetM);
  const maxLedgerEpoch = Math.max(8, ...ledgerRows.map((r) => r.epochs));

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

      {tab === 'epochs' && (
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
                valueText: `${formatPercent(r.weight, 0)} → ${formatNumber(r.epochs, 2)} 轮${r.band === 'high-repeat' ? ' · 高重复' : r.band === 'diminishing' ? ' · 递减' : ''}`,
              }))}
            />
          </div>

          <p className="lab-mae__readout" aria-live="polite">
            {highRepeatRows.length > 0 ? (
              <>
                {highRepeatRows.map((r) => r.label).join('、')}已超过 <b>16 轮</b>
                （进入高重复区间）：在 Muennighoff 等（2023
                §4）的实验条件下，数据重复的边际收益会随轮次增长持续递减，超过约 16
                轮后额外收益通常很小，且背诵风险上升。
              </>
            ) : diminishingRows.length > 0 ? (
              <>
                {diminishingRows.map((r) => r.label).join('、')}落在 <b>4–16 轮</b>
                区间：超出约 4
                轮后，每多重复一遍的边际收益会逐步低于同等规模的新数据，但并非立刻归零（例如高质量小语料如
                Phi-1 就曾训练约 8 轮）。是否继续重复，取决于有没有更优质的替代新数据。
              </>
            ) : (
              <>
                所有数据源都在 <b>4 轮以内</b>：按 Muennighoff 等（2023 §4）的实验观察，约 4
                轮以内的重复训练与使用独立新数据的损失差距很小。像 Common Crawl 体量高达
                410B，即便占了 {formatPercent(rows[0]?.weight ?? 0, 0)} 权重，训练完 {totalB}B
                也只读了 <b>{formatNumber(rows[0]?.epochs ?? 0, 2)} 轮</b>。
              </>
            )}
          </p>
        </>
      )}

      {tab === 'ledger' && (
        <>
          <div className="lab-mae__controls">
            <Slider
              label="小账单训练预算 D"
              labelWidth="8.5em"
              min={10}
              max={50}
              step={5}
              value={ledgerBudgetM}
              valueText={`${ledgerBudgetM}00 万词元`}
              onChange={setLedgerBudgetM}
            />
          </div>
          <div className="lab-mae__bars">
            <ValueBars
              aria-label="全章 1000 万词元教学小账单在不同训练预算下的各数据源轮次"
              rowHeight={34}
              bars={ledgerRows.map((r) => ({
                key: r.key,
                label: `${r.label}（存 ${formatNumber(r.cleanTokensM * 100, 0)}万）`,
                ratio: r.epochs / maxLedgerEpoch,
                valueText: `${formatPercent(r.weight, 0)} → ${formatNumber(r.epochs, 2)} 轮`,
              }))}
            />
          </div>
          <p className="lab-mae__readout" aria-live="polite">
            这就是 4.1 节留下的问题：手里只有 <b>1,000 万词元</b>，但计划训练{' '}
            <b>{ledgerBudgetM}00 万词元</b>，并不是平均每份都读{' '}
            {formatNumber(ledgerBudgetM / 10, 1)} 轮——在默认配比（50% / 20% / 20% /
            10%）下，普通网页只读 <b>{formatNumber(ledgerRows[0]?.epochs ?? 0, 2)} 轮</b>
            ，编程与数学各读 <b>{formatNumber(ledgerRows[2]?.epochs ?? 0, 2)} 轮</b>
            ，而体量最小、权重又高的百科会读到{' '}
            <b>{formatNumber(ledgerRows[1]?.epochs ?? 0, 2)} 轮</b>。
          </p>
        </>
      )}

      {tab === 'annealing' && (
        <>
          <div className="lab-mae__bars lab-mae__bars--anneal">
            <ValueBars
              aria-label="Llama 3 退火阶段在 GSM8K 与 MATH 上的验证集提升"
              rowHeight={36}
              bars={LLAMA3_ANNEALING_GAINS.map((g) => ({
                key: g.key,
                label: g.label,
                ratio: g.gainPct / 26,
                valueText: g.key === 'flagship-405b' ? '提升微弱' : `+${g.gainPct.toFixed(1)}%`,
              }))}
            />
          </div>
          <p className="lab-mae__readout" aria-live="polite">
            Llama 3 报告（§3.1.3、§3.4.3）在预训练收尾阶段把学习率线性降到
            0，同时上采样高质量数学与代码数据（其中 405B 最终退火阶段仅覆盖最后 4,000
            万词元）。报告观察到 8B 模型在 GSM8K 上提升 <b>+24.0%</b>、MATH 提升 <b>+6.4%</b>
            （沿用原报告百分比写法），而 405B
            旗舰模型额外变化很小。作者推测这可能与超大模型在主训练后已具备较强的推理与上下文学习能力有关，但差异的具体因果机制仍有待进一步验证。
          </p>
        </>
      )}
    </div>
  );
}

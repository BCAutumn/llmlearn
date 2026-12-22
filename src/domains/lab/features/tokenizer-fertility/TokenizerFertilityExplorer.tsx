import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  FERTILITY_TABS,
  isFertilityTab,
  LANGUAGE_PARITY_ROWS,
  LLAMA_COMPRESSION_COMPARE,
  type FertilityTab,
} from './functions/tokenizer-fertility';
import './TokenizerFertilityExplorer.css';

/** 跨语言词元倍数（Petrov 等 2023 表 1 实测），以及 Llama 3 词表扩容后的序列压缩收益。 */
export function TokenizerFertilityExplorer() {
  const [tab, setTab] = useState<FertilityTab>('unfairness');
  const [windowK, setWindowK] = useState(128);
  const [docChars, setDocChars] = useState(10_000);

  const l2Tokens = Math.round(docChars / LLAMA_COMPRESSION_COMPARE[0].charsPerToken);
  const l3Tokens = Math.round(docChars / LLAMA_COMPRESSION_COMPARE[1].charsPerToken);
  const savedPct = ((l2Tokens - l3Tokens) / l2Tokens) * 100;
  const maxPremium = LANGUAGE_PARITY_ROWS[LANGUAGE_PARITY_ROWS.length - 1]?.relativeCost ?? 15.05;

  return (
    <div className="lab-tfert">
      <ToggleGroup
        aria-label="切换分词效率视角"
        options={FERTILITY_TABS}
        value={tab}
        onChange={(key) => {
          if (isFertilityTab(key)) setTab(key);
        }}
      />

      {tab === 'unfairness' ? (
        <>
          <Slider
            label="标称上下文窗口"
            labelWidth="7.5em"
            min={8}
            max={128}
            step={8}
            value={windowK}
            valueText={`${windowK}K 词元`}
            onChange={setWindowK}
          />

          <div className="lab-tfert__bars">
            <ValueBars
              aria-label="Petrov 等（2023）FLORES-200 实测 ChatGPT/GPT-4 分词器跨语言词元倍数与等效窗口"
              rowHeight={34}
              bars={LANGUAGE_PARITY_ROWS.map((row) => ({
                key: row.key,
                label: row.label,
                ratio: row.relativeCost / maxPremium,
                valueText: `${formatNumber(row.relativeCost, 2)}× · 容 ${formatNumber(windowK / row.relativeCost, 1)}K`,
              }))}
            />
          </div>

          <p className="lab-tfert__readout" aria-live="polite">
            依据 Petrov 等（2023 表 1）在 FLORES-200 上对 ChatGPT / GPT-4 分词器的实测：同一张{' '}
            <b>{windowK}K</b> 上下文窗口，读简体中文（1.91×）等效约装{' '}
            <b>{formatNumber(windowK / 1.91, 1)}K</b>，读掸语（15.05×）仅剩等效{' '}
            <b>{formatNumber(windowK / 15.05, 1)}K</b>
            。词元数放大不仅直接推高按词元计费的 API 账单，也会按比例扩大第 3.5 节算过的 KV
            缓存显存并增加解码步数（实际响应时间还受硬件、并发与输出长度影响，未必按同一精确倍数线性变化）。
          </p>
        </>
      ) : (
        <>
          <Slider
            label="英文文档字符数"
            labelWidth="7.5em"
            min={2000}
            max={20000}
            step={2000}
            value={docChars}
            valueText={`${docChars.toLocaleString('en-US')} 字符`}
            onChange={setDocChars}
          />

          <div className="lab-tfert__bars lab-tfert__bars--comp">
            <ValueBars
              aria-label="Llama 2 与 Llama 3 对同一篇英文文档切出的词元数"
              rowHeight={34}
              bars={[
                {
                  key: 'l2',
                  label: 'Llama 2（32K）',
                  ratio: 1,
                  valueText: `${l2Tokens.toLocaleString('en-US')} 词元 · 3.17 字/词元`,
                },
                {
                  key: 'l3',
                  label: 'Llama 3（128K）',
                  ratio: l3Tokens / l2Tokens,
                  valueText: `${l3Tokens.toLocaleString('en-US')} 词元 · 3.94 字/词元`,
                },
              ]}
            />
          </div>

          <p className="lab-tfert__readout" aria-live="polite">
            把词表从 32K 扩到 128K 后，同一篇 {docChars.toLocaleString('en-US')} 字符的英文文档从{' '}
            <b>{l2Tokens.toLocaleString('en-US')}</b> 个词元压到{' '}
            <b>{l3Tokens.toLocaleString('en-US')}</b> 个词元，少算约{' '}
            <b>{formatNumber(savedPct, 1)}%</b> 的序列步数——训练和推理的注意力计算与 KV
            缓存同步受益（但总训练成本并不会严格下降同样百分比，因为嵌入矩阵与输出层也会随之变大）。
          </p>
        </>
      )}
    </div>
  );
}

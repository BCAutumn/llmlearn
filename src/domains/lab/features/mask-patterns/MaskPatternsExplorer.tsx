import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { T5_PREFIX_LENGTH, T5_SENTENCE } from '../../shared/t5-sentence/t5-sentence';
import { canSee, maskKind, type MaskKind } from './functions/mask-patterns';
import './MaskPatternsExplorer.css';

const N = T5_SENTENCE.length;

/** 三个快捷按钮各自把前缀拨到哪里：前缀语言模型取 T5 论文表 3 的切法。 */
const PRESETS: readonly { key: MaskKind; label: string; prefix: number }[] = [
  { key: 'causal', label: '因果掩码（GPT）', prefix: 0 },
  { key: 'prefix', label: '前缀语言模型', prefix: T5_PREFIX_LENGTH },
  { key: 'full', label: '全部可见（BERT）', prefix: N },
];

const isKind = (key: string): key is MaskKind => PRESETS.some((p) => p.key === key);
const listWords = (words: readonly string[]) => words.join(' ');

function kindNote(kind: MaskKind, prefix: number): string {
  if (kind === 'causal') {
    return '因果掩码：每个词只能看自己和左边的词，和 2.8 节解码器的掩码一样。GPT 用的就是它。';
  }
  if (kind === 'full') {
    return '全部可见：每个词都能看整句，不加掩码。BERT 的编码器就是这样，2017 年原版的编码器也是。';
  }
  return `前缀语言模型：前 ${prefix} 个词是给定的前缀，互相全看得见；后面的词只能看前缀、自己和左边。`;
}

/** T5 论文图 3 的三种掩码，用一个“前缀长度”统一起来：拖到 0 是因果掩码，拖到整句是全部可见。 */
export function MaskPatternsExplorer() {
  const [prefix, setPrefix] = useState(0);
  const [row, setRow] = useState(4);
  const kind = maskKind(N, prefix);
  const word = T5_SENTENCE[row] ?? '';
  const seen = T5_SENTENCE.filter((_, j) => canSee(row, j, prefix));
  const unseen = T5_SENTENCE.filter((_, j) => !canSee(row, j, prefix));
  const sight =
    unseen.length === 0
      ? `整句 ${N} 个词都看得见。`
      : `看得见 ${listWords(seen)}（${seen.length} 个），看不见 ${listWords(unseen)}（${unseen.length} 个）。`;
  const prefixText =
    prefix === 0 ? '0 个词' : prefix === N ? `${N} 个词（整句）` : `${prefix} 个词`;

  return (
    <div className="lab-maskp">
      <div className="lab-maskp__controls">
        <ToggleGroup
          aria-label="哪一种掩码"
          options={PRESETS}
          value={kind}
          onChange={(key) => {
            if (isKind(key)) setPrefix(PRESETS.find((p) => p.key === key)?.prefix ?? 0);
          }}
        />
        <Slider
          label="前缀长度"
          min={0}
          max={N}
          step={1}
          value={prefix}
          valueText={prefixText}
          onChange={setPrefix}
        />
      </div>

      <div className="lab-maskp__scroll">
        <div
          className="lab-maskp__grid"
          role="table"
          aria-label="谁能看见谁：每一行是正在算的词，每一列是被看的词"
          style={{ '--n': N }}
        >
          <div role="row" className="lab-maskp__band-row">
            <span className="lab-maskp__corner" aria-hidden="true" />
            {prefix > 0 && (
              <span
                className="lab-maskp__band"
                role="columnheader"
                style={{ gridColumn: `2 / span ${prefix}` }}
              >
                前缀
              </span>
            )}
          </div>
          <div role="row" className="lab-maskp__head-row">
            <span className="lab-maskp__corner" aria-hidden="true" />
            {T5_SENTENCE.map((w, j) => (
              <span
                key={j}
                role="columnheader"
                className="lab-maskp__col"
                data-prefix={j < prefix || undefined}
              >
                {w}
              </span>
            ))}
          </div>
          {T5_SENTENCE.map((w, i) => (
            <div key={i} role="row" className="lab-maskp__row" data-on={i === row || undefined}>
              <span role="rowheader" className="lab-maskp__rowhead">
                <button
                  type="button"
                  className="lab-maskp__rowbtn"
                  aria-pressed={i === row}
                  aria-label={`看第 ${i + 1} 行：${w}`}
                  onClick={() => setRow(i)}
                >
                  {w}
                </button>
              </span>
              {T5_SENTENCE.map((_, j) => {
                const ok = canSee(i, j, prefix);
                return (
                  <span
                    key={j}
                    role="cell"
                    className="lab-maskp__cell"
                    data-seen={ok}
                    aria-label={ok ? '看得见' : '看不见'}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse') setRow(i);
                    }}
                    onClick={() => setRow(i)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="lab-maskp__legend">
        <span className="lab-maskp__legend-item">
          <span className="lab-maskp__key" data-seen="true" aria-hidden="true" />
          看得见
        </span>
        <span className="lab-maskp__legend-item">
          <span className="lab-maskp__key" data-seen="false" aria-hidden="true" />
          看不见（分数设成 −∞）
        </span>
      </p>

      <p className="lab-maskp__readout" aria-live="polite">
        <strong>{word}</strong> 这一行：{sight}
        {kindNote(kind, prefix)}
      </p>
    </div>
  );
}

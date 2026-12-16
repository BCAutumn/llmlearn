import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  bleu,
  matchingPreset,
  MAX_CANDIDATE_LENGTH,
  MAX_ORDER,
  PAPER_REFERENCES,
  PRESETS,
  unigramMatches,
  WORD_BANK,
  type BleuResult,
} from './functions/bleu';
import './BleuExplorer.css';

const DEFAULT_PRESET = 'drop';

function presetTokens(key: string): readonly string[] {
  return PRESETS.find((p) => p.key === key)?.tokens ?? [];
}

/** 把公式里的空格换成不换行空格：读数折行时，exp(1 − 6/5) 不会被拆成两半。 */
const keepTogether = (text: string) => text.replaceAll(' ', '\u00a0');

/** 把 BLEU 的三个部件依次说出来，读者能对着上面的数值条核对。 */
function describe(result: BleuResult): string {
  const { candidateLength: c, referenceLength: r, penalty } = result;
  if (c === 0) return '译文是空的，BLEU 是 0。点下面的词拼一句。';
  if (c < MAX_ORDER) {
    return `译文只有 ${c} 个词，没有 ${MAX_ORDER} 个词的片段，那一项精确率算不出来，BLEU 记为 0。`;
  }
  const zero = result.parts.find((part) => part.matched === 0);
  if (zero !== undefined) {
    return `${zero.n} 个词的片段一个也没对上，几何平均里乘进了一个 0，BLEU 就是 0。单独一句话常常这样，所以 BLEU 要在整个测试集上合起来算，见正文。`;
  }
  const bp =
    c > r
      ? `译文 ${c} 个词，比最接近的参考译文（${r} 个词）长，不罚，BP = 1`
      : c === r
        ? `译文和最接近的参考译文一样长（${r} 个词），不罚，BP = 1`
        : `译文 ${c} 个词，比最接近的参考译文（${r} 个词）短，BP = ${keepTogether(`exp(1 − ${r}/${c}) ≈ ${formatNumber(penalty, 2)}`)}`;
  return `四种精确率的几何平均是 ${formatNumber(result.geometricMean, 3)}。${bp}。两者相乘再乘以 100，BLEU ≈ ${formatNumber(result.score * 100, 1)}。`;
}

/** 选一句译文或者自己拼，看四种长度的片段各对上多少、简短惩罚扣了多少，BLEU 怎样算出来。 */
export function BleuExplorer() {
  const [tokens, setTokens] = useState<readonly string[]>(presetTokens(DEFAULT_PRESET));
  const result = bleu(tokens, PAPER_REFERENCES);
  const matches = unigramMatches(tokens, PAPER_REFERENCES);
  const full = tokens.length >= MAX_CANDIDATE_LENGTH;

  return (
    <div className="lab-bleu">
      <ToggleGroup
        aria-label="换一句译文"
        options={PRESETS.map((p) => ({ key: p.key, label: p.label }))}
        value={matchingPreset(tokens)}
        onChange={(key) => setTokens(presetTokens(key))}
      />

      <div className="lab-bleu__sentences">
        <div>
          <p className="lab-bleu__colhead">参考译文（人工翻译）</p>
          <ol className="lab-bleu__refs">
            {PAPER_REFERENCES.map((reference) => (
              <li key={reference.join(' ')} lang="en">
                {reference.join(' ')}
              </li>
            ))}
          </ol>
        </div>

        <div>
          <p className="lab-bleu__colhead">
            机器译文（点一个词可以删掉它；虚线框的词没有算作对上）
          </p>
          <div className="lab-bleu__candidate" role="group" aria-label="机器译文">
            {tokens.length === 0 ? (
              <span className="lab-bleu__empty">（空）</span>
            ) : (
              tokens.map((word, i) => (
                <button
                  key={`${i}-${word}`}
                  type="button"
                  lang="en"
                  className="lab-bleu__word"
                  data-matched={matches[i] === true}
                  aria-label={`删掉第 ${i + 1} 个词 ${word}${matches[i] === true ? '' : '（没有对上）'}`}
                  onClick={() => setTokens(tokens.filter((_, j) => j !== i))}
                >
                  {word}
                </button>
              ))
            )}
          </div>
          <div className="lab-bleu__bank" role="group" aria-label="在译文末尾加一个词">
            <span className="lab-bleu__bank-label">加一个词：</span>
            {WORD_BANK.map((word) => (
              <button
                key={word}
                type="button"
                lang="en"
                className="lab-bleu__add"
                disabled={full}
                aria-label={`在末尾加上 ${word}`}
                onClick={() => setTokens([...tokens, word])}
              >
                {word}
              </button>
            ))}
            <Button variant="quiet" onClick={() => setTokens([])} disabled={tokens.length === 0}>
              清空
            </Button>
          </div>
        </div>
      </div>

      <div className="lab-bleu__scores">
        <div>
          <p className="lab-bleu__colhead">修正的精确率：几个词的片段对上了几个</p>
          <ValueBars
            aria-label="1 到 4 个词的片段各对上多少"
            bars={result.parts.map((part) => ({
              key: String(part.n),
              label: `${part.n} 个词`,
              ratio: part.total === 0 ? 0 : part.matched / part.total,
              valueText:
                part.total === 0
                  ? '没有这种片段'
                  : `${part.matched}/${part.total}（${formatPercent(part.matched / part.total, 0)}）`,
            }))}
          />
        </div>
        <p className="lab-bleu__total">
          <span className="lab-bleu__total-label">BLEU</span>
          <span className="lab-bleu__total-value">{formatNumber(result.score * 100, 1)}</span>
        </p>
      </div>

      <p className="lab-bleu__readout" aria-live="polite">
        {describe(result)}
      </p>
    </div>
  );
}

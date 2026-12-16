import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  bleu,
  describeBleu,
  matchingPreset,
  MAX_CANDIDATE_LENGTH,
  PAPER_REFERENCES,
  PRESETS,
  unigramMatches,
  WORD_BANK,
} from './functions/bleu';
import './BleuExplorer.css';

const DEFAULT_PRESET = 'drop';

/** 译文里的一个词。id 只在这张图里用：删掉中间一个词时，后面的按钮不会被当成别的词重画，焦点也不会乱跳。 */
interface Token {
  readonly id: number;
  readonly word: string;
}

/** 译文和下一个没用过的 id：id 只增不减，换一句译文后新按钮也不会和旧按钮重号。 */
interface Candidate {
  readonly tokens: readonly Token[];
  readonly nextId: number;
}

function withWords(nextId: number, words: readonly string[]): Candidate {
  return {
    tokens: words.map((word, i) => ({ id: nextId + i, word })),
    nextId: nextId + words.length,
  };
}

/** 删完一个词后焦点放到哪里：同一位置的词（删的是最后一个就往前挪一个），删空了就放到加词的第一个按钮。 */
type FocusTarget = { readonly kind: 'word'; readonly index: number } | { readonly kind: 'bank' };

function presetWords(key: string): readonly string[] {
  return PRESETS.find((p) => p.key === key)?.tokens ?? [];
}

/** 选一句译文或者自己拼，看四种长度的片段各对上多少、简短惩罚扣了多少，BLEU 怎样算出来。 */
export function BleuExplorer() {
  const [candidate, setCandidate] = useState(() => withWords(0, presetWords(DEFAULT_PRESET)));
  const { tokens, nextId } = candidate;
  const candidateRef = useRef<HTMLDivElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target.kind === 'bank') {
      bankRef.current?.querySelector('button')?.focus();
      return;
    }
    const words = candidateRef.current?.querySelectorAll('button');
    if (words === undefined || words.length === 0) return;
    words[Math.min(target.index, words.length - 1)]?.focus();
  });

  const words = tokens.map((token) => token.word);
  const result = bleu(words, PAPER_REFERENCES);
  const matches = unigramMatches(words, PAPER_REFERENCES);
  // 满了不用 disabled：正在用键盘连点的按钮一旦被禁用，焦点会丢到页面开头
  const full = tokens.length >= MAX_CANDIDATE_LENGTH;

  const remove = (index: number) => {
    const rest = tokens.filter((_, j) => j !== index);
    pendingFocus.current = rest.length === 0 ? { kind: 'bank' } : { kind: 'word', index };
    setCandidate({ tokens: rest, nextId });
  };
  const clear = () => {
    pendingFocus.current = { kind: 'bank' };
    setCandidate({ tokens: [], nextId });
  };
  const add = (word: string) => {
    if (!full) setCandidate({ tokens: [...tokens, { id: nextId, word }], nextId: nextId + 1 });
  };

  return (
    <div className="lab-bleu">
      <ToggleGroup
        aria-label="换一句译文"
        options={PRESETS.map((p) => ({ key: p.key, label: p.label }))}
        value={matchingPreset(words)}
        onChange={(key) => setCandidate(withWords(nextId, presetWords(key)))}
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
          <p className="lab-bleu__colhead">机器译文（点一个词删掉它；虚线框的词没对上）</p>
          <div
            ref={candidateRef}
            className="lab-bleu__candidate"
            role="group"
            aria-label="机器译文"
          >
            {tokens.length === 0 ? (
              <span className="lab-bleu__empty">（空）</span>
            ) : (
              tokens.map((token, i) => (
                <button
                  key={token.id}
                  type="button"
                  className="lab-bleu__word"
                  data-matched={matches[i] === true}
                  onClick={() => remove(i)}
                >
                  {/* 中文提示和英文词分开标语言，读屏软件才不会用英文的发音读中文 */}
                  <span className="visually-hidden">删掉第 {i + 1} 个词 </span>
                  <span lang="en">{token.word}</span>
                  {matches[i] === true ? null : (
                    <span className="visually-hidden">（没有对上）</span>
                  )}
                </button>
              ))
            )}
          </div>
          <div
            ref={bankRef}
            className="lab-bleu__bank"
            role="group"
            aria-label="在译文末尾加一个词"
          >
            <span className="lab-bleu__bank-label" aria-hidden="true">
              加一个词：
            </span>
            {WORD_BANK.map((word) => (
              <button
                key={word}
                type="button"
                className="lab-bleu__add"
                aria-disabled={full}
                onClick={() => add(word)}
              >
                <span className="visually-hidden">在末尾加上 </span>
                <span lang="en">{word}</span>
              </button>
            ))}
          </div>
          <div className="lab-bleu__tools">
            <Button variant="quiet" onClick={clear} disabled={tokens.length === 0}>
              清空译文
            </Button>
            <span className="lab-bleu__limit" aria-live="polite">
              {full ? `译文最多 ${MAX_CANDIDATE_LENGTH} 个词，删掉几个才能再加` : ''}
            </span>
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
        {describeBleu(result)}
      </p>
    </div>
  );
}

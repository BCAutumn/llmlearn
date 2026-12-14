import './ChoiceList.css';

/** 选项的显示状态。correct/incorrect 只表示外观，判对错的规则由调用方决定。 */
export type ChoiceState = 'idle' | 'correct' | 'incorrect';

export interface ChoiceItem {
  readonly key: string;
  readonly label: string;
  readonly state: ChoiceState;
}

export interface ChoiceListProps {
  items: readonly ChoiceItem[];
  onChoose: (key: string) => void;
  /** 锁定后不能再选，例如已经答对。 */
  locked?: boolean | undefined;
  'aria-label': string;
}

const MARKS: Record<ChoiceState, string> = { idle: '', correct: '✓', incorrect: '×' };

/** 一组单选按钮式的选项。状态不仅靠颜色：对勾、叉号和删除线同时表达。 */
export function ChoiceList({
  items,
  onChoose,
  locked = false,
  'aria-label': label,
}: ChoiceListProps) {
  return (
    <ul className="ds-choices" aria-label={label}>
      {items.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            className="ds-choice"
            data-state={item.state}
            aria-pressed={item.state !== 'idle'}
            disabled={locked || item.state === 'incorrect'}
            onClick={() => onChoose(item.key)}
          >
            <span className="ds-choice__mark" aria-hidden="true">
              {MARKS[item.state]}
            </span>
            <span>{item.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

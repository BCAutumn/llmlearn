import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, ButtonLink } from '../../../../design-system/controls/Button';
import { SidePanel } from '../../../../design-system/feedback/SidePanel';
import { requestTutor } from '../../../tutor/definitions/tutor';
import type { ConceptCardData } from '../../definitions/card';
import { ConceptCard } from './ConceptCard';
import {
  advanceHistory,
  backHistory,
  startHistory,
  type CardHistory,
} from './functions/card-history';

export interface ConceptPanelProps {
  /** 本页可以在侧栏打开的概念卡；不在其中的概念，点击时照常跳转到概念页。 */
  cards: readonly ConceptCardData[];
}

/**
 * 页面级的概念卡侧栏。监听整页的概念链接点击（正文里的和卡片里的），
 * 普通点击在侧栏打开卡片；按住 Ctrl/⌘ 或中键点击仍然按链接在新页面打开概念页。
 */
export function ConceptPanel({ cards }: ConceptPanelProps) {
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const [history, setHistory] = useState<CardHistory>([]);
  const [open, setOpen] = useState(false);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[data-concept]');
      const id = link?.dataset['concept'];
      if (link === null || id === undefined || !byId.has(id)) return;
      event.preventDefault();
      const fromPanel = link.closest('.ds-panel') !== null;
      setHistory((current) => (fromPanel ? advanceHistory(current, id) : startHistory(id)));
      setOpen(true);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [byId]);

  const currentId = history.at(-1);
  const card = currentId === undefined ? undefined : byId.get(currentId);

  // 正文里当前打开的术语标记为展开，给读者一个“我在看哪个词”的视觉锚点
  useEffect(() => {
    const terms = document.querySelectorAll<HTMLAnchorElement>('.prose a.term');
    terms.forEach((term) => {
      const expanded = open && term.dataset['concept'] === currentId;
      if (expanded) term.setAttribute('aria-expanded', 'true');
      else term.removeAttribute('aria-expanded');
    });
  }, [open, currentId]);

  const previous = history.length > 1 ? byId.get(history.at(-2) ?? '') : undefined;

  return (
    <SidePanel
      open={open && card !== undefined}
      onClose={close}
      label="概念卡"
      bar={
        previous === undefined ? (
          '概念卡'
        ) : (
          <Button variant="quiet" onClick={() => setHistory(backHistory)}>
            ← {previous.name}
          </Button>
        )
      }
    >
      {card !== undefined && (
        <ConceptCard
          card={card}
          actions={
            <>
              <Button
                variant="primary"
                onClick={() =>
                  requestTutor({
                    topic: {
                      kind: 'concept',
                      name: card.name,
                      en: card.en,
                      summary: card.summary,
                      body: card.bodyText,
                    },
                  })
                }
              >
                让 AI 换个方式讲
              </Button>
              <ButtonLink variant="quiet" href={card.href}>
                打开概念页
              </ButtonLink>
            </>
          }
        />
      )}
    </SidePanel>
  );
}

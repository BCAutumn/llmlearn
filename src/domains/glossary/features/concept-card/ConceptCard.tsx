import type { ReactNode } from 'react';
import type { ConceptCardData, ConceptLink } from '../../definitions/card';
import './ConceptCard.css';

export interface ConceptCardProps {
  card: ConceptCardData;
  /** 卡片底部的操作区，例如“问 AI”。由使用方决定放什么。 */
  actions?: ReactNode;
}

function LinkChips({ label, links }: { label: string; links: readonly ConceptLink[] }) {
  if (links.length === 0) return null;
  return (
    <div className="concept-card__section">
      <p className="concept-card__label">{label}</p>
      <ul className="concept-card__chips">
        {links.map((link) => (
          <li key={link.id}>
            <a className="term-chip" href={link.href} data-concept={link.id}>
              {link.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 一张概念卡的完整内容。侧栏和概念页共用这一个视图。 */
export function ConceptCard({ card, actions }: ConceptCardProps) {
  return (
    <article className="concept-card">
      <header>
        <h2 className="concept-card__name">{card.name}</h2>
        <p className="concept-card__en">
          {card.en}
          {card.aliases.length > 0 && `　也叫 ${card.aliases.join('、')}`}
        </p>
      </header>
      <p className="concept-card__summary">{card.summary}</p>
      {/* 正文 HTML 由构建期从本仓库的概念卡文件渲染（公式与链接），不含任何外部输入 */}
      <div className="concept-card__body" dangerouslySetInnerHTML={{ __html: card.bodyHtml }} />
      <LinkChips label="先懂这些会更容易" links={card.prerequisites} />
      <LinkChips label="相关概念" links={card.related} />
      {card.introducedIn !== undefined && (
        <div className="concept-card__section">
          <p className="concept-card__label">系统讲解</p>
          <a href={card.introducedIn.href}>{card.introducedIn.label}</a>
        </div>
      )}
      {card.sources.length > 0 && (
        <div className="concept-card__section">
          <p className="concept-card__label">出处</p>
          <ul className="concept-card__sources">
            {card.sources.map((source) => (
              <li key={source.url}>
                <a href={source.url} rel="noopener">
                  {source.title}
                </a>
                {source.locator !== undefined && `，${source.locator}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {actions !== undefined && <div className="concept-card__actions">{actions}</div>}
    </article>
  );
}

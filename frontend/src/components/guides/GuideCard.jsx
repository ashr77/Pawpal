import { Link } from 'react-router-dom';
import Icon from '../ui/Icon';
import GuideCover from './GuideCover';
import { excerpt, sourceOrganisation } from '../../utils/guides';

/**
 * Knowledge Hub card. The whole card is clickable through the title link (stretched-link, whose
 * accessible name is the title); keyboard focus outlines the whole card.
 *
 * variant 'full'    listing card: 16:9 cover, labels, title, excerpt, source, "Read guide"
 * variant 'compact' related-guide card: thumbnail, title and an arrow
 */
export default function GuideCard({ article, headingLevel = 'h2', variant = 'full' }) {
  const Heading = headingLevel;

  if (variant === 'compact') {
    return (
      <article className="pp-guide-mini">
        <GuideCover article={article} variant="thumb" />
        <div className="pp-guide-mini__body">
          <span className="pp-guide-mini__topic">{article.category_name}</span>
          <Heading className="pp-guide-mini__title">
            <Link to={`/guides/${article.id}`} className="stretched-link">
              {article.title}
            </Link>
          </Heading>
        </div>
        <Icon name="arrowRight" size={18} className="pp-guide-mini__arrow" />
      </article>
    );
  }

  return (
    <article className="pp-guide-card">
      <GuideCover article={article} />
      <div className="pp-guide-card__body">
        <div className="pp-guide-card__meta">
          <span className="pp-guide-badge">{article.category_name}</span>
          <span className="pp-guide-species">
            <Icon name="paw" size={13} /> {article.animal_type}
          </span>
        </div>
        <Heading className="pp-guide-card__title">
          <Link to={`/guides/${article.id}`} className="stretched-link">
            {article.title}
          </Link>
        </Heading>
        <p className="pp-guide-card__excerpt">{excerpt(article.content)}</p>
        <div className="pp-guide-card__footer">
          <span className="pp-guide-card__source">Source: {sourceOrganisation(article)}</span>
          <span className="pp-guide-card__cta" aria-hidden="true">
            Read guide <Icon name="arrowRight" size={15} />
          </span>
        </div>
      </div>
    </article>
  );
}

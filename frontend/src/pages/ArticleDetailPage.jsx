import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../services/api';
import ArticleContent from '../components/ArticleContent';
import GuideCover from '../components/guides/GuideCover';
import GuideCard from '../components/guides/GuideCard';
import Icon from '../components/ui/Icon';
import { formatTimestampDate } from '../utils/dates';
import { readingMinutes, referenceDomain, relatedGuides, sourceOrganisation } from '../utils/guides';

/** FR-17: a published care guide in an editorial reading layout. */
export default function ArticleDetailPage() {
  const { id } = useParams();
  const [article, setArticle] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setRelated([]);
    apiRequest(`/api/articles/${id}`)
      .then((d) => {
        if (cancelled) return;
        setArticle(d.article);
        // Related guides from the existing public list (published articles only).
        apiRequest('/api/articles')
          .then((all) => !cancelled && setRelated(relatedGuides(d.article, all.articles || [], 3)))
          .catch(() => {});
      })
      .catch((err) => !cancelled && setError(err.status === 404 ? 'This guide is not available.' : err.message))
      .finally(() => !cancelled && setLoading(false));
    window.scrollTo(0, 0);
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading guide...</span>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="pp-guides__empty pp-guides__empty--page" role="alert">
        <Icon name="book" size={28} className="pp-guides__empty-icon" />
        <h1 className="pp-guides__empty-title">{error || 'Guide not found.'}</h1>
        <p>It may have been unpublished or moved.</p>
        <Link to="/guides" className="pp-text-link">
          <Icon name="arrowLeft" size={15} /> Back to Care Guides
        </Link>
      </div>
    );
  }

  const source = sourceOrganisation(article);
  const published = formatTimestampDate(article.published_at);
  const updated = formatTimestampDate(article.updated_at);
  const domain = referenceDomain(article.reference_url);
  // Show the organisation separately only when the reference title does not already name it.
  const showOrg = source && !article.reference_title.includes(source) && source !== domain;

  return (
    <div className="pp-article-page">
      <nav aria-label="breadcrumb" className="pp-article-crumbs">
        <ol className="breadcrumb">
          <li className="breadcrumb-item"><Link to="/guides">Care Guides</Link></li>
          <li className="breadcrumb-item">
            <Link to={`/guides?category=${article.category_id}`}>{article.category_name}</Link>
          </li>
          <li className="breadcrumb-item active" aria-current="page">{article.title}</li>
        </ol>
      </nav>

      <article className={`pp-article${article.cover_image_url ? ' pp-article--has-cover' : ''}`}>
        <GuideCover article={article} variant="hero" />
        <header className="pp-article__header">
          <div className="pp-article__labels">
            <Link to={`/guides?category=${article.category_id}`} className="pp-guide-badge pp-guide-badge--link">
              {article.category_name}
            </Link>
            <Link to={`/guides?animal=${article.animal_type}`} className="pp-guide-species pp-guide-species--link">
              <Icon name="paw" size={13} /> {article.animal_type}
            </Link>
          </div>
          <h1 className="pp-article__title">{article.title}</h1>
          <p className="pp-article__meta">
            {published && (
              <span>
                <Icon name="calendar" size={14} /> {published}
                {updated && updated !== published && <> (updated {updated})</>}
              </span>
            )}
            <span>
              <Icon name="clock" size={14} /> {readingMinutes(article.content)} min read
            </span>
            {source && (
              <span>
                <Icon name="book" size={14} /> Based on guidance from {source}
              </span>
            )}
          </p>
        </header>

        <ArticleContent text={article.content} />

        <section className="pp-article-vet" aria-labelledby="vet-help-title">
          <span className="pp-article-vet__icon"><Icon name="stethoscope" size={28} /></span>
          <div className="pp-article-vet__text">
            <h2 id="vet-help-title">Need help from a professional?</h2>
            <p>If your pet seems unwell or you are unsure, a veterinarian can examine them and advise you.</p>
          </div>
          <Link to="/clinics" className="btn btn-primary pp-article-vet__btn">
            Find a Vet <Icon name="arrowRight" size={16} />
          </Link>
        </section>

        <section className="pp-article-source" aria-labelledby="source-title">
          <Icon name="book" size={20} className="pp-article-source__icon" />
          <div>
            <h2 id="source-title" className="pp-article-source__label">Source / Reference</h2>
            <a href={article.reference_url} target="_blank" rel="noopener noreferrer" className="pp-article-source__link">
              {article.reference_title}
              <Icon name="external" size={14} className="pp-article-source__ext" />
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            <p className="pp-article-source__domain">
              {showOrg && <>{source} · </>}
              {domain}
            </p>
          </div>
        </section>

        {related.length > 0 && (
          <section className="pp-article-related" aria-labelledby="related-title">
            <h2 id="related-title" className="pp-article-related__title">
              <Icon name="book" size={20} /> Related care guides
            </h2>
            <div className="pp-guide-mini-grid">
              {related.map((a) => (
                <GuideCard key={a.id} article={a} headingLevel="h3" variant="compact" />
              ))}
            </div>
          </section>
        )}

        <div className="pp-article__actions">
          <Link to="/guides" className="btn btn-outline-primary pp-article__back">
            <Icon name="arrowLeft" size={16} /> Back to Care Guides
          </Link>
        </div>
      </article>
    </div>
  );
}

import { useState } from 'react';
import Icon from '../ui/Icon';
import { categoryIcon } from '../../utils/guides';

/**
 * A guide's cover photo, taken ONLY from the article's saved image (cover_image_url, served by
 * the API from private Storage). The same image appears on its card, in related guides and as
 * the article hero, so there is no separate image mapping anywhere in the frontend.
 *
 * variant:
 *   'card'  16:9, lazy-loaded; without a photo (or if it fails to load) a flat themed panel with
 *           the category's line icon keeps every card the same shape (no broken-image icon)
 *   'thumb' small square-ish thumbnail for compact related cards (same fallback)
 *   'hero'  wide article banner, loaded immediately; renders nothing without a photo
 */
export default function GuideCover({ article, variant = 'card' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = article.cover_image_url;
  const hasImage = Boolean(url) && failedUrl !== url;

  if (!hasImage && variant === 'hero') return null;

  return (
    <div className={`pp-guide-cover pp-guide-cover--${variant}${hasImage ? '' : ' pp-guide-cover--empty'}`}>
      {hasImage ? (
        <img
          src={url}
          alt={variant === 'thumb' ? '' : article.cover_image_alt || ''}
          loading={variant === 'hero' ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <Icon name={categoryIcon(article.category_name)} size={variant === 'thumb' ? 22 : 34} strokeWidth={1.4} />
      )}
    </div>
  );
}

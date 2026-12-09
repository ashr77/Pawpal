import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../services/api';
import GuideCard from '../components/guides/GuideCard';
import Icon from '../components/ui/Icon';

/** FR-17: Pet Care Knowledge Hub (published articles only; title search + category + animal filters). */
export default function KnowledgeHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [animalTypes, setAnimalTypes] = useState([]);
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hero, setHero] = useState(null);
  const [heroFailed, setHeroFailed] = useState(false);

  const search = searchParams.get('search') || '';
  const categoryId = searchParams.get('category') || 'All';
  const animal = searchParams.get('animal') || 'All';
  const [searchInput, setSearchInput] = useState(search);

  // Functional update so the debounced search never overwrites a filter chosen meanwhile.
  const setParam = useCallback(
    (key, value) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === 'All') next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Page hero photo (stored in private Storage; the API returns its URL and alt text, or null).
  useEffect(() => {
    apiRequest('/api/knowledge-hub')
      .then((d) => setHero(d.hero || null))
      .catch(() => setHero(null));
  }, []);

  useEffect(() => {
    apiRequest('/api/article-categories')
      .then((d) => {
        setCategories(d.categories || []);
        setAnimalTypes(d.animalTypes || []);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const q = new URLSearchParams();
      if (search.trim()) q.set('search', search.trim());
      if (categoryId !== 'All') q.set('category_id', categoryId);
      if (animal !== 'All') q.set('animal_type', animal);
      const d = await apiRequest(`/api/articles?${q.toString()}`);
      setArticles(d.articles || []);
    } catch (err) {
      setError(err.message || 'Could not load care guides.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, animal]);

  useEffect(() => {
    load();
  }, [load]);

  // Debounce the title search box into the URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) setParam('search', searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, search, setParam]);

  const hasFilters = Boolean(search) || categoryId !== 'All' || animal !== 'All';
  const reset = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  // Empty categories are hidden publicly (an active one stays visible so it can be cleared).
  const visibleCategories = categories.filter((c) => c.article_count > 0 || c.id === categoryId);
  const totalPublished = categories.reduce((n, c) => n + (c.article_count || 0), 0);
  const showHeroImage = Boolean(hero && hero.imageUrl) && !heroFailed;

  return (
    <div className="pp-guides">
      <header className={`pp-guides-hero${showHeroImage ? ' pp-guides-hero--image' : ''}`}>
        <div className="pp-guides-hero__text">
          <p className="pp-guides__kicker">
            Knowledge Hub{totalPublished > 0 && <> · {totalPublished} guide{totalPublished === 1 ? '' : 's'}</>}
          </p>
          <h1 className="pp-guides__title">Pet Care Guides</h1>
          <p className="pp-guides__subtitle">
            Practical, referenced information about nutrition, hygiene, vaccination and warning signs, curated by
            PawPal administrators.
          </p>
        </div>
        {showHeroImage && (
          <div className="pp-guides-hero__media">
            <span className="pp-guides-hero__blob" aria-hidden="true"></span>
            <img src={hero.imageUrl} alt={hero.alt || ''} decoding="async" fetchPriority="high" onError={() => setHeroFailed(true)} />
          </div>
        )}
      </header>

      <section className="pp-guides__filters" aria-label="Search and filter guides">
        <div className="pp-guides__filter-row">
          <div className="pp-guides__search">
            <label htmlFor="guide-search" className="form-label">Search by title</label>
            <div className="pp-input-icon">
              <Icon name="search" size={16} />
              <input
                id="guide-search"
                type="search"
                className="form-control"
                placeholder="e.g. grooming, vaccination, harmful foods"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          </div>
          <div className="pp-guides__topic">
            <label htmlFor="guide-topic" className="form-label">Topic</label>
            <select id="guide-topic" className="form-select" value={categoryId} onChange={(e) => setParam('category', e.target.value)}>
              <option value="All">All topics ({totalPublished})</option>
              {visibleCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.article_count})
                </option>
              ))}
            </select>
          </div>
          <div className="pp-guides__animal">
            <label htmlFor="guide-animal" className="form-label">Animal</label>
            <select id="guide-animal" className="form-select" value={animal} onChange={(e) => setParam('animal', e.target.value)}>
              <option value="All">All animals</option>
              {animalTypes.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <button type="button" className="pp-guides__reset" onClick={reset} disabled={!hasFilters}>
            Reset
          </button>
        </div>
      </section>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading guides...</span>
          </div>
        </div>
      ) : articles.length === 0 ? (
        <div className="pp-guides__empty" role="status">
          <Icon name="search" size={28} className="pp-guides__empty-icon" />
          <h2 className="pp-guides__empty-title">No guides match your search.</h2>
          <p>Try another keyword, topic or animal.</p>
          {hasFilters && (
            <button type="button" onClick={reset} className="btn btn-outline-primary btn-sm">
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="pp-guide-grid">
          {articles.map((a) => (
            <GuideCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </div>
  );
}

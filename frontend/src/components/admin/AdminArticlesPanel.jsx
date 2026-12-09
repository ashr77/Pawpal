import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import Icon from '../ui/Icon';
import ArticleContent from '../ArticleContent';
import CoverImageField, { uploadCover } from './CoverImageField';

const EMPTY = { title: '', content: '', category_id: '', animal_type: '', reference_title: '', reference_url: '' };

function missingForPublish(a) {
  const labels = { title: 'title', content: 'content', category_id: 'category', animal_type: 'animal type', reference_title: 'reference title', reference_url: 'reference link' };
  return Object.keys(labels).filter((k) => !String(a[k] || '').trim()).map((k) => labels[k]);
}

/** FR-20: create drafts, edit, publish, unpublish and delete Knowledge Hub articles. */
export default function AdminArticlesPanel() {
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [animalTypes, setAnimalTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | { id?, status?, ...fields }
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [flash, setFlash] = useState(null);
  const [cover, setCover] = useState({ file: null, remove: false, alt: '' });
  const [uploadProgress, setUploadProgress] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [a, c] = await Promise.all([apiRequest('/api/admin/articles'), apiRequest('/api/article-categories')]);
      setArticles(a.articles);
      setCategories(c.categories);
      setAnimalTypes(c.animalTypes);
    } catch (err) {
      setFlash({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = (a) => {
    setFormError('');
    setPreview(false);
    setUploadProgress(null);
    setCover({ file: null, remove: false, alt: (a && a.cover_image_alt) || '' });
    setEditing(
      a
        ? {
            id: a.id,
            status: a.status,
            title: a.title,
            content: a.content,
            category_id: a.category_id || '',
            animal_type: a.animal_type,
            reference_title: a.reference_title,
            reference_url: a.reference_url,
            cover_image_url: a.cover_image_url || null,
          }
        : { ...EMPTY, cover_image_url: null }
    );
  };

  const change = (e) => setEditing((f) => ({ ...f, [e.target.name]: e.target.value }));

  const fieldsOf = (f) => ({
    title: f.title,
    content: f.content,
    category_id: f.category_id || null,
    animal_type: f.animal_type,
    reference_title: f.reference_title,
    reference_url: f.reference_url,
  });

  const keepsSavedImage = Boolean(editing && editing.cover_image_url) && !cover.file && !cover.remove;

  /** Save the form, then upload / remove the cover image; optionally publish afterwards. */
  const save = async (publishAfter) => {
    setFormError('');
    if (publishAfter) {
      const missing = missingForPublish(editing);
      if (missing.length) {
        setFormError(`Cannot publish yet. Please fill in: ${missing.join(', ')}.`);
        return;
      }
    }
    if ((cover.file || keepsSavedImage) && cover.alt.trim().length < 3) {
      setFormError('Please describe the cover image (alt text, at least 3 characters).');
      return;
    }
    setSaving(true);
    try {
      let saved;
      if (editing.id) {
        const body = { ...fieldsOf(editing), ...(keepsSavedImage ? { cover_image_alt: cover.alt.trim() } : {}) };
        saved = (await apiRequest(`/api/admin/articles/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) })).article;
      } else {
        saved = (await apiRequest('/api/admin/articles', { method: 'POST', body: JSON.stringify(fieldsOf(editing)) })).article;
        // From now on this form edits the new draft (a retry never creates a second article).
        setEditing((f) => ({ ...f, id: saved.id, status: saved.status }));
      }
      let message = editing.id ? 'Guide saved.' : 'Draft saved.';

      if (cover.file) {
        setUploadProgress(0);
        try {
          const res = await uploadCover(saved.id, cover.file, cover.alt.trim(), setUploadProgress);
          message += ` ${res.message}`;
        } catch (err) {
          setUploadProgress(null);
          setFormError(`The guide was saved, but the image was not: ${err.message} You can try again or save without it.`);
          await load();
          return;
        }
        setUploadProgress(null);
      } else if (cover.remove && editing.cover_image_url) {
        message += ` ${(await apiRequest(`/api/admin/articles/${saved.id}/cover-image`, { method: 'DELETE' })).message}`;
      }

      if (publishAfter && saved.status !== 'PUBLISHED') {
        const published = (await apiRequest(`/api/admin/articles/${saved.id}/publish`, { method: 'PATCH' })).message;
        message = cover.file ? `${message} ${published}` : published;
      }
      setFlash({ type: 'success', text: message });
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not save the guide.');
    } finally {
      setSaving(false);
    }
  };

  const action = async (a, path, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      const res = await apiRequest(`/api/admin/articles/${a.id}${path ? `/${path}` : ''}`, { method: path ? 'PATCH' : 'DELETE' });
      setFlash({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setFlash({ type: 'danger', text: err.message });
    }
  };

  const submitForm = (e) => {
    e.preventDefault();
    save(false);
  };

  return (
    <>
      {flash && (
        <div className={`alert alert-${flash.type} alert-dismissible`} role="status">
          {flash.text}
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setFlash(null)}></button>
        </div>
      )}

      {editing ? (
        <form className="card shadow-sm border-0 p-4 mb-4" onSubmit={submitForm} aria-labelledby="article-form-title">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h2 id="article-form-title" className="h5 fw-bold mb-0">
              {editing.id ? 'Edit guide' : 'New guide (saved as a draft)'}
              {editing.status && (
                <span className={`badge ms-2 ${editing.status === 'PUBLISHED' ? 'bg-success' : 'bg-secondary'}`}>
                  {editing.status === 'PUBLISHED' ? 'Published' : 'Draft'}
                </span>
              )}
            </h2>
            <button type="button" className="btn btn-sm btn-outline-secondary" aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
              {preview ? 'Back to editing' : 'Preview'}
            </button>
          </div>
          {formError && <div className="alert alert-danger py-2" role="alert">{formError}</div>}

          {preview ? (
            <div className="border rounded p-3 mb-3 bg-white">
              {(cover.file || keepsSavedImage) && (
                <p className="small text-muted mb-2">
                  <Icon name="image" size={14} /> {cover.file ? `New cover image: ${cover.file.name}` : 'Has a cover image'}
                </p>
              )}
              <h3 className="h4 fw-bold">{editing.title || 'Untitled'}</h3>
              <ArticleContent text={editing.content} />
              <div className="small text-muted border-top pt-2">Source: {editing.reference_title || '—'}</div>
            </div>
          ) : (
            <div className="row g-3">
              <div className="col-12">
                <label htmlFor="article-title" className="form-label fw-semibold">Title *</label>
                <input id="article-title" name="title" className="form-control" required maxLength={200} value={editing.title} onChange={change} />
              </div>
              <div className="col-md-6">
                <label htmlFor="article-category" className="form-label fw-semibold">Category</label>
                <select id="article-category" name="category_id" className="form-select" value={editing.category_id} onChange={change}>
                  <option value="">— Choose a category —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label htmlFor="article-animal" className="form-label fw-semibold">Animal type</label>
                <select id="article-animal" name="animal_type" className="form-select" value={editing.animal_type} onChange={change}>
                  <option value="">— Choose an animal —</option>
                  {animalTypes.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div className="col-12">
                <CoverImageField
                  value={cover}
                  savedUrl={editing.cover_image_url}
                  onChange={setCover}
                  disabled={saving}
                  progress={uploadProgress}
                />
              </div>
              <div className="col-12">
                <label htmlFor="article-content" className="form-label fw-semibold">Content</label>
                <textarea id="article-content" name="content" rows="10" className="form-control" maxLength={20000} value={editing.content} onChange={change} aria-describedby="article-content-help"></textarea>
                <div id="article-content-help" className="form-text">
                  Plain text. Blank line = new paragraph. &quot;## Heading&quot; / &quot;### Subheading&quot;; a short
                  &quot;Label: text&quot; paragraph becomes a subheading; &quot;- item&quot; bulleted list; &quot;1. item&quot;
                  numbered list; **bold**. Paragraphs starting &quot;Warning signs:&quot; or &quot;What to do:&quot; are
                  highlighted. Give general guidance only: no diagnoses or medicine doses.
                </div>
              </div>
              <div className="col-md-6">
                <label htmlFor="article-ref-title" className="form-label fw-semibold">Reference title</label>
                <input id="article-ref-title" name="reference_title" className="form-control" maxLength={300} placeholder="e.g. Cat Grooming Tips (ASPCA)" value={editing.reference_title} onChange={change} />
              </div>
              <div className="col-md-6">
                <label htmlFor="article-ref-url" className="form-label fw-semibold">Reference link</label>
                <input id="article-ref-url" name="reference_url" type="url" className="form-control" maxLength={2000} placeholder="https://..." value={editing.reference_url} onChange={change} />
              </div>
              <div className="col-12 small text-muted">
                A draft only needs a title. To publish, every field (title, content, category, animal type and an
                identifiable reference) is required.
              </div>
            </div>
          )}

          <div className="d-flex justify-content-end gap-2 mt-3 flex-wrap">
            <button type="button" className="btn btn-outline-secondary" disabled={saving} onClick={() => { setEditing(null); load(); }}>Cancel</button>
            <button type="submit" className="btn btn-outline-primary fw-semibold" disabled={saving}>
              {saving ? 'Saving...' : editing.status === 'PUBLISHED' ? 'Save changes' : 'Save draft'}
            </button>
            {editing.status !== 'PUBLISHED' && (
              <button type="button" className="btn btn-primary fw-semibold" disabled={saving} onClick={() => save(true)}>
                Save &amp; publish
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="d-flex justify-content-end mb-3">
          <button type="button" className="btn btn-primary fw-semibold" onClick={() => open(null)}>+ New guide</button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-4">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading guides...</span>
          </div>
        </div>
      ) : articles.length === 0 ? (
        <div className="text-center text-muted py-4 bg-white rounded shadow-sm" role="status">No guides yet. Create the first one.</div>
      ) : (
        <div className="table-responsive bg-white rounded shadow-sm">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th scope="col"><span className="visually-hidden">Cover image</span></th>
                <th scope="col">Title</th>
                <th scope="col">Category</th>
                <th scope="col">Animal</th>
                <th scope="col">Status</th>
                <th scope="col">Updated</th>
                <th scope="col" className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id}>
                  <td className="pp-admin-cover-cell">
                    {a.cover_image_url ? (
                      <img src={a.cover_image_url} alt="" className="pp-admin-cover-thumb" loading="lazy" />
                    ) : (
                      <span className="pp-admin-cover-thumb pp-admin-cover-thumb--none" title="No cover image">
                        <Icon name="image" size={16} />
                        <span className="visually-hidden">No cover image</span>
                      </span>
                    )}
                  </td>
                  <td>
                    {a.status === 'PUBLISHED' ? <Link to={`/guides/${a.id}`}>{a.title}</Link> : a.title}
                  </td>
                  <td>{a.category_name || <span className="text-muted fst-italic">None</span>}</td>
                  <td>{a.animal_type || <span className="text-muted fst-italic">None</span>}</td>
                  <td>
                    <span className={`badge ${a.status === 'PUBLISHED' ? 'bg-success' : 'bg-secondary'}`}>
                      {a.status === 'PUBLISHED' ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className="small text-nowrap">{new Date(a.updated_at).toLocaleDateString()}</td>
                  <td className="text-end text-nowrap">
                    <button type="button" className="btn btn-sm btn-outline-primary me-1" onClick={() => open(a)}>
                      Edit<span className="visually-hidden"> {a.title}</span>
                    </button>
                    {a.status === 'PUBLISHED' ? (
                      <button type="button" className="btn btn-sm btn-outline-warning me-1"
                        onClick={() => action(a, 'unpublish', `Unpublish "${a.title}"? It will no longer be public.`)}>
                        Unpublish<span className="visually-hidden"> {a.title}</span>
                      </button>
                    ) : (
                      <button type="button" className="btn btn-sm btn-outline-success me-1" onClick={() => action(a, 'publish')}>
                        Publish<span className="visually-hidden"> {a.title}</span>
                      </button>
                    )}
                    <button type="button" className="btn btn-sm btn-outline-danger"
                      onClick={() => action(a, '', `Delete "${a.title}" permanently?`)}>
                      Delete<span className="visually-hidden"> {a.title}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

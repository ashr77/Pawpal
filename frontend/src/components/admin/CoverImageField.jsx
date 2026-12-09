import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon';

export const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const COVER_MAX_BYTES = 8 * 1024 * 1024;
const MIN_W = 600;
const MIN_H = 300;

/** Quick checks in the browser (the server validates the real content again). */
function checkFile(file) {
  return new Promise((resolve) => {
    if (!COVER_TYPES.includes(file.type)) return resolve('Unsupported file. Please choose a JPG, PNG or WebP image.');
    if (file.size > COVER_MAX_BYTES) return resolve('The image is too large. The maximum size is 8 MB.');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img.naturalWidth < MIN_W || img.naturalHeight < MIN_H
        ? `The image is too small (${img.naturalWidth} × ${img.naturalHeight} px). Use at least ${MIN_W} × ${MIN_H} px.`
        : '');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('This file could not be read as an image.');
    };
    img.src = url;
  });
}

/**
 * Cover image section of the Create / Edit Care Guide form.
 *
 * value = { file: File|null, remove: boolean, alt: string }
 * savedUrl = the article's current image (cover_image_url), if any.
 * Nothing is uploaded here: the parent saves the article, then uploads/removes the image.
 */
export default function CoverImageField({ value, savedUrl, onChange, disabled, progress }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!value.file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(value.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file]);

  const pick = async (file) => {
    if (!file) return;
    const problem = await checkFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    onChange({ ...value, file, remove: false });
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled) pick(e.dataTransfer.files && e.dataTransfer.files[0]);
  };

  const choose = () => inputRef.current && inputRef.current.click();
  const showsImage = Boolean(value.file) || (Boolean(savedUrl) && !value.remove);

  return (
    <fieldset className="pp-cover-field" aria-describedby="cover-help">
      <legend className="pp-cover-field__legend">
        Cover image <span className="pp-cover-field__optional">(optional)</span>
      </legend>

      <input
        ref={inputRef}
        id="cover-file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose a cover image"
        disabled={disabled}
        onChange={(e) => {
          pick(e.target.files && e.target.files[0]);
          e.target.value = '';
        }}
      />

      {showsImage ? (
        <div className="pp-cover-field__preview">
          <img
            src={(value.file ? previewUrl : savedUrl) || undefined}
            alt={value.file ? 'Preview of the selected cover image' : value.alt || 'Current cover image'}
          />
          <div className="pp-cover-field__side">
            <span className={`pp-cover-field__status ${value.file ? 'is-new' : ''}`}>
              {value.file ? 'New image, not saved yet' : 'Current cover image'}
            </span>
            {value.file && <span className="pp-cover-field__file">{value.file.name} · {Math.round(value.file.size / 1024)} KB</span>}
            <div className="pp-cover-field__actions">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={choose} disabled={disabled}>
                <Icon name="upload" size={15} /> {value.file ? 'Choose another' : 'Replace image'}
              </button>
              {value.file ? (
                <button type="button" className="btn btn-sm btn-outline-secondary" disabled={disabled}
                  onClick={() => onChange({ ...value, file: null })}>
                  Cancel selection
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-outline-danger" disabled={disabled}
                  onClick={() => onChange({ ...value, remove: true })}>
                  <Icon name="trash" size={15} /> Remove image
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`pp-cover-field__drop ${dragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span className="pp-cover-field__drop-icon"><Icon name="upload" size={26} /></span>
          <p className="pp-cover-field__drop-title">Drag an image here, or</p>
          <button type="button" className="btn btn-sm btn-primary" onClick={choose} disabled={disabled}>
            <Icon name="image" size={15} /> Choose image
          </button>
          {value.remove && savedUrl && (
            <p className="pp-cover-field__removed" role="status">
              The current image will be removed when you save.{' '}
              <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => onChange({ ...value, remove: false })}>
                Undo
              </button>
            </p>
          )}
        </div>
      )}

      <p id="cover-help" className="form-text mb-0">
        JPG, PNG or WebP, up to 8 MB, at least {MIN_W} × {MIN_H} px. Recommended: 1200 × 675 px (16:9) with the
        animal near the centre. Images are resized and saved as WebP automatically. Guides without an image are fine.
      </p>
      {error && <div className="alert alert-danger py-2 mt-2 mb-0" role="alert">{error}</div>}

      {showsImage && (
        <div className="mt-3">
          <label htmlFor="cover-alt" className="form-label fw-semibold">Image description (alt text) *</label>
          <input
            id="cover-alt"
            className="form-control"
            maxLength={250}
            required
            disabled={disabled}
            placeholder="e.g. A veterinarian gently examining a tabby cat"
            value={value.alt}
            onChange={(e) => onChange({ ...value, alt: e.target.value })}
            aria-describedby="cover-alt-help"
          />
          <div id="cover-alt-help" className="form-text">Describe what the photo shows for people using screen readers.</div>
        </div>
      )}

      {progress !== null && progress !== undefined && (
        <div className="mt-3" role="status" aria-live="polite">
          <div className="small text-muted mb-1">{progress < 100 ? `Uploading image… ${progress}%` : 'Processing image…'}</div>
          <div className="progress" style={{ height: 6 }}>
            <div className="progress-bar" style={{ width: `${progress}%` }}></div>
          </div>
        </div>
      )}
    </fieldset>
  );
}

/** PUT the cover image with upload progress (fetch has no upload progress events). */
export function uploadCover(articleId, file, alt, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('cover_image_alt', alt);
    form.append('image', file);
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/admin/articles/${articleId}/cover-image`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* keep empty */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || 'The image could not be uploaded.'));
    };
    xhr.onerror = () => reject(new Error('Network error while uploading the image.'));
    xhr.send(form);
  });
}

import { useState, useRef, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const BASE_ANIMALS = ['Cat', 'Dog', 'Bird', 'Other'];
const EDITABLE_FIELDS = ['report_type', 'animal_type', 'urgency', 'location', 'description', 'animal_condition', 'contact_information'];

/**
 * Create a rescue report (/reports/new) or edit one (/reports/:id/edit, FR-06).
 * Editing is offered to the reporter while the case is Active or In Progress, and to
 * administrators. The backend enforces the same rules.
 */
export default function CreateReportPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    report_type: 'Injured',
    animal_type: 'Cat',
    urgency: 'Normal',
    location: user?.area || '',
    description: '',
    animal_condition: '',
    contact_information: user?.phone || '',
    image_url: '',
  });
  const [original, setOriginal] = useState(null);
  const [loadingReport, setLoadingReport] = useState(isEdit);
  const [blocked, setBlocked] = useState('');

  const [uploadMode, setUploadMode] = useState('file'); // 'file' or 'url'
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState('');

  // Edit mode: load the report and check that this user may edit it.
  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    apiRequest(`/api/reports/${id}`)
      .then(({ report }) => {
        if (cancelled) return;
        const isAdmin = user?.role === 'ADMIN';
        if (report.reporter_id !== user?.id && !isAdmin) {
          setBlocked('You can only edit rescue reports that you created.');
        } else if (report.status === 'Resolved' && !isAdmin) {
          setBlocked('This case is Resolved. Resolved reports can no longer be edited.');
        }
        setOriginal(report);
        setFormData({
          report_type: report.report_type,
          animal_type: report.animal_type,
          urgency: report.urgency,
          location: report.location,
          description: report.description,
          animal_condition: report.animal_condition || '',
          contact_information: report.contact_information,
          image_url: report.image_url || '',
        });
        setPreviewUrl(report.image_url || '');
      })
      .catch((err) => !cancelled && setBlocked(err.message || 'Could not load this report.'))
      .finally(() => !cancelled && setLoadingReport(false));
    return () => {
      cancelled = true;
    };
  }, [id, isEdit, user]);

  const animalOptions = BASE_ANIMALS.includes(formData.animal_type) ? BASE_ANIMALS : [...BASE_ANIMALS, formData.animal_type];

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Handle local file selection
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Selected image exceeds the 5MB size limit.');
        return;
      }
      setError('');
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setPreviewUrl('');
    setFormData((f) => ({ ...f, image_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      let finalImageUrl = formData.image_url;

      // 1. If user selected a local file, upload it first to /api/upload
      if (uploadMode === 'file' && selectedFile) {
        setStatusText('Uploading animal photograph...');
        const uploadData = new FormData();
        uploadData.append('image', selectedFile);

        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: uploadData,
          credentials: 'include',
        });

        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadJson.error || 'Failed to upload image');
        }

        finalImageUrl = uploadJson.imageUrl;
      }

      if (isEdit) {
        // Send only what changed; the existing photo is kept unless it was replaced or removed.
        setStatusText('Saving changes...');
        const changes = {};
        for (const k of EDITABLE_FIELDS) if (formData[k] !== (original[k] ?? '')) changes[k] = formData[k];
        if (finalImageUrl !== (original.image_url || '')) changes.image_url = finalImageUrl;
        if (Object.keys(changes).length === 0) {
          navigate(`/reports/${id}`);
          return;
        }
        await apiRequest(`/api/reports/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });
        navigate(`/reports/${id}`, { state: { flash: 'Report updated successfully.' } });
        return;
      }

      // 2. Submit rescue report with image URL
      setStatusText('Publishing rescue report...');
      const payload = {
        ...formData,
        image_url: finalImageUrl,
      };

      const data = await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      navigate(`/reports/${data.report.id}`);
    } catch (err) {
      setError(err.message || 'Failed to submit report. Please review required fields.');
    } finally {
      setSubmitting(false);
      setStatusText('');
    }
  };

  if (loadingReport) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading report...</span>
        </div>
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="my-5 text-center">
        <div className="alert alert-warning d-inline-block px-4">{blocked}</div>
        <div>
          <Link to={isEdit ? `/reports/${id}` : '/reports'} className="btn btn-outline-secondary mt-2">
            &larr; Back to the report
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="row justify-content-center my-4">
      <div className="col-lg-8">
        <div className="card shadow-sm border-0 p-4">
          <div className="border-bottom pb-3 mb-4">
            <h1 className="h2 fw-bold text-danger mb-1">
              {isEdit ? '✏️ Edit Rescue Report' : '🚨 Report an Animal in Need'}
            </h1>
            <p className="text-muted small mb-0">
              {isEdit
                ? 'Update the details so volunteers see accurate, current information.'
                : 'Provide accurate details and photos to help nearby volunteers coordinate rescue and medical care.'}
            </p>
          </div>

          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="row g-3 mb-3">
              <div className="col-md-4">
                <label htmlFor="report_type" className="form-label fw-semibold">Report Type *</label>
                <select
                  id="report_type"
                  name="report_type"
                  className="form-select"
                  value={formData.report_type}
                  onChange={handleChange}
                >
                  <option value="Injured">Injured Animal</option>
                  <option value="Abandoned">Abandoned Animal</option>
                  <option value="Stray">Stray in Distress</option>
                  <option value="Lost">Lost Pet</option>
                  <option value="Found">Found Animal</option>
                </select>
              </div>

              <div className="col-md-4">
                <label htmlFor="animal_type" className="form-label fw-semibold">Animal Type *</label>
                <select
                  id="animal_type"
                  name="animal_type"
                  className="form-select"
                  value={formData.animal_type}
                  onChange={handleChange}
                >
                  {animalOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label htmlFor="urgency" className="form-label fw-semibold">Urgency Level * <span className="text-muted fw-normal small">(your assessment)</span></label>
                <select
                  id="urgency"
                  name="urgency"
                  className="form-select"
                  value={formData.urgency}
                  onChange={handleChange}
                >
                  <option value="Critical">Critical (Immediate danger/severe injury)</option>
                  <option value="Urgent">Urgent (Needs prompt attention)</option>
                  <option value="Normal">Normal (Stable condition)</option>
                </select>
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="location" className="form-label fw-semibold">Exact Location / Landmarks *</label>
              <input
                id="location"
                type="text"
                name="location"
                required
                minLength={2}
                className="form-control"
                placeholder="e.g. Near Dhanmondi Lake, Road 8A, beside the red bridge"
                value={formData.location}
                onChange={handleChange}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="animal_condition" className="form-label fw-semibold">Observed Physical Condition *</label>
              <input
                id="animal_condition"
                type="text"
                name="animal_condition"
                required
                minLength={2}
                className="form-control"
                placeholder="e.g. Limping left front paw, dehydrated, bleeding"
                value={formData.animal_condition}
                onChange={handleChange}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="description" className="form-label fw-semibold">Detailed Description *</label>
              <textarea
                id="description"
                name="description"
                required
                minLength={5}
                rows="4"
                className="form-control"
                placeholder="Describe the situation, how long the animal has been there, any temporary shelter provided..."
                value={formData.description}
                onChange={handleChange}
              ></textarea>
            </div>

            <div className="mb-4">
              <label htmlFor="contact_information" className="form-label fw-semibold">Contact Info for Coordination *</label>
              <input
                id="contact_information"
                type="text"
                name="contact_information"
                required
                minLength={3}
                className="form-control"
                placeholder="Phone number or contact channel"
                value={formData.contact_information}
                onChange={handleChange}
              />
            </div>

            {/* Direct Image Upload / URL Section */}
            <div className="card bg-light border p-3 mb-4">
              <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                <span className="form-label fw-bold mb-0" id="photo-label">📸 Animal Photograph</span>
                <div className="btn-group btn-group-sm" role="group" aria-labelledby="photo-label">
                  <button
                    type="button"
                    className={`btn ${uploadMode === 'file' ? 'btn-primary' : 'btn-outline-primary'}`}
                    aria-pressed={uploadMode === 'file'}
                    onClick={() => setUploadMode('file')}
                  >
                    📁 Upload from Device
                  </button>
                  <button
                    type="button"
                    className={`btn ${uploadMode === 'url' ? 'btn-primary' : 'btn-outline-primary'}`}
                    aria-pressed={uploadMode === 'url'}
                    onClick={() => setUploadMode('url')}
                  >
                    🔗 Image Link
                  </button>
                </div>
              </div>

              {uploadMode === 'file' ? (
                <div>
                  <label htmlFor="photo_file" className="visually-hidden">Photo file</label>
                  <input
                    id="photo_file"
                    type="file"
                    ref={fileInputRef}
                    accept="image/png, image/jpeg, image/webp, image/gif"
                    className="form-control mb-2"
                    onChange={handleFileChange}
                  />
                  <div className="text-muted small">
                    Supported formats: JPG, PNG, WEBP, GIF (Max 5MB)
                    {isEdit && original?.image_url && ' — leave empty to keep the current photo.'}
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="image_url" className="visually-hidden">Photo link</label>
                  <input
                    id="image_url"
                    type="url"
                    name="image_url"
                    className="form-control mb-2"
                    placeholder="https://example.com/photo.jpg"
                    value={formData.image_url}
                    onChange={(e) => {
                      handleChange(e);
                      setPreviewUrl(e.target.value);
                    }}
                  />
                  <div className="text-muted small">Paste a direct web link to the photograph</div>
                </div>
              )}

              {/* Instant Live Preview */}
              {previewUrl && (
                <div className="mt-3 text-center position-relative">
                  <div className="small fw-semibold text-muted mb-1">Image Preview:</div>
                  <img
                    src={previewUrl}
                    alt="Preview of the animal photograph"
                    className="img-thumbnail rounded shadow-sm"
                    style={{ maxHeight: '200px', objectFit: 'cover' }}
                    onError={() => setPreviewUrl('')}
                  />
                  <div className="mt-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={handleClearFile}
                    >
                      Remove Image
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="d-flex justify-content-end align-items-center gap-3 flex-wrap">
              {submitting && (
                <span className="text-muted small fw-semibold" role="status">
                  <span className="spinner-border spinner-border-sm me-2 text-danger"></span>
                  {statusText || 'Processing...'}
                </span>
              )}
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={submitting}
                onClick={() => navigate(isEdit ? `/reports/${id}` : '/reports')}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-danger fw-bold px-4"
              >
                {submitting ? (isEdit ? 'Saving...' : 'Submitting...') : isEdit ? 'Save Changes' : 'Publish Report'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
